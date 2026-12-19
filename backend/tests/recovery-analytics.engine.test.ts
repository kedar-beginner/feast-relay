import test from "node:test";

import assert from "node:assert/strict";

import {
    calculateRecoveryAnalytics,
} from "../src/modules/analytics/recovery-analytics.engine.js";

import type {
    AnalyticsAssignment,
} from "../src/modules/analytics/recovery-analytics.types.js";


function assignment(
    overrides: Partial<AnalyticsAssignment> = {},
): AnalyticsAssignment {

    return {
        id: "A1",

        donationId: "D1",

        quantity: 150,

        status: "REJECTED",

        createdAt: "2026-12-19T12:00:00.000Z",

        history: [
            {
                toStatus: "REJECTED",

                reasonCode: "VOLUNTEER_DECLINED",

                timestamp:
                    "2026-12-19T12:01:00.000Z",
            },
        ],

        ...overrides,
    };
}


function deliveredReplacement(
    overrides: Partial<AnalyticsAssignment> = {},
): AnalyticsAssignment {

    return assignment({

        id: "A2",

        recoveryOfAssignmentId: "A1",

        status: "DELIVERED",

        createdAt: "2026-12-19T12:01:02.000Z",

        history: [
            {
                toStatus: "DELIVERED",

                reasonCode: null,

                timestamp:
                    "2026-12-19T12:30:00.000Z",
            },
        ],

        ...overrides,
    });
}


test(
    "empty input should return zero counts and null rates",
    () => {

        const result =
            calculateRecoveryAnalytics([]);

        assert.equal(result.totalAssignments, 0);

        assert.equal(result.uniqueDonations, 0);

        assert.equal(result.disruptionCount, 0);

        assert.equal(
            result.recoveryDeliveryRatePercent,
            null,
        );

        assert.equal(
            result.reassignmentRatePercent,
            null,
        );

        assert.equal(
            result.averageRecoveryTimeMs,
            null,
        );

        assert.equal(
            result.fastestRecoveryTimeMs,
            null,
        );

        assert.equal(
            result.slowestRecoveryTimeMs,
            null,
        );
    },
);


test(
    "original successful delivery should not count as recovery",
    () => {

        const original = assignment({
            status: "DELIVERED",

            history: [],
        });

        const result =
            calculateRecoveryAnalytics([original]);

        assert.equal(result.totalAssignments, 1);

        assert.equal(result.originalAssignments, 1);

        assert.equal(result.recoveryAssignments, 0);

        assert.equal(
            result.mealsDeliveredAfterRecovery,
            0,
        );

        assert.equal(
            result.recoveryDeliveryRatePercent,
            null,
        );
    },
);


test(
    "rejection without replacement should produce zero delivery rate",
    () => {

        const result =
            calculateRecoveryAnalytics([
                assignment(),
            ]);

        assert.equal(result.disruptionCount, 1);

        assert.equal(result.disruptedDonations, 1);

        assert.equal(result.reassignedDonations, 0);

        assert.equal(
            result.recoveryDeliveryRatePercent,
            0,
        );

        assert.equal(
            result.reassignmentRatePercent,
            0,
        );
    },
);


test(
    "successful recovery should calculate delivery impact",
    () => {

        const result =
            calculateRecoveryAnalytics([
                assignment(),

                deliveredReplacement(),
            ]);

        assert.equal(result.totalAssignments, 2);

        assert.equal(result.originalAssignments, 1);

        assert.equal(result.recoveryAssignments, 1);

        assert.equal(result.uniqueDonations, 1);

        assert.equal(result.disruptedDonations, 1);

        assert.equal(result.reassignedDonations, 1);

        assert.equal(
            result.recoveredDeliveredDonations,
            1,
        );

        assert.equal(
            result.mealsDeliveredAfterRecovery,
            150,
        );

        assert.equal(
            result.reassignmentRatePercent,
            100,
        );

        assert.equal(
            result.recoveryDeliveryRatePercent,
            100,
        );
    },
);


test(
    "recovery timing should use disruption timestamp",
    () => {

        const result =
            calculateRecoveryAnalytics([
                assignment(),

                deliveredReplacement(),
            ]);

        assert.equal(result.measuredRecoveryCount, 1);

        assert.equal(
            result.averageRecoveryTimeMs,
            2000,
        );

        assert.equal(
            result.fastestRecoveryTimeMs,
            2000,
        );

        assert.equal(
            result.slowestRecoveryTimeMs,
            2000,
        );
    },
);


