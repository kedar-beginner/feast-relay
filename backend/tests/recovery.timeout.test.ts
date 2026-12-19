import test from "node:test";

import assert from "node:assert/strict";

import {
    TimeoutRecoveryProcessor,
} from "../src/modules/recovery/recovery.timeout.js";

import type {
    RecoveryTriggerResult,
} from "../src/modules/recovery/recovery.trigger.js";


function failedRecovery(
    assignmentId: string,
): RecoveryTriggerResult {

    return {
        outcome: "RECOVERY_FAILED",

        originalAssignmentId: assignmentId,

        replacement: null,

        requiresManualIntervention: true,

        evaluatedAt: new Date().toISOString(),
    };
}


test(
    "empty timeout batch should perform no recovery",
    async () => {

        let calls = 0;

        const processor = new TimeoutRecoveryProcessor({

            async trigger(id: string) {

                calls++;

                return failedRecovery(id);
            },
        });

        const summary = await processor.process([]);

        assert.equal(calls, 0);

        assert.equal(summary.attemptedCount, 0);

        assert.equal(summary.recoveredCount, 0);

        assert.equal(summary.failedCount, 0);

        assert.deepEqual(summary.results, []);
    },
);


test(
    "duplicate timeout IDs should be processed once",
    async () => {

        const processed: string[] = [];

        const processor = new TimeoutRecoveryProcessor({

            async trigger(id: string) {

                processed.push(id);

                return failedRecovery(id);
            },
        });

        const result = await processor.process([
            "A1",
            "A2",
            "A1",
            "A3",
            "A2",
        ]);

        assert.equal(result.attemptedCount, 3);

        assert.deepEqual(
            processed,
            ["A1", "A2", "A3"],
        );
    },
);


test(
    "one unexpected failure should not stop the batch",
    async (t) => {

        t.mock.method(console, "error", () => {});

        const processed: string[] = [];

        const processor = new TimeoutRecoveryProcessor({

            async trigger(id: string) {

                processed.push(id);

                if (id === "A2") {
                    throw new Error(
                        "Simulated recovery failure",
                    );
                }

                return failedRecovery(id);
            },
        });

        const result = await processor.process([
            "A1",
            "A2",
            "A3",
        ]);

        assert.equal(result.attemptedCount, 3);

        assert.equal(result.results.length, 3);

        assert.deepEqual(
            processed,
            ["A1", "A2", "A3"],
        );

        assert.equal(
            result.results[1]?.outcome,
            "RECOVERY_FAILED",
        );
    },
);


test(
    "failed recoveries should require manual intervention",
    async () => {

        const processor = new TimeoutRecoveryProcessor({

            async trigger(id: string) {
                return failedRecovery(id);
            },
        });

        const result = await processor.process([
            "A1",
            "A2",
            "A3",
        ]);

        assert.equal(result.attemptedCount, 3);

        assert.equal(result.failedCount, 3);

        assert.equal(
            result.manualInterventionCount,
            3,
        );

        assert.equal(result.recoveredCount, 0);
    },
);


test(
    "timeout recovery should process assignments sequentially",
    async () => {

        const events: string[] = [];

        const processor = new TimeoutRecoveryProcessor({

            async trigger(id: string) {

                events.push(`start-${id}`);

                await Promise.resolve();

                events.push(`end-${id}`);

                return failedRecovery(id);
            },
        });

        await processor.process([
            "A1",
            "A2",
            "A3",
        ]);

        assert.deepEqual(events, [
            "start-A1",
            "end-A1",

            "start-A2",
            "end-A2",

            "start-A3",
            "end-A3",
        ]);
    },
);