import {
    calculateStatistics,
} from "./benchmark.statistics.js";

import type {
    StatisticalSummary,
} from "./benchmark.statistics.js";

import {
    generateSimulationWorkload,
} from "./simulation.workload.js";

import {
    runBaselineSimulation,
    runRecoverySimulation,
} from "./simulation.runner.js";

import type {
    SimulationConfig,
} from "./simulation.config.js";

import type {
    SimulationResult,
} from "./simulation.result.js";


export interface PairedExperiment {

    readonly seed: number;

    readonly baseline: SimulationResult;

    readonly recovery: SimulationResult;

    readonly additionalOnTimeMeals: number;

    readonly improvementPercentagePoints: number;

    readonly additionalDeliveries: number;

    readonly executionOverheadMs: number;
}


export interface BenchmarkSummary {

    readonly scenario: string;

    readonly runs: number;

    readonly wins: number;

    readonly ties: number;

    readonly losses: number;

    readonly winRatePercent: number;

    readonly baselineOnTimeRate:
        StatisticalSummary;

    readonly recoveryOnTimeRate:
        StatisticalSummary;

    readonly improvementPercentagePoints:
        StatisticalSummary;

    readonly additionalOnTimeMeals:
        StatisticalSummary;

    readonly additionalDeliveries:
        StatisticalSummary;

    readonly baselineExecutionMs:
        StatisticalSummary;

    readonly recoveryExecutionMs:
        StatisticalSummary;

    readonly executionOverheadMs:
        StatisticalSummary;
}


export interface BenchmarkReport {

    readonly config: SimulationConfig;

    readonly seeds: readonly number[];

    readonly experiments: readonly PairedExperiment[];

    readonly summary: BenchmarkSummary;
}


export type BenchmarkProgressHandler = (
    completed: number,

    total: number,

    experiment: PairedExperiment,
) => void;


function onTimeRate(
    result: SimulationResult,
): number {

    const total = result.workload.totalMeals;

    if (total <= 0) {
        throw new Error(
            "Benchmark requires positive meal quantity",
        );
    }

    return (
        result.deliveries.onTimeMeals /
        total
    ) * 100;
}


export async function runPairedExperiment(
    config: SimulationConfig,

    seed: number,

    recoveryFirst: boolean = false,
): Promise<PairedExperiment> {

    const workload =
        generateSimulationWorkload({

            ...config,

            seed,
        });


    let baseline: SimulationResult;

    let recovery: SimulationResult;


    if (recoveryFirst) {

        recovery =
            await runRecoverySimulation(
                workload,
            );

        baseline =
            await runBaselineSimulation(
                workload,
            );

    } else {

        baseline =
            await runBaselineSimulation(
                workload,
            );

        recovery =
            await runRecoverySimulation(
                workload,
            );
    }


    if (
        baseline.workload.totalMeals !==
        recovery.workload.totalMeals
    ) {

        throw new Error(
            "Paired workload meal quantity mismatch",
        );
    }


    if (
        baseline.workload.donations !==
        recovery.workload.donations
    ) {

        throw new Error(
            "Paired workload donation count mismatch",
        );
    }


    const additionalOnTimeMeals =
        recovery.deliveries.onTimeMeals -
        baseline.deliveries.onTimeMeals;


    const improvementPercentagePoints =
        onTimeRate(recovery) -
        onTimeRate(baseline);


    const additionalDeliveries =
        recovery.deliveries.delivered -
        baseline.deliveries.delivered;


    const executionOverheadMs =
        recovery.execution.executionTimeMs -
        baseline.execution.executionTimeMs;


    return {

        seed,

        baseline,

        recovery,

        additionalOnTimeMeals,

        improvementPercentagePoints,

        additionalDeliveries,

        executionOverheadMs,
    };
}


export function summarizePairedExperiments(
    experiments: readonly PairedExperiment[],
): BenchmarkSummary {

    if (experiments.length === 0) {

        throw new Error(
            "Benchmark requires at least one experiment",
        );
    }


    const scenario =
        experiments[0]!.baseline.scenario;


    let wins = 0;

    let ties = 0;

    let losses = 0;


    for (const experiment of experiments) {

        if (
            experiment.baseline.scenario !== scenario ||
            experiment.recovery.scenario !== scenario
        ) {

            throw new Error(
                "Cannot combine different benchmark scenarios",
            );
        }


        if (experiment.additionalOnTimeMeals > 0) {

            wins++;

        } else if (
            experiment.additionalOnTimeMeals < 0
        ) {

            losses++;

        } else {

            ties++;
        }
    }


    return {

        scenario,

        runs: experiments.length,

        wins,

        ties,

        losses,

        winRatePercent:
            wins / experiments.length * 100,


        baselineOnTimeRate:
            calculateStatistics(
                experiments.map(
                    (experiment) =>
                        onTimeRate(
                            experiment.baseline,
                        ),
                ),
            ),


        recoveryOnTimeRate:
            calculateStatistics(
                experiments.map(
                    (experiment) =>
                        onTimeRate(
                            experiment.recovery,
                        ),
                ),
            ),


        improvementPercentagePoints:
            calculateStatistics(
                experiments.map(
                    (experiment) =>
                        experiment.improvementPercentagePoints,
                ),
            ),


        additionalOnTimeMeals:
            calculateStatistics(
                experiments.map(
                    (experiment) =>
                        experiment.additionalOnTimeMeals,
                ),
            ),


        additionalDeliveries:
            calculateStatistics(
                experiments.map(
                    (experiment) =>
                        experiment.additionalDeliveries,
                ),
            ),


        baselineExecutionMs:
            calculateStatistics(
                experiments.map(
                    (experiment) =>
                        experiment.baseline
                            .execution.executionTimeMs,
                ),
            ),


        recoveryExecutionMs:
            calculateStatistics(
                experiments.map(
                    (experiment) =>
                        experiment.recovery
                            .execution.executionTimeMs,
                ),
            ),


        executionOverheadMs:
            calculateStatistics(
                experiments.map(
                    (experiment) =>
                        experiment.executionOverheadMs,
                ),
            ),
    };
}


export async function runBenchmark(
    config: SimulationConfig,

    seeds: readonly number[],

    onProgress?: BenchmarkProgressHandler,
): Promise<BenchmarkReport> {

    if (seeds.length === 0) {

        throw new Error(
            "Benchmark requires at least one seed",
        );
    }


    if (new Set(seeds).size !== seeds.length) {

        throw new Error(
            "Benchmark seeds must be unique",
        );
    }


    for (const seed of seeds) {

        if (
            !Number.isSafeInteger(seed) ||
            seed < 0 ||
            seed > 0xffffffff
        ) {

            throw new RangeError(
                "Invalid benchmark seed",
            );
        }
    }


    const experiments: PairedExperiment[] = [];


    for (const [index, seed] of seeds.entries()) {

        const experiment =
            await runPairedExperiment(

                config,

                seed,

                index % 2 === 1,
            );


        experiments.push(experiment);


        onProgress?.(
            index + 1,

            seeds.length,

            experiment,
        );
    }


    return {

        config: structuredClone(config),

        seeds: [...seeds],

        experiments,

        summary:
            summarizePairedExperiments(
                experiments,
            ),
    };
}