test(
    "multiple disruptions should count a donation once",
    () => {

        const original = assignment();

        const second = assignment({
            id: "A2",

            recoveryOfAssignmentId: "A1",

            status: "TIMED_OUT",

            createdAt:
                "2026-12-19T12:01:02.000Z",

            history: [
                {
                    toStatus: "TIMED_OUT",

                    reasonCode: "ACCEPTANCE_TIMEOUT",

                    timestamp:
                        "2026-12-19T12:06:02.000Z",
                },
            ],
        });

        const third = deliveredReplacement({
            id: "A3",

            recoveryOfAssignmentId: "A2",

            createdAt:
                "2026-12-19T12:06:06.000Z",
        });

        const result = calculateRecoveryAnalytics([
            original,
            second,
            third,
        ]);

        assert.equal(result.disruptionCount, 2);

        assert.equal(result.disruptedDonations, 1);

        assert.equal(result.recoveryAssignments, 2);

        assert.equal(result.reassignedDonations, 1);

        assert.equal(
            result.recoveredDeliveredDonations,
            1,
        );

        assert.equal(
            result.mealsDeliveredAfterRecovery,
            150,
        );

        assert.equal(
            result.averageRecoveryTimeMs,
            3000,
        );

        assert.equal(
            result.fastestRecoveryTimeMs,
            2000,
        );

        assert.equal(
            result.slowestRecoveryTimeMs,
            4000,
        );

        assert.equal(
            result.disruptionsByReason
                .VOLUNTEER_DECLINED,
            1,
        );

        assert.equal(
            result.disruptionsByReason
                .ACCEPTANCE_TIMEOUT,
            1,
        );
    },
);


test(
    "pending replacement should count as reassigned but undelivered",
    () => {

        const replacement = assignment({
            id: "A2",

            recoveryOfAssignmentId: "A1",

            status: "ASSIGNED",

            createdAt:
                "2026-12-19T12:01:02.000Z",

            history: [],
        });

        const result = calculateRecoveryAnalytics([
            assignment(),

            replacement,
        ]);

        assert.equal(result.reassignedDonations, 1);

        assert.equal(
            result.reassignmentRatePercent,
            100,
        );

        assert.equal(
            result.recoveredDeliveredDonations,
            0,
        );

        assert.equal(
            result.recoveryDeliveryRatePercent,
            0,
        );

        assert.equal(
            result.mealsDeliveredAfterRecovery,
            0,
        );
    },
);


test(
    "partial recovery should calculate accurate percentages",
    () => {

        const result = calculateRecoveryAnalytics([
            assignment(),

            deliveredReplacement(),

            assignment({
                id: "A3",

                donationId: "D2",
            }),

            assignment({
                id: "A4",

                donationId: "D3",
            }),
        ]);

        assert.equal(result.disruptedDonations, 3);

        assert.equal(
            result.recoveryDeliveryRatePercent,
            33.33,
        );

        assert.equal(
            result.reassignmentRatePercent,
            33.33,
        );
    },
);


test(
    "analytics should be independent of assignment order",
    () => {

        const original = assignment();

        const replacement =
            deliveredReplacement();

        const first = calculateRecoveryAnalytics([
            original,
            replacement,
        ]);

        const second = calculateRecoveryAnalytics([
            replacement,
            original,
        ]);

        assert.deepEqual(first, second);
    },
);


test(
    "analytics should reject duplicate assignment IDs",
    () => {

        assert.throws(
            () =>
                calculateRecoveryAnalytics([
                    assignment(),
                    assignment(),
                ]),

            /Duplicate assignment ID/,
        );
    },
);


test(
    "analytics should reject missing recovery source",
    () => {

        assert.throws(
            () =>
                calculateRecoveryAnalytics([
                    deliveredReplacement(),
                ]),

            /Missing recovery source/,
        );
    },
);


test(
    "analytics should reject recovery donation mismatch",
    () => {

        assert.throws(
            () =>
                calculateRecoveryAnalytics([
                    assignment(),

                    deliveredReplacement({
                        donationId: "D2",
                    }),
                ]),

            /Recovery donation mismatch/,
        );
    },
);


test(
    "negative recovery duration should be excluded from timing",
    () => {

        const result = calculateRecoveryAnalytics([
            assignment(),

            deliveredReplacement({
                createdAt:
                    "2026-12-19T11:59:00.000Z",
            }),
        ]);

        assert.equal(
            result.measuredRecoveryCount,
            0,
        );

        assert.equal(
            result.averageRecoveryTimeMs,
            null,
        );

        assert.equal(
            result.recoveredDeliveredDonations,
            1,
        );
    },
);


test(
    "analytics should not mutate input assignments",
    () => {

        const input = [
            assignment(),

            deliveredReplacement(),
        ];

        const before = structuredClone(input);

        calculateRecoveryAnalytics(input);

        assert.deepEqual(input, before);
    },
);