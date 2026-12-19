import test from "node:test";

import assert from "node:assert/strict";

import {
    loadTimeoutSchedulerConfig,
} from "../src/jobs/timeout.scheduler.config.js";


test(
    "scheduler should be disabled by default",
    () => {

        const config =
            loadTimeoutSchedulerConfig({});

        assert.equal(config.enabled, false);

        assert.equal(config.intervalMs, 30000);
    },
);


test(
    "scheduler should accept valid configuration",
    () => {

        const config = loadTimeoutSchedulerConfig({
            TIMEOUT_SCHEDULER_ENABLED: "true",

            TIMEOUT_SCHEDULER_INTERVAL_MS: "5000",
        });

        assert.equal(config.enabled, true);

        assert.equal(config.intervalMs, 5000);
    },
);


test(
    "scheduler should reject invalid enabled flag",
    () => {

        assert.throws(
            () =>
                loadTimeoutSchedulerConfig({
                    TIMEOUT_SCHEDULER_ENABLED: "yes",
                }),

            /Invalid timeout scheduler configuration/,
        );
    },
);


for (const interval of [
    "0",
    "-100",
    "999",
    "abc",
    "1.5",
    "3600001",
]) {

    test(
        `scheduler should reject interval ${interval}`,
        () => {

            assert.throws(
                () =>
                    loadTimeoutSchedulerConfig({
                        TIMEOUT_SCHEDULER_INTERVAL_MS:
                            interval,
                    }),

                /Invalid timeout scheduler configuration/,
            );
        },
    );
}


test(
    "scheduler should accept unrelated environment variables",
    () => {

        const config = loadTimeoutSchedulerConfig({
            NODE_ENV: "development",

            PORT: "3000",

            TIMEOUT_SCHEDULER_ENABLED: "true",
        });

        assert.equal(config.enabled, true);

        assert.equal(config.intervalMs, 30000);
    },
);