import {
    randomUUID,
} from "node:crypto";

import {
    AppError,
} from "../../errors/AppError.js";

import {
    findBestRescuePlans,
} from "../matching/matching.engine.js";

import {
    validateDonationTransition,
} from "../donations/donation.lifecycle.js";

import {
    calculateAcceptanceDeadline,
    isActiveAssignment,
} from "./assignment.lifecycle.js";

import type {
    AssignmentRepository,
} from "./assignment.repository.js";

import type {
    CreateAssignmentInput,
} from "./assignment.schema.js";

import type {
    Assignment,
    AssignmentDecisionSnapshot,
    AssignmentEvent,
} from "./assignment.types.js";

import {
    createAssignmentFingerprint,
    validateIdempotencyKey,
    resolveAssignmentReplay,
} from "./assignment.idempotency.js";

import {
    acceptAssignmentInDraft,
    releaseAssignmentInDraft,
} from "./assignment.actions.js";

import {
    hasAcceptanceTimedOut,
} from "./assignment.lifecycle.js";

import type {
    AcceptAssignmentInput,
    RejectAssignmentInput,
    CancelAssignmentInput,
} from "./assignment.schema.js";

import type {
    AssignmentTimeoutResult,
} from "./assignment.types.js";

import {
    fulfillAssignmentInDraft,
} from "./assignment.fulfillment.js";

import type {
    FulfillmentCommand,
} from "./assignment.fulfillment.js";

export class AssignmentService {
    constructor(
        private readonly repository:
            AssignmentRepository,

        private readonly clock: () => string =
            () => new Date().toISOString(),
    ) { }

    async getAssignmentById(
        id: string,
    ): Promise<Assignment> {
        const assignment =
            await this.repository.findById(id);

        if (!assignment) {
            throw new AppError(
                "Assignment not found",
                404,
            );
        }

        return assignment;
    }

    async getAllAssignments(): Promise<Assignment[]> {
        return this.repository.findAll();
    }

