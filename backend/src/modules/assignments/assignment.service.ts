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

import {
    createAssignmentInDraft,
} from "./assignment.creation.js";

import type {
    RecoveryTrigger,
    RecoveryTriggerResult,
} from "../recovery/recovery.trigger.js";

import {
    shouldRecoverAfterCancellation,
} from "../recovery/recovery.policy.js";

import type {
    TimeoutRecoveryProcessor,
    TimeoutRecoverySummary,
} from "../recovery/recovery.timeout.js";

export type RejectedAssignmentResult =
    Assignment & {
        readonly recovery?: RecoveryTriggerResult;
    };

export type CancelledAssignmentResult =
    Assignment & {
        readonly recovery?: RecoveryTriggerResult;
    };

export type ProcessedTimeoutResult =
    AssignmentTimeoutResult & {
        readonly recovery?: TimeoutRecoverySummary;
    };

export class AssignmentService {
    constructor(
        private readonly repository:
            AssignmentRepository,

        private readonly clock: () => string =
            () => new Date().toISOString(),

        private readonly recoveryTrigger?:
            Pick<RecoveryTrigger, "trigger">,

        private readonly cancellationRecoveryTrigger?:
            Pick<RecoveryTrigger, "trigger">,

        private readonly timeoutRecoveryProcessor?:
            Pick<TimeoutRecoveryProcessor, "process">,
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

                const assignment =
                    createAssignmentInDraft(
                        draft,
                        input,
                        currentTime,
                    );

                if (key !== undefined) {

                    draft.assignmentIdempotency.set(
                        key,
                        {
                            key,

                            requestFingerprint:
                                fingerprint,

                            assignmentId:
                                assignment.id,

                            response:
                                structuredClone(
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
    ): Promise<RejectedAssignmentResult> {

        const rejectedAssignment =
            this.repository.transaction(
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

        if (!this.recoveryTrigger) {
            return rejectedAssignment;
        }

        const recovery =
            await this.recoveryTrigger.trigger(
                rejectedAssignment.id,

                "VOLUNTEER_REJECTION",
            );

        return {
            ...rejectedAssignment,

            recovery,
        };
    }

    async cancelAssignment(
        assignmentId: string,

        input: CancelAssignmentInput,
    ): Promise<CancelledAssignmentResult> {

        const cancelledAssignment =
            this.repository.transaction(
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

        if (!this.cancellationRecoveryTrigger) {
            return cancelledAssignment;
        }

        if (
            !shouldRecoverAfterCancellation(
                input.reasonCode,
            )
        ) {
            return cancelledAssignment;
        }

        const recovery =
            await this.cancellationRecoveryTrigger.trigger(
                cancelledAssignment.id,

                "ASSIGNMENT_CANCELLATION",
            );

        return {
            ...cancelledAssignment,

            recovery,
        };
    }

    async processAcceptanceTimeouts():
        Promise<ProcessedTimeoutResult> {

        const timeoutResult =
            this.repository.transaction(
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

        if (!this.timeoutRecoveryProcessor) {
            return timeoutResult;
        }

        const recovery =
            await this.timeoutRecoveryProcessor.process(
                timeoutResult.timedOutAssignmentIds,
            );

        return {
            ...timeoutResult,

            recovery,
        };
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