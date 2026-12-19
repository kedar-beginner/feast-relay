import { parseArgs } from "node:util";

import {
    SIMULATION_SCENARIOS,
    getSimulationScenario,
} from "./simulation.scenarios.js";

import type {
    SimulationScenarioName,
} from "./simulation.scenarios.js";

import {
    runBenchmark,
} from "./benchmark.runner.js";

import type {
    StatisticalSummary,
} from "./benchmark.statistics.js";

import {
    exportBenchmarkReport,
} from "./benchmark.export.js";


function isScenario(
    value: string,
): value is SimulationScenarioName {

    return Object.hasOwn(
        SIMULATION_SCENARIOS,
        value,
    );
}


function parseInteger(
    value: string,

    name: string,

    minimum: number,

    maximum: number,
): number {

    if (!/^\d+$/.test(value)) {

        throw new Error(
            `${name} must be an integer`,
        );
    }

    const parsed = Number(value);

    if (
        !Number.isSafeInteger(parsed) ||
        parsed < minimum ||
        parsed > maximum
    ) {

        throw new Error(
            `${name} must be between ${minimum} and ${maximum}`,
        );
    }

    return parsed;
}


function formatStatistics(
    metric: string,

    statistics: StatisticalSummary,
) {

    const interval =
        statistics.confidenceInterval95;

    return {

        metric,

        mean:
            Number(statistics.mean.toFixed(3)),

        median:
            Number(statistics.median.toFixed(3)),

        minimum:
            Number(statistics.minimum.toFixed(3)),

        maximum:
            Number(statistics.maximum.toFixed(3)),

        stdDev:
            statistics.standardDeviation === null
                ? "N/A"
                : Number(
                    statistics.standardDeviation
                        .toFixed(3),
                ),

        confidence95:
            interval === null
                ? "N/A"
                : `[${interval.lower.toFixed(3)}, ${interval.upper.toFixed(3)}]`,
    };
}


async function main(): Promise<void> {

    const { values } = parseArgs({

        options: {

            scenario: {
                type: "string",

                default: "smoke",
            },

            runs: {
                type: "string",

                default: "5",
            },

            seed: {
                type: "string",

                default: "42",
            },

            json: {
                type: "boolean",

                default: false,
            },

            export: {
                type: "boolean",

                default: false,
            },

            output: {
                type: "string",

                default: "reports",
            },
        },

        strict: true,

        allowPositionals: false,
    });


    const scenario =
        values.scenario ?? "smoke";


    if (!isScenario(scenario)) {

        throw new Error(
            `Unknown benchmark scenario: ${scenario}`,
        );
    }


    const runs = parseInteger(
        values.runs ?? "5",

        "Runs",

        1,

        1000,
    );


    const firstSeed = parseInteger(
        values.seed ?? "42",

        "Seed",

        0,

        0xffffffff,
    );


    if (firstSeed + runs - 1 > 0xffffffff) {

        throw new Error(
            "Requested seed range exceeds uint32 limit",
        );
    }


    const seeds = Array.from(
        { length: runs },

        (_, index) => firstSeed + index,
    );


    const config =
        getSimulationScenario(scenario);


    if (!values.json) {

        console.log(
            "\n========== FEASTRELAY BENCHMARK ==========\n",
        );

        console.table({

            scenario: config.name,

            runs,

            firstSeed,

            donationCount: config.donationCount,

            volunteerCount: config.volunteerCount,

            ngoCount: config.ngoCount,

            disruptionPercent:
                config.disruption.probability * 100,
        });
    }


    const startedAt = performance.now();


    const report = await runBenchmark(

        config,

        seeds,

        (completed, total, experiment) => {

            if (values.json) {
                return;
            }

            console.log(

                `[${completed}/${total}] ` +

                `Seed ${experiment.seed} | ` +

                `Additional meals: ` +

                `${experiment.additionalOnTimeMeals} | ` +

                `Gain: ` +

                `${experiment.improvementPercentagePoints.toFixed(3)} pp`,
            );
        },
    );


    const durationMs =
        performance.now() - startedAt;

    if (values.export) {

        const exported =
            await exportBenchmarkReport(
                report,

                values.output ?? "reports",
            );


        if (!values.json) {

            console.log(
                "\n=== EXPORTED BENCHMARK FILES ===\n",
            );

            console.table({

                directory:
                    exported.directory,

                json:
                    exported.jsonPath,

                experiments:
                    exported.experimentsCsvPath,

                summary:
                    exported.summaryCsvPath,
            });
        }
    }

    if (values.json) {

        console.log(
            JSON.stringify(
                report,

                null,

                2,
            ),
        );

        return;
    }


    console.log(
        "\n=== INDIVIDUAL EXPERIMENTS ===\n",
    );


    console.table(
        report.experiments.map(
            (experiment) => ({

                seed:
                    experiment.seed,

                donated:
                    experiment.baseline
                        .workload.totalMeals,

                baselineMeals:
                    experiment.baseline
                        .deliveries.onTimeMeals,

                recoveryMeals:
                    experiment.recovery
                        .deliveries.onTimeMeals,

                additionalMeals:
                    experiment.additionalOnTimeMeals,

                gainPP:
                    Number(
                        experiment
                            .improvementPercentagePoints
                            .toFixed(3),
                    ),

                recoveries:
                    experiment.recovery
                        .recovery.successful,

                baselineMs:
                    experiment.baseline
                        .execution.executionTimeMs,

                recoveryMs:
                    experiment.recovery
                        .execution.executionTimeMs,
            }),
        ),
    );


    const summary = report.summary;


    console.log(
        "\n=== STATISTICAL RESULTS ===\n",
    );


    console.table([

        formatStatistics(
            "Baseline on-time rate (%)",

            summary.baselineOnTimeRate,
        ),

        formatStatistics(
            "Recovery on-time rate (%)",

            summary.recoveryOnTimeRate,
        ),

        formatStatistics(
            "Improvement (pp)",

            summary.improvementPercentagePoints,
        ),

        formatStatistics(
            "Additional on-time meals",

            summary.additionalOnTimeMeals,
        ),

        formatStatistics(
            "Additional deliveries",

            summary.additionalDeliveries,
        ),

        formatStatistics(
            "Baseline runtime (ms)",

            summary.baselineExecutionMs,
        ),

        formatStatistics(
            "Recovery runtime (ms)",

            summary.recoveryExecutionMs,
        ),

        formatStatistics(
            "Runtime overhead (ms)",

            summary.executionOverheadMs,
        ),
    ]);


    console.log(
        "\n=== BENCHMARK SUMMARY ===\n",
    );


    console.table({

        experiments: summary.runs,

        wins: summary.wins,

        ties: summary.ties,

        losses: summary.losses,

        winRatePercent:
            Number(
                summary.winRatePercent.toFixed(2),
            ),

        totalBenchmarkSeconds:
            Number(
                (durationMs / 1000).toFixed(3),
            ),
    });
}


main().catch((error: unknown) => {

    console.error(
        "Benchmark failed:",

        error instanceof Error
            ? error.message
            : error,
    );

    process.exitCode = 1;
});