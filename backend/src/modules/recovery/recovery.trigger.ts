import type {
    RecoveryExecutionResult,
} from "./recovery.execution.js";

import type {
    RecoveryEventSource,
} from "../analytics/recovery-event.types.js";


export interface RecoveryExecutor {

    recoverAssignment(
        assignmentId: string,

        source?: RecoveryEventSource,
    ): Promise<RecoveryExecutionResult>;
}


export type RecoveryTriggerResult =
    | RecoveryExecutionResult
    | {
        readonly outcome: "RECOVERY_FAILED";

        readonly originalAssignmentId: string;

        readonly replacement: null;

        readonly requiresManualIntervention: true;

        readonly evaluatedAt: string;
    };


export class RecoveryTrigger {

    constructor(
        private readonly executor: RecoveryExecutor,

        private readonly clock: () => string =
            () => new Date().toISOString(),
    ) { }


    async trigger(
        assignmentId: string,

        source: RecoveryEventSource = "MANUAL",
    ): Promise<RecoveryTriggerResult> {

        try {

            return await this.executor.recoverAssignment(
                assignmentId,

                source,
            );

        } catch (error) {

            console.error(
                "Automatic recovery failed",
                {
                    assignmentId,

                    source,

                    error:
                        error instanceof Error
                            ? error.message
                            : "Unknown recovery error",
                },
            );

            return {
                outcome: "RECOVERY_FAILED",

                originalAssignmentId: assignmentId,

                replacement: null,

                requiresManualIntervention: true,

                evaluatedAt: this.clock(),
            };
        }
    }
}