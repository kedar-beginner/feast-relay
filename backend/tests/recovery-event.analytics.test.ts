import test from "node:test";

import assert from "node:assert/strict";

import {
    calculateRecoveryOperationAnalytics,
} from "../src/modules/analytics/recovery-event.analytics.js";

import type {
    RecoveryEvent,
} from "../src/modules/analytics/recovery-event.types.js";


function createEvent(
    overrides: Partial<RecoveryEvent> = {},
): RecoveryEvent {

    return {
        id: "E1",

        originalAssignmentId: "A1",

        replacementAssignmentId: "A2",

        source: "VOLUNTEER_REJECTION",

        outcome: "RECOVERED",

        requiresManualIntervention: false,

        recordedAt: "2026-12-19T12:00:00.000Z",

        executionDurationMs: 10,

        ...overrides,
    };
}


test(
    "empty event history should return zero counts",
    () => {

        const result =
            calculateRecoveryOperationAnalytics([]);

        assert.equal(result.recordedEventCount, 0);

        assert.equal(result.successfulRecoveryCount, 0);

        assert.equal(result.manualInterventionCount, 0);

        assert.equal(result.unexpectedFailureCount, 0);

        assert.equal(
            result.averageExecutionDurationMs,
            null,
        );

        assert.equal(
            result.fastestExecutionDurationMs,
            null,
        );

        assert.equal(
            result.slowestExecutionDurationMs,
            null,
        );
    },
);


test(
    "should count successful recovery operations",
    () => {

        const result =
            calculateRecoveryOperationAnalytics([
                createEvent(),

                createEvent({
                    id: "E2",

                    source: "ACCEPTANCE_TIMEOUT",
                }),
            ]);

        assert.equal(result.recordedEventCount, 2);

        assert.equal(result.successfulRecoveryCount, 2);

        assert.equal(
            result.eventsByOutcome.RECOVERED,
            2,
        );
    },
);


test(
    "should calculate recovery distribution by source",
    () => {

        const result =
            calculateRecoveryOperationAnalytics([
                createEvent(),

                createEvent({
                    id: "E2",

                    source: "ACCEPTANCE_TIMEOUT",
                }),

                createEvent({
                    id: "E3",

                    source: "MANUAL",
                }),

                createEvent({
                    id: "E4",

                    source: "ASSIGNMENT_CANCELLATION",
                }),
            ]);

        assert.deepEqual(
            result.eventsBySource,

            {
                VOLUNTEER_REJECTION: 1,

                ASSIGNMENT_CANCELLATION: 1,

                ACCEPTANCE_TIMEOUT: 1,

                MANUAL: 1,
            },
        );
    },
);


test(
    "should calculate execution duration statistics",
    () => {

        const result =
            calculateRecoveryOperationAnalytics([
                createEvent({
                    executionDurationMs: 10,
                }),

                createEvent({
                    id: "E2",

                    executionDurationMs: 20,
                }),

                createEvent({
                    id: "E3",

                    executionDurationMs: 30,
                }),
            ]);

        assert.equal(
            result.averageExecutionDurationMs,
            20,
        );

        assert.equal(
            result.fastestExecutionDurationMs,
            10,
        );

        assert.equal(
            result.slowestExecutionDurationMs,
            30,
        );
    },
);


test(
    "should count manual intervention independently",
    () => {

        const result =
            calculateRecoveryOperationAnalytics([
                createEvent(),

                createEvent({
                    id: "E2",

                    outcome: "NO_REPLACEMENT_FOUND",

                    replacementAssignmentId: null,

                    requiresManualIntervention: true,
                }),

                createEvent({
                    id: "E3",

                    outcome: "FALLBACK_ONLY",

                    replacementAssignmentId: null,

                    requiresManualIntervention: true,
                }),

                createEvent({
                    id: "E4",

                    outcome: "RECOVERY_FAILED",

                    replacementAssignmentId: null,

                    requiresManualIntervention: true,
                }),
            ]);

        assert.equal(result.recordedEventCount, 4);

        assert.equal(result.successfulRecoveryCount, 1);

        assert.equal(result.manualInterventionCount, 3);

        assert.equal(result.unexpectedFailureCount, 1);

        assert.equal(result.noReplacementCount, 1);

        assert.equal(result.fallbackOnlyCount, 1);
    },
);


test(
    "should distinguish skipped and stale operations",
    () => {

        const result =
            calculateRecoveryOperationAnalytics([
                createEvent({
                    outcome: "SEARCH_SKIPPED",

                    replacementAssignmentId: null,
                }),

                createEvent({
                    id: "E2",

                    outcome: "STALE_ASSIGNMENT",

                    replacementAssignmentId: null,
                }),
            ]);

        assert.equal(result.skippedCount, 1);

        assert.equal(result.staleAssignmentCount, 1);

        assert.equal(result.successfulRecoveryCount, 0);
    },
);


for (const duration of [
    -1,
    Infinity,
    NaN,
]) {

    test(
        `should reject invalid duration ${duration}`,
        () => {

            assert.throws(
                () =>
                    calculateRecoveryOperationAnalytics([
                        createEvent({
                            executionDurationMs:
                                duration,
                        }),
                    ]),

                /Invalid recovery execution duration/,
            );
        },
    );
}


test(
    "analytics should preserve event input",
    () => {

        const events = [
            createEvent(),

            createEvent({
                id: "E2",
            }),
        ];

        const before = structuredClone(events);

        calculateRecoveryOperationAnalytics(events);

        assert.deepEqual(events, before);
    },
);