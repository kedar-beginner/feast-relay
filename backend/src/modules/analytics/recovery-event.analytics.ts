import type {
    RecoveryEvent,
    RecoveryEventOutcome,
    RecoveryEventSource,
} from "./recovery-event.types.js";


export interface RecoveryOperationAnalytics {

    readonly recordedEventCount: number;

    readonly successfulRecoveryCount: number;

    readonly manualInterventionCount: number;

    readonly unexpectedFailureCount: number;

    readonly noReplacementCount: number;

    readonly fallbackOnlyCount: number;

    readonly skippedCount: number;

    readonly staleAssignmentCount: number;

    readonly averageExecutionDurationMs:
        number | null;

    readonly fastestExecutionDurationMs:
        number | null;

    readonly slowestExecutionDurationMs:
        number | null;

    readonly eventsBySource: Readonly<
        Record<RecoveryEventSource, number>
    >;

    readonly eventsByOutcome: Readonly<
        Record<RecoveryEventOutcome, number>
    >;
}


export function calculateRecoveryOperationAnalytics(
    events: readonly RecoveryEvent[],
): RecoveryOperationAnalytics {

    const eventsBySource:
        Record<RecoveryEventSource, number> = {

        VOLUNTEER_REJECTION: 0,

        ASSIGNMENT_CANCELLATION: 0,

        ACCEPTANCE_TIMEOUT: 0,

        MANUAL: 0,
    };


    const eventsByOutcome:
        Record<RecoveryEventOutcome, number> = {

        RECOVERED: 0,

        SEARCH_SKIPPED: 0,

        STALE_ASSIGNMENT: 0,

        NO_REPLACEMENT_FOUND: 0,

        FALLBACK_ONLY: 0,

        RECOVERY_FAILED: 0,
    };


    let manualInterventionCount = 0;

    let totalExecutionDurationMs = 0;

    let fastestExecutionDurationMs = Infinity;

    let slowestExecutionDurationMs = -Infinity;


    for (const event of events) {

        if (
            !Number.isFinite(event.executionDurationMs) ||
            event.executionDurationMs < 0
        ) {
            throw new Error(
                "Invalid recovery execution duration",
            );
        }

        eventsBySource[event.source]++;

        eventsByOutcome[event.outcome]++;

        if (event.requiresManualIntervention) {
            manualInterventionCount++;
        }

        totalExecutionDurationMs +=
            event.executionDurationMs;

        fastestExecutionDurationMs = Math.min(
            fastestExecutionDurationMs,

            event.executionDurationMs,
        );

        slowestExecutionDurationMs = Math.max(
            slowestExecutionDurationMs,

            event.executionDurationMs,
        );
    }


    return {

        recordedEventCount:
            events.length,

        successfulRecoveryCount:
            eventsByOutcome.RECOVERED,

        manualInterventionCount,

        unexpectedFailureCount:
            eventsByOutcome.RECOVERY_FAILED,

        noReplacementCount:
            eventsByOutcome.NO_REPLACEMENT_FOUND,

        fallbackOnlyCount:
            eventsByOutcome.FALLBACK_ONLY,

        skippedCount:
            eventsByOutcome.SEARCH_SKIPPED,

        staleAssignmentCount:
            eventsByOutcome.STALE_ASSIGNMENT,

        averageExecutionDurationMs:
            events.length === 0
                ? null
                : Number(
                    (
                        totalExecutionDurationMs /
                        events.length
                    ).toFixed(3),
                ),

        fastestExecutionDurationMs:
            events.length === 0
                ? null
                : fastestExecutionDurationMs,

        slowestExecutionDurationMs:
            events.length === 0
                ? null
                : slowestExecutionDurationMs,

        eventsBySource,

        eventsByOutcome,
    };
}