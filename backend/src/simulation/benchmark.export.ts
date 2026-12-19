import {
    mkdir,
    mkdtemp,
    writeFile,
} from "node:fs/promises";

import {
    join,
    resolve,
} from "node:path";

import {
    serializeCsv,
} from "./benchmark.csv.js";

import type {
    CsvRow,
} from "./benchmark.csv.js";

import type {
    BenchmarkReport,
} from "./benchmark.runner.js";

import type {
    StatisticalSummary,
} from "./benchmark.statistics.js";


export interface BenchmarkExportResult {

    readonly directory: string;

    readonly jsonPath: string;

    readonly experimentsCsvPath: string;

    readonly summaryCsvPath: string;
}


export function buildExperimentsCsv(
    report: BenchmarkReport,
): string {

    const headers = [

        "scenario",

        "seed",

        "donations",

        "volunteers",

        "ngos",

        "total_meals",

        "disruption_probability",

        "baseline_deliveries",

        "recovery_deliveries",

        "baseline_on_time_meals",

        "recovery_on_time_meals",

        "additional_on_time_meals",

        "baseline_on_time_rate_percent",

        "recovery_on_time_rate_percent",

        "improvement_percentage_points",

        "additional_deliveries",

        "recovery_attempts",

        "successful_reassignments",

        "recovered_delivered_donations",

        "recovered_on_time_meals",

        "manual_interventions",

        "baseline_execution_ms",

        "recovery_execution_ms",

        "execution_overhead_ms",
    ];


    const rows: CsvRow[] =
        report.experiments.map(
            (experiment) => {

                const {
                    baseline,
                    recovery,
                } = experiment;


                return [

                    report.summary.scenario,

                    experiment.seed,

                    baseline.workload.donations,

                    baseline.workload.volunteers,

                    baseline.workload.ngos,

                    baseline.workload.totalMeals,

                    baseline.workload
                        .configuredDisruptionProbability,

                    baseline.deliveries.delivered,

                    recovery.deliveries.delivered,

                    baseline.deliveries.onTimeMeals,

                    recovery.deliveries.onTimeMeals,

                    experiment.additionalOnTimeMeals,

                    baseline.deliveries.onTimeMeals /
                        baseline.workload.totalMeals *
                        100,

                    recovery.deliveries.onTimeMeals /
                        recovery.workload.totalMeals *
                        100,

                    experiment.improvementPercentagePoints,

                    experiment.additionalDeliveries,

                    recovery.recovery.attempted,

                    recovery.recovery.successful,

                    recovery.recovery
                        .recoveredDeliveredDonations,

                    recovery.recovery
                        .recoveredOnTimeMeals,

                    recovery.recovery
                        .manualInterventions,

                    baseline.execution.executionTimeMs,

                    recovery.execution.executionTimeMs,

                    experiment.executionOverheadMs,
                ];
            },
        );


    return serializeCsv(
        headers,

        rows,
    );
}


export function buildSummaryCsv(
    report: BenchmarkReport,
): string {

    const summary = report.summary;


    const headers = [

        "scenario",

        "metric",

        "unit",

        "sample_count",

        "mean",

        "median",

        "minimum",

        "maximum",

        "standard_deviation",

        "confidence_95_lower",

        "confidence_95_upper",

        "wins",

        "ties",

        "losses",

        "win_rate_percent",
    ];


    const metrics: readonly [
        string,
        string,
        StatisticalSummary,
    ][] = [

        [
            "baseline_on_time_rate",
            "percent",
            summary.baselineOnTimeRate,
        ],

        [
            "recovery_on_time_rate",
            "percent",
            summary.recoveryOnTimeRate,
        ],

        [
            "improvement",
            "percentage_points",
            summary.improvementPercentagePoints,
        ],

        [
            "additional_on_time_meals",
            "meals",
            summary.additionalOnTimeMeals,
        ],

        [
            "additional_deliveries",
            "deliveries",
            summary.additionalDeliveries,
        ],

        [
            "baseline_execution",
            "milliseconds",
            summary.baselineExecutionMs,
        ],

        [
            "recovery_execution",
            "milliseconds",
            summary.recoveryExecutionMs,
        ],

        [
            "execution_overhead",
            "milliseconds",
            summary.executionOverheadMs,
        ],
    ];


    const rows: CsvRow[] = metrics.map(
        ([name, unit, statistics]) => [

            summary.scenario,

            name,

            unit,

            statistics.count,

            statistics.mean,

            statistics.median,

            statistics.minimum,

            statistics.maximum,

            statistics.standardDeviation,

            statistics.confidenceInterval95
                ?.lower ?? null,

            statistics.confidenceInterval95
                ?.upper ?? null,

            summary.wins,

            summary.ties,

            summary.losses,

            summary.winRatePercent,
        ],
    );


    return serializeCsv(
        headers,

        rows,
    );
}


function createDirectoryPrefix(
    scenario: string,

    timestamp: string,
): string {

    const safeScenario = scenario
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");


    const safeTimestamp =
        timestamp.replace(/[:.]/g, "-");


    return (
        `${safeScenario || "benchmark"}` +
        `-${safeTimestamp}-`
    );
}


export async function exportBenchmarkReport(
    report: BenchmarkReport,

    outputDirectory: string = "reports",
): Promise<BenchmarkExportResult> {

    const generatedAt =
        new Date().toISOString();


    const root = resolve(outputDirectory);


    const experimentsCsv =
        buildExperimentsCsv(report);


    const summaryCsv =
        buildSummaryCsv(report);


    const json = JSON.stringify(

        {
            schemaVersion: 1,

            generatedAt,

            runtime: {

                nodeVersion: process.version,

                platform: process.platform,

                architecture: process.arch,
            },

            ...report,
        },

        null,

        2,
    );


    await mkdir(
        root,

        {
            recursive: true,
        },
    );


    const prefix = createDirectoryPrefix(
        report.summary.scenario,

        generatedAt,
    );


    const directory = await mkdtemp(
        join(root, prefix),
    );


    const jsonPath = join(
        directory,

        "report.json",
    );


    const experimentsCsvPath = join(
        directory,

        "experiments.csv",
    );


    const summaryCsvPath = join(
        directory,

        "summary.csv",
    );


    await Promise.all([

        writeFile(
            jsonPath,

            json + "\n",

            "utf8",
        ),

        writeFile(
            experimentsCsvPath,

            experimentsCsv,

            "utf8",
        ),

        writeFile(
            summaryCsvPath,

            summaryCsv,

            "utf8",
        ),
    ]);


    return {

        directory,

        jsonPath,

        experimentsCsvPath,

        summaryCsvPath,
    };
}