    async createAssignment(
        input: CreateAssignmentInput,

        idempotencyKey?: string,
    ): Promise<Assignment> {
        const key =
            idempotencyKey === undefined
                ? undefined
                : validateIdempotencyKey(
                    idempotencyKey,
                );

        const fingerprint =
            createAssignmentFingerprint(input);

        if (key !== undefined) {
            const existing =
                this.repository.findIdempotencyRecord(
                    key,
                );

            if (existing) {
                return resolveAssignmentReplay(
                    existing,
                    fingerprint,
                );
            }
        }

        return this.repository.transaction(
            (draft) => {
                if (key !== undefined) {
                    const existing =
                        draft.assignmentIdempotency.get(
                            key,
                        );

                    if (existing) {
                        return resolveAssignmentReplay(
                            existing,
                            fingerprint,
                        );
                    }
                }

                const currentTime = this.clock();

                const donation = draft.donations.get(
                    input.donationId,
                );

                const volunteer = draft.volunteers.get(
                    input.volunteerId,
                );

                const ngo = draft.ngos.get(
                    input.ngoId,
                );

                if (!donation) {
                    throw new AppError(
                        "Donation not found",
                        404,
                    );
                }

                if (!volunteer) {
                    throw new AppError(
                        "Volunteer not found",
                        404,
                    );
                }

                if (!ngo) {
                    throw new AppError(
                        "NGO not found",
                        404,
                    );
                }

                if (donation.status !== "AVAILABLE") {
                    throw new AppError(
                        "Donation is no longer available",
                        409,
                    );
                }

                if (volunteer.status !== "AVAILABLE") {
                    throw new AppError(
                        "Volunteer is no longer available",
                        409,
                    );
                }

                if (ngo.status !== "ACTIVE") {
                    throw new AppError(
                        "NGO is no longer active",
                        409,
                    );
                }

                if (
                    !Number.isSafeInteger(donation.quantity) ||
                    donation.quantity <= 0
                ) {
                    throw new AppError(
                        "Invalid donation quantity",
                        409,
                    );
                }

                if (
                    volunteer.capacity < donation.quantity
                ) {
                    throw new AppError(
                        "Volunteer capacity is insufficient",
                        409,
                    );
                }

                if (
                    !ngo.acceptedFoodTypes.includes(
                        donation.foodType,
                    )
                ) {
                    throw new AppError(
                        "NGO does not accept this food type",
                        409,
                    );
                }

                const capacityValues = [
                    ngo.totalCapacity,
                    ngo.reservedCapacity,
                    ngo.receivedQuantity,
                ];

                if (
                    capacityValues.some(
                        (value) =>
                            !Number.isSafeInteger(value) ||
                            value < 0,
                    )
                ) {
                    throw new AppError(
                        "Invalid NGO capacity state",
                        500,
                    );
                }

                const remainingCapacity =
                    ngo.totalCapacity -
                    ngo.reservedCapacity -
                    ngo.receivedQuantity;

                if (
                    remainingCapacity < donation.quantity
                ) {
                    throw new AppError(
                        "NGO has insufficient remaining capacity",
                        409,
                    );
                }

                for (
                    const existing of
                    draft.assignments.values()
                ) {
                    if (
                        !isActiveAssignment(existing.status)
                    ) {
                        continue;
                    }

                    if (
                        existing.donationId === donation.id
                    ) {
                        throw new AppError(
                            "Donation already has an active assignment",
                            409,
                        );
                    }

                    if (
                        existing.volunteerId === volunteer.id
                    ) {
                        throw new AppError(
                            "Volunteer already has an active assignment",
                            409,
                        );
                    }
                }

                const matchingResult =
                    findBestRescuePlans({
                        donation,

                        volunteers: [volunteer],

                        ngos: [
                            {
                                ...ngo,
                                remainingCapacity,
                            },
                        ],

                        currentTime,

                        topK: 1,
                    });

                const candidate =
                    matchingResult.recommendations[0];

                if (!candidate) {
                    throw new AppError(
                        "Selected rescue plan is no longer feasible",
                        409,
                    );
                }

                if (
                    candidate.score.tier === "FALLBACK"
                ) {
                    throw new AppError(
                        "Fallback recommendation requires coordinator review",
                        409,
                    );
                }

                validateDonationTransition(
                    donation.status,
                    "ASSIGNED",
                );

                const assignmentId = randomUUID();

                if (draft.assignments.has(assignmentId)) {
                    throw new AppError(
                        "Assignment ID collision",
                        409,
                    );
                }

                const acceptanceDeadline =
                    calculateAcceptanceDeadline(
                        currentTime,
                        donation.deliveryDeadline,
                    );

                const decision:
                    AssignmentDecisionSnapshot = {
                    matchingScore:
                        candidate.score.totalScore,

                    recommendationTier:
                        candidate.score.tier,

                    riskLevel:
                        candidate.risk.riskLevel,

                    riskScore:
                        candidate.risk.riskScore,

                    estimatedRoadDistanceKm:
                        candidate.estimate
                            .estimatedRoadDistanceKm,

                    estimatedDurationMinutes:
                        candidate.estimate
                            .totalDurationMinutes,

                    estimatedDeliveryAt:
                        candidate.estimate
                            .deliveryCompletedAt,

                    deadlineSlackMinutes:
                        candidate.risk.slackMinutes,

                    evaluatedAt: currentTime,
                };

                const initialEvent: AssignmentEvent = {
                    id: randomUUID(),

                    fromStatus: null,

                    toStatus: "ASSIGNED",

                    actor: "COORDINATOR",

                    timestamp: currentTime,

                    reasonCode: null,
                };

                const assignment: Assignment = {
                    id: assignmentId,

                    donationId: donation.id,

                    volunteerId: volunteer.id,

                    ngoId: ngo.id,

                    quantity: donation.quantity,

                    status: "ASSIGNED",

                    acceptanceDeadline,

                    decision,

                    history: [initialEvent],

                    version: 1,

                    createdAt: currentTime,

                    updatedAt: currentTime,
                };

                draft.donations.set(donation.id, {
                    ...donation,

                    status: "ASSIGNED",

                    updatedAt: currentTime,
                });

                draft.volunteers.set(volunteer.id, {
                    ...volunteer,

                    status: "ASSIGNED",

                    updatedAt: currentTime,
                });

                draft.ngos.set(ngo.id, {
                    ...ngo,

                    reservedCapacity:
                        ngo.reservedCapacity +
                        donation.quantity,

                    updatedAt: currentTime,
                });

                draft.assignments.set(
                    assignment.id,
                    assignment,
                );

                if (key !== undefined) {
                    draft.assignmentIdempotency.set(
                        key,
                        {
                            key,

                            requestFingerprint: fingerprint,

                            assignmentId: assignment.id,

                            response: structuredClone(
                                assignment,
                            ),

                            createdAt: currentTime,
                        },
                    );
                }

                return assignment;
            },
        );
    }

