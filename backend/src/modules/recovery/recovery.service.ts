import type {
    AssignmentRepository,
} from "../assignments/assignment.repository.js";

import {
    executeRecoveryInDraft,
} from "./recovery.execution.js";

import type {
    RecoveryExecutionResult,
} from "./recovery.execution.js";

import type {
    RecoveryEventRecorder,
} from "../analytics/recovery-event.recorder.js";

import type {
    RecoveryEventSource,
} from "../analytics/recovery-event.types.js";


export class RecoveryService {

    constructor(
        private readonly repository:
            AssignmentRepository,

        private readonly clock: () => string =
            () => new Date().toISOString(),

        private readonly eventRecorder?:
            Pick<RecoveryEventRecorder, "record">,
    ) { }


    async recoverAssignment(
        assignmentId: string,

        source: RecoveryEventSource = "MANUAL",
    ): Promise<RecoveryExecutionResult> {

        const startedAt = performance.now();

        let assignmentFound = false;

        let result: RecoveryExecutionResult;

        try {

            result = this.repository.transaction(
                (draft) => {

                    assignmentFound =
                        draft.assignments.has(
                            assignmentId,
                        );

                    const currentTime = this.clock();

                    return executeRecoveryInDraft(
                        draft,

                        assignmentId,

                        currentTime,
                    );
                },
            );

        } catch (error) {

            if (assignmentFound) {

                this.eventRecorder?.record(
                    source,

                    {
                        outcome: "RECOVERY_FAILED",

                        originalAssignmentId:
                            assignmentId,

                        replacement: null,

                        requiresManualIntervention:
                            true,

                        evaluatedAt: this.clock(),
                    },

                    performance.now() - startedAt,
                );
            }

            throw error;
        }

        this.eventRecorder?.record(
            source,

            result,

            performance.now() - startedAt,
        );

        return result;
    }
}