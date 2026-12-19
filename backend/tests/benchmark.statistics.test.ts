import test from "node:test";

import assert from "node:assert/strict";

import {
    calculateStatistics,
} from "../src/simulation/benchmark.statistics.js";


test(
    "should calculate arithmetic mean",

    () => {

        const result =
            calculateStatistics([
                10, 20, 30, 40, 50,
            ]);

        assert.equal(result.mean, 30);
    },
);


test(
    "should calculate median for odd sample count",

    () => {

        const result =
            calculateStatistics([
                5, 1, 4, 2, 3,
            ]);

        assert.equal(result.median, 3);
    },
);


test(
    "should calculate median for even sample count",

    () => {

        const result =
            calculateStatistics([
                10, 40, 20, 30,
            ]);

        assert.equal(result.median, 25);
    },
);


test(
    "should calculate sample standard deviation",

    () => {

        const result =
            calculateStatistics([
                1, 2, 3, 4, 5,
            ]);

        assert.ok(
            result.standardDeviation !== null,
        );

        assert.ok(
            Math.abs(
                result.standardDeviation -
                Math.sqrt(2.5)
            ) < 1e-9,
        );
    },
);


test(
    "should calculate confidence interval",

    () => {

        const result =
            calculateStatistics([
                1, 2, 3, 4, 5,
            ]);

        const interval =
            result.confidenceInterval95;

        assert.ok(interval);

        assert.ok(
            Math.abs(interval.lower - 1.037) < 0.01,
        );

        assert.ok(
            Math.abs(interval.upper - 4.963) < 0.01,
        );
    },
);


test(
    "identical observations should have zero variance",

    () => {

        const result =
            calculateStatistics([
                10, 10, 10, 10,
            ]);

        assert.equal(
            result.standardDeviation,
            0,
        );

        assert.deepEqual(
            result.confidenceInterval95,

            {
                lower: 10,

                upper: 10,
            },
        );
    },
);


test(
    "single observation should have no confidence interval",

    () => {

        const result =
            calculateStatistics([15]);

        assert.equal(result.mean, 15);

        assert.equal(result.median, 15);

        assert.equal(
            result.standardDeviation,
            null,
        );

        assert.equal(
            result.confidenceInterval95,
            null,
        );
    },
);


test(
    "negative improvements should be preserved",

    () => {

        const result =
            calculateStatistics([
                -10, -5, 0, 5, 10,
            ]);

        assert.equal(result.mean, 0);

        assert.equal(result.minimum, -10);

        assert.equal(result.maximum, 10);
    },
);


test(
    "empty sample should be rejected",

    () => {

        assert.throws(
            () => calculateStatistics([]),

            /empty input/,
        );
    },
);


test(
    "non-finite values should be rejected",

    () => {

        assert.throws(
            () => calculateStatistics([
                1, NaN, 3,
            ]),
        );

        assert.throws(
            () => calculateStatistics([
                1, Infinity, 3,
            ]),
        );
    },
);


test(
    "statistical calculations should preserve input",

    () => {

        const values = [9, 1, 8, 2, 7];

        const before = [...values];

        calculateStatistics(values);

        assert.deepEqual(values, before);
    },
);