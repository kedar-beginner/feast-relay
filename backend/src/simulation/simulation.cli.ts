import {
    parseArgs,
} from "node:util";

import {
    SIMULATION_SCENARIOS,
    getSimulationScenario,
} from "./simulation.scenarios.js";

import type {
    SimulationScenarioName,
} from "./simulation.scenarios.js";

import {
    generateSimulationWorkload,
} from "./simulation.workload.js";

import {
    runSimulation,
} from "./simulation.runner.js";

import type {
    SimulationResult,
} from "./simulation.result.js";


function isSimulationScenario(
    value: string,
): value is SimulationScenarioName {

    return Object.hasOwn(
        SIMULATION_SCENARIOS,

        value,
    );
}


function printResult(
    result: SimulationResult,
): void {

    console.log(
        "\n========== FEASTRELAY SIMULATION ==========\n",
    );

    console.table({

        scenario: result.scenario,

        mode: result.mode,

        seed: result.seed,
    });


    console.log("\n=== WORKLOAD ===\n");

    console.table(result.workload);


    console.log("\n=== INITIAL DISPATCH ===\n");

    console.table(result.dispatch);


    console.log("\n=== VOLUNTEER RESPONSES ===\n");

    console.table(result.responses);

    console.log("\n=== RECOVERY OPERATIONS ===\n");

    console.table(result.recovery);


    console.log("\n=== DELIVERY OUTCOMES ===\n");

    console.table(result.deliveries);


    console.log("\n=== PERFORMANCE METRICS ===\n");

    console.table(result.metrics);


    console.log("\n=== FINAL RESOURCE STATE ===\n");

    console.table(result.resources);


    console.log("\n=== EXECUTION STATISTICS ===\n");

    console.table(result.execution);


    console.log(
        "\nSimulation completed successfully.\n",
    );
}


async function main(): Promise<void> {

    const { values } = parseArgs({

        options: {

            mode: {
                type: "string",

                default: "baseline",
            },

            scenario: {
                type: "string",

                default: "smoke",
            },

            seed: {
                type: "string",
            },

            list: {
                type: "boolean",

                default: false,
            },

            json: {
                type: "boolean",

                default: false,
            },
        },

        strict: true,

        allowPositionals: false,
    });


    if (values.list) {

        console.table(
            Object.entries(
                SIMULATION_SCENARIOS,
            ).map(
                ([key, config]) => ({

                    scenario: key,

                    donations:
                        config.donationCount,

                    volunteers:
                        config.volunteerCount,

                    ngos:
                        config.ngoCount,

                    disruptionPercent:
                        config.disruption.probability *
                        100,
                }),
            ),
        );

        return;
    }


    const scenarioName =
        values.scenario ?? "smoke";


    if (!isSimulationScenario(scenarioName)) {

        throw new Error(
            `Unknown scenario: ${scenarioName}. ` +
            "Use --list to see available scenarios.",
        );
    }


    const config =
        getSimulationScenario(
            scenarioName,
        );


    if (values.seed !== undefined) {

        if (!/^\d+$/.test(values.seed)) {

            throw new Error(
                "Seed must be a non-negative integer",
            );
        }

        const seed = Number(values.seed);

        if (
            !Number.isSafeInteger(seed) ||
            seed > 0xffffffff
        ) {

            throw new Error(
                "Seed must be an unsigned 32-bit integer",
            );
        }

        config.seed = seed;
    }


    const workload =
        generateSimulationWorkload(config);


    const mode = values.mode ?? "baseline";


    if (
        mode !== "baseline" &&
        mode !== "recovery"
    ) {

        throw new Error(
            "Invalid simulation mode. Use baseline or recovery.",
        );
    }


    const result =
        await runSimulation(
            workload,

            mode === "baseline"
                ? "BASELINE"
                : "RECOVERY_ENABLED",
        );


    if (values.json) {

        console.log(
            JSON.stringify(
                result,

                null,

                2,
            ),
        );

        return;
    }


    printResult(result);
}


main().catch((error: unknown) => {

    console.error(
        "Simulation failed:",

        error instanceof Error
            ? error.message
            : error,
    );

    process.exitCode = 1;
});