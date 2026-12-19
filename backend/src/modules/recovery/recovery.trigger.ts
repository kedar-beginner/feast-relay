import type {
    RecoveryExecutionResult,
} from "./recovery.execution.js";


export interface RecoveryExecutor {

    recoverAssignment(
        assignmentId: string,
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
    ): Promise<RecoveryTriggerResult> {

        try {

            return await this.executor.recoverAssignment(
                assignmentId,
            );

        } catch (error) {

            console.error(
                "Automatic recovery failed",
                {
                    assignmentId,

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