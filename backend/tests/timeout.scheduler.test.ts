import test from "node:test";

import assert from "node:assert/strict";

import {
    setImmediate as waitForImmediate,
} from "node:timers/promises";

import {
    TimeoutScheduler,
} from "../src/jobs/timeout.scheduler.js";

import type {
    ProcessedTimeoutResult,
} from "../src/modules/assignments/assignment.service.js";


function emptyResult(): ProcessedTimeoutResult {

    return {
        evaluatedAt: new Date().toISOString(),

        processedCount: 0,

        timedOutAssignmentIds: [],
    };
}


test(
    "disabled scheduler should not start",
    () => {

        const scheduler = new TimeoutScheduler(
            {
                async processAcceptanceTimeouts() {
                    return emptyResult();
                },
            },

            {
                enabled: false,

                intervalMs: 1000,
            },
        );

        scheduler.start();

        assert.equal(scheduler.isStarted, false);

        assert.equal(scheduler.isRunning, false);
    },
);


test(
    "runOnce should execute the job",
    async () => {

        let calls = 0;

        const scheduler = new TimeoutScheduler(
            {
                async processAcceptanceTimeouts() {

                    calls++;

                    return emptyResult();
                },
            },

            {
                enabled: true,

                intervalMs: 1000,
            },
        );

        await scheduler.runOnce();

        assert.equal(calls, 1);

        assert.equal(scheduler.isRunning, false);
    },
);


test(
    "scheduler should execute periodically",
    async (t) => {

        t.mock.timers.enable({
            apis: ["setInterval"],
        });

        t.mock.method(console, "info", () => {});

        let calls = 0;

        const scheduler = new TimeoutScheduler(
            {
                async processAcceptanceTimeouts() {

                    calls++;

                    return emptyResult();
                },
            },

            {
                enabled: true,

                intervalMs: 1000,
            },
        );

        scheduler.start();

        assert.equal(scheduler.isStarted, true);

        t.mock.timers.tick(1000);

        await waitForImmediate();

        assert.equal(calls, 1);

        t.mock.timers.tick(1000);

        await waitForImmediate();

        assert.equal(calls, 2);

        await scheduler.stop();

        assert.equal(scheduler.isStarted, false);
    },
);


test(
    "calling start multiple times should create one timer",
    async (t) => {

        t.mock.timers.enable({
            apis: ["setInterval"],
        });

        const info = t.mock.method(
            console,
            "info",
            () => {},
        );

        const scheduler = new TimeoutScheduler(
            {
                async processAcceptanceTimeouts() {
                    return emptyResult();
                },
            },

            {
                enabled: true,

                intervalMs: 1000,
            },
        );

        scheduler.start();

        scheduler.start();

        scheduler.start();

        assert.equal(
            info.mock.callCount(),
            1,
        );

        await scheduler.stop();
    },
);


test(
    "scheduler should prevent overlapping executions",
    async () => {

        let calls = 0;

        let release!: () => void;

        const blocker = new Promise<void>(
            (resolve) => {
                release = resolve;
            },
        );

        const scheduler = new TimeoutScheduler(
            {
                async processAcceptanceTimeouts() {

                    calls++;

                    await blocker;

                    return emptyResult();
                },
            },

            {
                enabled: true,

                intervalMs: 1000,
            },
        );

        const first = scheduler.runOnce();

        await Promise.resolve();

        assert.equal(scheduler.isRunning, true);

        await scheduler.runOnce();

        await scheduler.runOnce();

        assert.equal(calls, 1);

        release();

        await first;

        assert.equal(scheduler.isRunning, false);

        await scheduler.runOnce();

        assert.equal(calls, 2);
    },
);


test(
    "scheduler should recover after execution failure",
    async (t) => {

        const errorLog = t.mock.method(
            console,
            "error",
            () => {},
        );

        let calls = 0;

        const scheduler = new TimeoutScheduler(
            {
                async processAcceptanceTimeouts() {

                    calls++;

                    if (calls === 1) {
                        throw new Error(
                            "Simulated timeout failure",
                        );
                    }

                    return emptyResult();
                },
            },

            {
                enabled: true,

                intervalMs: 1000,
            },
        );

        await scheduler.runOnce();

        assert.equal(scheduler.isRunning, false);

        assert.equal(
            errorLog.mock.callCount(),
            1,
        );

        await scheduler.runOnce();

        assert.equal(calls, 2);

        assert.equal(scheduler.isRunning, false);
    },
);


test(
    "stopped scheduler should perform no future executions",
    async (t) => {

        t.mock.timers.enable({
            apis: ["setInterval"],
        });

        t.mock.method(console, "info", () => {});

        let calls = 0;

        const scheduler = new TimeoutScheduler(
            {
                async processAcceptanceTimeouts() {

                    calls++;

                    return emptyResult();
                },
            },

            {
                enabled: true,

                intervalMs: 1000,
            },
        );

        scheduler.start();

        await scheduler.stop();

        t.mock.timers.tick(10000);

        await waitForImmediate();

        assert.equal(calls, 0);
    },
);


test(
    "shutdown should wait for active execution",
    async () => {

        let release!: () => void;

        let shutdownCompleted = false;

        const blocker = new Promise<void>(
            (resolve) => {
                release = resolve;
            },
        );

        const scheduler = new TimeoutScheduler(
            {
                async processAcceptanceTimeouts() {

                    await blocker;

                    return emptyResult();
                },
            },

            {
                enabled: true,

                intervalMs: 1000,
            },
        );

        const execution = scheduler.runOnce();

        await Promise.resolve();

        const shutdown = scheduler.stop()
            .then(() => {
                shutdownCompleted = true;
            });

        await Promise.resolve();

        assert.equal(shutdownCompleted, false);

        release();

        await Promise.all([
            execution,
            shutdown,
        ]);

        assert.equal(shutdownCompleted, true);

        assert.equal(scheduler.isRunning, false);
    },
);