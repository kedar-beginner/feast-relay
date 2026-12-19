import { randomUUID } from "node:crypto";

import { AppError } from "../../errors/AppError.js";

import type {
    DatabaseState,
} from "../../database/database.types.js";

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
    CreateAssignmentInput,
} from "./assignment.schema.js";

import type {
    Assignment,
    AssignmentDecisionSnapshot,
    AssignmentEvent,
} from "./assignment.types.js";


export interface AssignmentCreationOptions {
    readonly recoveryOfAssignmentId?: string;
}


export function createAssignmentInDraft(
    draft: DatabaseState,

    input: CreateAssignmentInput,

    currentTime: string,

    options: AssignmentCreationOptions = {},
): Assignment {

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

    if (volunteer.capacity < donation.quantity) {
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

    if (remainingCapacity < donation.quantity) {
        throw new AppError(
            "NGO has insufficient remaining capacity",
            409,
        );
    }

    if (options.recoveryOfAssignmentId !== undefined) {

        const previousAssignment =
            draft.assignments.get(
                options.recoveryOfAssignmentId,
            );

        if (!previousAssignment) {
            throw new AppError(
                "Original assignment not found",
                404,
            );
        }

        if (
            previousAssignment.donationId !== donation.id
        ) {
            throw new AppError(
                "Recovery donation mismatch",
                409,
            );
        }

        if (
            previousAssignment.status !== "REJECTED" &&
            previousAssignment.status !== "CANCELLED" &&
            previousAssignment.status !== "TIMED_OUT"
        ) {
            throw new AppError(
                "Assignment is not eligible for recovery",
                409,
            );
        }
    }

    for (const existing of draft.assignments.values()) {

        if (
            options.recoveryOfAssignmentId !== undefined &&
            existing.recoveryOfAssignmentId ===
                options.recoveryOfAssignmentId
        ) {
            throw new AppError(
                "Recovery assignment already exists",
                409,
            );
        }

        if (!isActiveAssignment(existing.status)) {
            continue;
        }

        if (existing.donationId === donation.id) {
            throw new AppError(
                "Donation already has an active assignment",
                409,
            );
        }

        if (existing.volunteerId === volunteer.id) {
            throw new AppError(
                "Volunteer already has an active assignment",
                409,
            );
        }
    }

    const matchingResult = findBestRescuePlans({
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

    if (candidate.score.tier === "FALLBACK") {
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

    const decision: AssignmentDecisionSnapshot = {
        matchingScore:
            candidate.score.totalScore,

        recommendationTier:
            candidate.score.tier,

        riskLevel:
            candidate.risk.riskLevel,

        riskScore:
            candidate.risk.riskScore,

        estimatedRoadDistanceKm:
            candidate.estimate.estimatedRoadDistanceKm,

        estimatedDurationMinutes:
            candidate.estimate.totalDurationMinutes,

        estimatedDeliveryAt:
            candidate.estimate.deliveryCompletedAt,

        deadlineSlackMinutes:
            candidate.risk.slackMinutes,

        evaluatedAt: currentTime,
    };

    const initialEvent: AssignmentEvent = {
        id: randomUUID(),

        fromStatus: null,

        toStatus: "ASSIGNED",

        actor:
            options.recoveryOfAssignmentId !== undefined
                ? "SYSTEM"
                : "COORDINATOR",

        timestamp: currentTime,

        reasonCode: null,
    };

    const assignment: Assignment = {
        id: assignmentId,

        ...(options.recoveryOfAssignmentId !== undefined
            ? {
                recoveryOfAssignmentId:
                    options.recoveryOfAssignmentId,
            }
            : {}),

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

    return assignment;
}