    async acceptAssignment(
        assignmentId: string,

        input: AcceptAssignmentInput,
    ): Promise<Assignment> {
        return this.repository.transaction(
            (draft) =>
                acceptAssignmentInDraft(
                    draft,

                    assignmentId,

                    input.expectedVersion,

                    this.clock(),
                ),
        );
    }

    async rejectAssignment(
        assignmentId: string,

        input: RejectAssignmentInput,
    ): Promise<Assignment> {
        return this.repository.transaction(
            (draft) =>
                releaseAssignmentInDraft(
                    draft,

                    assignmentId,

                    input.expectedVersion,

                    {
                        nextStatus: "REJECTED",

                        actor: "VOLUNTEER",

                        currentTime: this.clock(),

                        reasonCode: input.reasonCode,
                    },
                ),
        );
    }

    async cancelAssignment(
        assignmentId: string,

        input: CancelAssignmentInput,
    ): Promise<Assignment> {
        return this.repository.transaction(
            (draft) =>
                releaseAssignmentInDraft(
                    draft,

                    assignmentId,

                    input.expectedVersion,

                    {
                        nextStatus: "CANCELLED",

                        actor: "COORDINATOR",

                        currentTime: this.clock(),

                        reasonCode: input.reasonCode,
                    },
                ),
        );
    }

    async processAcceptanceTimeouts():
        Promise<AssignmentTimeoutResult> {
        return this.repository.transaction(
            (draft) => {
                const currentTime = this.clock();

                const timedOutAssignmentIds:
                    string[] = [];

                for (
                    const assignment of
                    draft.assignments.values()
                ) {
                    if (
                        !hasAcceptanceTimedOut(
                            assignment,

                            currentTime,
                        )
                    ) {
                        continue;
                    }

                    const updated =
                        releaseAssignmentInDraft(
                            draft,

                            assignment.id,

                            assignment.version,

                            {
                                nextStatus: "TIMED_OUT",

                                actor: "SYSTEM",

                                currentTime,

                                reasonCode:
                                    "ACCEPTANCE_TIMEOUT",
                            },
                        );

                    timedOutAssignmentIds.push(
                        updated.id,
                    );
                }

                return {
                    evaluatedAt: currentTime,

                    processedCount:
                        timedOutAssignmentIds.length,

                    timedOutAssignmentIds,
                };
            },
        );
    }

    async fulfillAssignment(
        assignmentId: string,

        command: FulfillmentCommand,
    ): Promise<Assignment> {
        return this.repository.transaction(
            (draft) =>
                fulfillAssignmentInDraft(
                    draft,

                    assignmentId,

                    command,

                    this.clock(),
                ),
        );
    }
}