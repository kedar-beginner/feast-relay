import test from "node:test";

import assert from "node:assert/strict";

import {
    mkdtemp,
    readFile,
    readdir,
    rm,
} from "node:fs/promises";

import {
    tmpdir,
} from "node:os";

import {
    join,
} from "node:path";

import {
    getSimulationScenario,
} from "../src/simulation/simulation.scenarios.js";

import {
    runBenchmark,
} from "../src/simulation/benchmark.runner.js";

import {
    buildExperimentsCsv,
    buildSummaryCsv,
    exportBenchmarkReport,
} from "../src/simulation/benchmark.export.js";


async function createReport() {

    const config =
        getSimulationScenario("smoke");

    return runBenchmark(
        config,

        [42, 43],
    );
}


test(
    "experiment CSV should contain one row per seed",

    async () => {

        const report = await createReport();

        const csv = buildExperimentsCsv(report);

        const lines = csv.trim().split("\r\n");

        assert.equal(
            lines.length,
            report.experiments.length + 1,
        );

        assert.ok(
            lines[0]?.includes(
                "additional_on_time_meals",
            ),
        );

        assert.ok(
            lines[0]?.includes(
                "improvement_percentage_points",
            ),
        );
    },
);


test(
    "summary CSV should contain all statistical metrics",

    async () => {

        const report = await createReport();

        const csv = buildSummaryCsv(report);

        const lines = csv.trim().split("\r\n");

        assert.equal(lines.length, 9);

        assert.ok(
            csv.includes("baseline_on_time_rate"),
        );

        assert.ok(
            csv.includes("recovery_on_time_rate"),
        );

        assert.ok(
            csv.includes("additional_on_time_meals"),
        );

        assert.ok(
            csv.includes("confidence_95_lower"),
        );
    },
);


test(
    "exporter should create all three benchmark files",

    async (t) => {

        const root = await mkdtemp(
            join(
                tmpdir(),

                "feast-relay-benchmark-",
            ),
        );

        t.after(async () => {

            await rm(
                root,

                {
                    recursive: true,

                    force: true,
                },
            );
        });


        const report = await createReport();


        const exported =
            await exportBenchmarkReport(
                report,

                root,
            );


        const files = await readdir(
            exported.directory,
        );


        assert.deepEqual(
            files.sort(),

            [
                "experiments.csv",

                "report.json",

                "summary.csv",
            ],
        );
    },
);


test(
    "JSON export should preserve original benchmark data",

    async (t) => {

        const root = await mkdtemp(
            join(
                tmpdir(),

                "feast-relay-json-",
            ),
        );

        t.after(async () => {

            await rm(root, {
                recursive: true,

                force: true,
            });
        });


        const report = await createReport();


        const exported =
            await exportBenchmarkReport(
                report,

                root,
            );


        const content = await readFile(
            exported.jsonPath,

            "utf8",
        );


        const parsed = JSON.parse(content);


        assert.equal(parsed.schemaVersion, 1);

        assert.deepEqual(
            parsed.seeds,
            report.seeds,
        );

        assert.deepEqual(
            parsed.summary,
            report.summary,
        );

        assert.deepEqual(
            parsed.experiments,
            report.experiments,
        );

        assert.equal(
            parsed.runtime.nodeVersion,
            process.version,
        );

        assert.ok(
            Number.isFinite(
                Date.parse(parsed.generatedAt),
            ),
        );
    },
);


test(
    "repeated exports should preserve previous reports",

    async (t) => {

        const root = await mkdtemp(
            join(
                tmpdir(),

                "feast-relay-repeat-",
            ),
        );

        t.after(async () => {

            await rm(root, {
                recursive: true,

                force: true,
            });
        });


        const report = await createReport();


        const first =
            await exportBenchmarkReport(
                report,

                root,
            );


        const second =
            await exportBenchmarkReport(
                report,

                root,
            );


        assert.notEqual(
            first.directory,
            second.directory,
        );


        const directories = await readdir(root);

        assert.equal(directories.length, 2);


        const firstContent = await readFile(
            first.jsonPath,

            "utf8",
        );

        const secondContent = await readFile(
            second.jsonPath,

            "utf8",
        );


        assert.deepEqual(
            JSON.parse(firstContent).summary,

            JSON.parse(secondContent).summary,
        );
    },
);


test(
    "single-seed export should preserve missing confidence intervals",

    async () => {

        const report = await runBenchmark(
            getSimulationScenario("smoke"),

            [42],
        );


        const csv = buildSummaryCsv(report);


        assert.equal(
            csv.includes("undefined"),
            false,
        );

        assert.equal(
            csv.includes("NaN"),
            false,
        );

        assert.equal(
            csv.includes("Infinity"),
            false,
        );
    },
);


test(
    "exported CSV should preserve paired experiment values",

    async (t) => {

        const root = await mkdtemp(
            join(
                tmpdir(),

                "feast-relay-csv-",
            ),
        );

        t.after(async () => {

            await rm(root, {
                recursive: true,

                force: true,
            });
        });


        const report = await createReport();


        const exported =
            await exportBenchmarkReport(
                report,

                root,
            );


        const experimentsCsv = await readFile(
            exported.experimentsCsvPath,

            "utf8",
        );


        const summaryCsv = await readFile(
            exported.summaryCsvPath,

            "utf8",
        );


        assert.equal(
            experimentsCsv,

            buildExperimentsCsv(report),
        );

        assert.equal(
            summaryCsv,

            buildSummaryCsv(report),
        );
    },
);


test(
    "report generation should not mutate benchmark results",

    async () => {

        const report = await createReport();

        const before = structuredClone(report);

        buildExperimentsCsv(report);

        buildSummaryCsv(report);

        assert.deepEqual(report, before);
    },
);