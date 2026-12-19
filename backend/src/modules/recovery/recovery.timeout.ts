import type {
    RecoveryTrigger,
    RecoveryTriggerResult,
} from "./recovery.trigger.js";


export interface TimeoutRecoverySummary {

    readonly attemptedCount: number;

    readonly recoveredCount: number;

    readonly alreadyRecoveredCount: number;

    readonly manualInterventionCount: number;

    readonly skippedCount: number;

    readonly failedCount: number;

    readonly results: readonly RecoveryTriggerResult[];
}


export class TimeoutRecoveryProcessor {

    constructor(
        private readonly trigger:
            Pick<RecoveryTrigger, "trigger">,

        private readonly clock: () => string =
            () => new Date().toISOString(),
    ) { }


    async process(
        assignmentIds: readonly string[],
    ): Promise<TimeoutRecoverySummary> {

        const uniqueAssignmentIds =
            new Set(assignmentIds);

        const results: RecoveryTriggerResult[] = [];

        let recoveredCount = 0;

        let alreadyRecoveredCount = 0;

        let manualInterventionCount = 0;

        let skippedCount = 0;

        let failedCount = 0;


        for (const assignmentId of uniqueAssignmentIds) {

            let result: RecoveryTriggerResult;

            try {

                result = await this.trigger.trigger(
                    assignmentId,

                    "ACCEPTANCE_TIMEOUT",
                );

            } catch (error) {

                console.error(
                    "Timeout recovery processor failed",
                    {
                        assignmentId,

                        error:
                            error instanceof Error
                                ? error.message
                                : "Unknown recovery error",
                    },
                );

                result = {
                    outcome: "RECOVERY_FAILED",

                    originalAssignmentId: assignmentId,

                    replacement: null,

                    requiresManualIntervention: true,

                    evaluatedAt: this.clock(),
                };
            }

            results.push(result);

            if (result.requiresManualIntervention) {
                manualInterventionCount++;
            }

            switch (result.outcome) {

                case "RECOVERED":
                    recoveredCount++;
                    break;

                case "ALREADY_RECOVERED":
                    alreadyRecoveredCount++;
                    break;

                case "RECOVERY_FAILED":
                    failedCount++;
                    break;

                case "SEARCH_SKIPPED":
                case "STALE_ASSIGNMENT":
                    skippedCount++;
                    break;

                case "NO_REPLACEMENT_FOUND":
                case "FALLBACK_ONLY":
                    break;
            }
        }


        return {
            attemptedCount: uniqueAssignmentIds.size,

            recoveredCount,

            alreadyRecoveredCount,

            manualInterventionCount,

            skippedCount,

            failedCount,

            results,
        };
    }
}