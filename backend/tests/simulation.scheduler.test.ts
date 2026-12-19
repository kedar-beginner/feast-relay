import test from "node:test";

import assert from "node:assert/strict";

import {
    SimulationClock,
} from "../src/simulation/simulation.clock.js";

import {
    SimulationScheduler,
} from "../src/simulation/simulation.scheduler.js";


function createScheduler() {

    const clock = new SimulationClock(
        "2026-12-25T12:00:00.000Z",
    );

    const scheduler =
        new SimulationScheduler(clock);

    return {
        clock,
        scheduler,
    };
}


test(
    "empty simulation should process zero events",
    async () => {

        const { scheduler } = createScheduler();

        const result = await scheduler.run();

        assert.equal(result.processedEvents, 0);

        assert.equal(result.pendingEvents, 0);

        assert.equal(result.elapsedSimulationMs, 0);
    },
);


test(
    "events should execute in chronological order",
    async () => {

        const { scheduler } = createScheduler();

        const order: number[] = [];

        scheduler.scheduleAfter(
            3000,
            "DISPATCH",
            () => {
                order.push(3);
            },
        );

        scheduler.scheduleAfter(
            1000,
            "DISPATCH",
            () => {
                order.push(1);
            },
        );

        scheduler.scheduleAfter(
            2000,
            "DISPATCH",
            () => {
                order.push(2);
            },
        );

        const result = await scheduler.run();

        assert.deepEqual(order, [1, 2, 3]);

        assert.equal(result.processedEvents, 3);

        assert.equal(result.elapsedSimulationMs, 3000);
    },
);


test(
    "simultaneous events should respect priority",
    async () => {

        const { scheduler } = createScheduler();

        const order: string[] = [];

        scheduler.scheduleAfter(
            1000,
            "DONATION_ARRIVED",
            () => {
                order.push("arrival");
            },
        );

        scheduler.scheduleAfter(
            1000,
            "DELIVERY_COMPLETED",
            () => {
                order.push("delivery");
            },
        );

        scheduler.scheduleAfter(
            1000,
            "ACCEPTANCE_TIMEOUT",
            () => {
                order.push("timeout");
            },
        );

        await scheduler.run();

        assert.deepEqual(order, [
            "delivery",
            "timeout",
            "arrival",
        ]);
    },
);


test(
    "equal timestamp and priority should preserve insertion order",
    async () => {

        const { scheduler } = createScheduler();

        const order: number[] = [];

        for (let index = 0; index < 100; index++) {

            scheduler.scheduleAfter(
                1000,

                "DISPATCH",

                () => {
                    order.push(index);
                },
            );
        }

        await scheduler.run();

        assert.deepEqual(
            order,

            Array.from(
                { length: 100 },

                (_, index) => index,
            ),
        );
    },
);


test(
    "event handlers should dynamically schedule new events",
    async () => {

        const { scheduler, clock } =
            createScheduler();

        const order: string[] = [];

        scheduler.scheduleAfter(
            1000,

            "DONATION_ARRIVED",

            () => {

                order.push("arrival");

                scheduler.scheduleAfter(
                    3000,

                    "VOLUNTEER_ACCEPTED",

                    () => {
                        order.push("accepted");
                    },
                );
            },
        );

        await scheduler.run();

        assert.deepEqual(order, [
            "arrival",
            "accepted",
        ]);

        assert.equal(clock.elapsedMs(), 4000);
    },
);


test(
    "scheduler should await asynchronous handlers",
    async () => {

        const { scheduler } = createScheduler();

        const order: string[] = [];

        scheduler.scheduleAfter(
            1000,

            "DISPATCH",

            async () => {

                order.push("first-start");

                await Promise.resolve();

                order.push("first-end");
            },
        );

        scheduler.scheduleAfter(
            2000,

            "DISPATCH",

            () => {
                order.push("second");
            },
        );

        await scheduler.run();

        assert.deepEqual(order, [
            "first-start",
            "first-end",
            "second",
        ]);
    },
);


test(
    "runUntil should preserve future events",
    async () => {

        const { scheduler, clock } =
            createScheduler();

        const start = clock.now();

        const order: number[] = [];

        scheduler.scheduleAfter(
            1000,
            "DISPATCH",
            () => {
                order.push(1);
            },
        );

        scheduler.scheduleAfter(
            5000,
            "DISPATCH",
            () => {
                order.push(2);
            },
        );

        const first = await scheduler.runUntil(
            start + 3000,
        );

        assert.deepEqual(order, [1]);

        assert.equal(first.pendingEvents, 1);

        assert.equal(clock.elapsedMs(), 3000);

        const second = await scheduler.run();

        assert.deepEqual(order, [1, 2]);

        assert.equal(second.pendingEvents, 0);

        assert.equal(clock.elapsedMs(), 5000);
    },
);


test(
    "events exactly at the end time should execute",
    async () => {

        const { scheduler, clock } =
            createScheduler();

        let executed = false;

        scheduler.scheduleAfter(
            1000,

            "DISPATCH",

            () => {
                executed = true;
            },
        );

        await scheduler.runUntil(
            clock.now() + 1000,
        );

        assert.equal(executed, true);
    },
);


test(
    "scheduler should reject events in the past",
    () => {

        const { scheduler, clock } =
            createScheduler();

        assert.throws(
            () => scheduler.scheduleAt(
                clock.now() - 1,

                "DISPATCH",

                () => {},
            ),

            /in the past/,
        );
    },
);


test(
    "scheduler should reject negative event delays",
    () => {

        const { scheduler } = createScheduler();

        assert.throws(
            () => scheduler.scheduleAfter(
                -10,

                "DISPATCH",

                () => {},
            ),
        );
    },
);


test(
    "scheduler should prevent nested simulation execution",
    async () => {

        const { scheduler } = createScheduler();

        scheduler.scheduleAfter(
            1000,

            "DISPATCH",

            async () => {

                await assert.rejects(
                    scheduler.run(),

                    /already running/,
                );
            },
        );

        await scheduler.run();

        assert.equal(scheduler.isRunning, false);
    },
);


test(
    "scheduler should reset running state after handler failure",
    async () => {

        const { scheduler } = createScheduler();

        scheduler.scheduleAfter(
            1000,

            "DISPATCH",

            () => {
                throw new Error(
                    "Simulated event failure",
                );
            },
        );

        await assert.rejects(
            scheduler.run(),

            /Simulated event failure/,
        );

        assert.equal(scheduler.isRunning, false);
    },
);


test(
    "scheduler should stop infinite event generation",
    async () => {

        const clock = new SimulationClock(0);

        const scheduler =
            new SimulationScheduler(clock, 10);

        function repeat(): void {

            scheduler.scheduleAfter(
                0,

                "DISPATCH",

                repeat,
            );
        }

        repeat();

        await assert.rejects(
            scheduler.run(),

            /Maximum simulation event limit exceeded/,
        );

        assert.equal(scheduler.isRunning, false);
    },
);