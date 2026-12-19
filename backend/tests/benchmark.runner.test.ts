import test from "node:test";

import assert from "node:assert/strict";

import {
    runBenchmark,
    runPairedExperiment,
    summarizePairedExperiments,
} from "../src/simulation/benchmark.runner.js";

import {
    getSimulationScenario,
} from "../src/simulation/simulation.scenarios.js";


test(
    "paired experiment should use identical workload totals",

    async () => {

        const result =
            await runPairedExperiment(
                getSimulationScenario("smoke"),

                42,
            );

        assert.deepEqual(
            result.baseline.workload,

            result.recovery.workload,
        );

        assert.equal(result.baseline.seed, 42);

        assert.equal(result.recovery.seed, 42);
    },
);


test(
    "paired experiment should calculate meal difference",

    async () => {

        const result =
            await runPairedExperiment(
                getSimulationScenario("smoke"),

                42,
            );

        assert.equal(
            result.additionalOnTimeMeals,

            result.recovery.deliveries.onTimeMeals -
                result.baseline.deliveries.onTimeMeals,
        );
    },
);


test(
    "changing execution order should preserve business outcomes",

    async () => {

        const config =
            getSimulationScenario("smoke");

        const first =
            await runPairedExperiment(
                config,
                42,
                false,
            );

        const second =
            await runPairedExperiment(
                config,
                42,
                true,
            );

        assert.equal(
            first.additionalOnTimeMeals,

            second.additionalOnTimeMeals,
        );

        assert.equal(
            first.improvementPercentagePoints,

            second.improvementPercentagePoints,
        );

        assert.deepEqual(
            first.baseline.deliveries,

            second.baseline.deliveries,
        );

        assert.deepEqual(
            first.recovery.deliveries,

            second.recovery.deliveries,
        );
    },
);


test(
    "benchmark should execute every provided seed",

    async () => {

        const seeds = [42, 43, 44];

        const report =
            await runBenchmark(
                getSimulationScenario("smoke"),

                seeds,
            );

        assert.equal(
            report.experiments.length,
            3,
        );

        assert.equal(
            report.summary.runs,
            3,
        );

        assert.deepEqual(
            report.seeds,
            seeds,
        );

        assert.equal(
            report.summary.wins +
                report.summary.losses +
                report.summary.ties,

            seeds.length,
        );
    },
);


test(
    "no disruption benchmark should produce zero improvement",

    async () => {

        const config =
            getSimulationScenario("smoke");

        config.disruption.probability = 0;

        const report =
            await runBenchmark(
                config,

                [42, 43, 44],
            );

        assert.equal(
            report.summary.additionalOnTimeMeals.mean,

            0,
        );

        assert.equal(
            report.summary.improvementPercentagePoints.mean,

            0,
        );

        assert.equal(report.summary.ties, 3);

        assert.equal(report.summary.wins, 0);

        assert.equal(report.summary.losses, 0);
    },
);


test(
    "benchmark should reject duplicate seeds",

    async () => {

        await assert.rejects(
            runBenchmark(
                getSimulationScenario("smoke"),

                [42, 42],
            ),

            /unique/,
        );
    },
);


test(
    "benchmark should reject empty seed list",

    async () => {

        await assert.rejects(
            runBenchmark(
                getSimulationScenario("smoke"),

                [],
            ),

            /at least one seed/,
        );
    },
);


test(
    "benchmark should reject invalid seeds",

    async () => {

        await assert.rejects(
            runBenchmark(
                getSimulationScenario("smoke"),

                [-1],
            ),

            /Invalid benchmark seed/,
        );
    },
);


test(
    "benchmark should report progress",

    async () => {

        const progress: number[] = [];

        await runBenchmark(
            getSimulationScenario("smoke"),

            [10, 20, 30],

            (completed) => {
                progress.push(completed);
            },
        );

        assert.deepEqual(
            progress,

            [1, 2, 3],
        );
    },
);


test(
    "benchmark should preserve original configuration",

    async () => {

        const config =
            getSimulationScenario("smoke");

        const before =
            structuredClone(config);

        await runBenchmark(
            config,

            [42, 43],
        );

        assert.deepEqual(config, before);
    },
);


test(
    "empty experiment summary should be rejected",

    () => {

        assert.throws(
            () => summarizePairedExperiments([]),

            /at least one experiment/,
        );
    },
);