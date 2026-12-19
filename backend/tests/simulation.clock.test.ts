import test from "node:test";

import assert from "node:assert/strict";

import {
    SimulationClock,
} from "../src/simulation/simulation.clock.js";


const START = "2026-12-25T12:00:00.000Z";


test(
    "clock should initialize at the provided timestamp",
    () => {

        const clock = new SimulationClock(START);

        assert.equal(clock.nowISO(), START);

        assert.equal(clock.now(), Date.parse(START));

        assert.equal(clock.elapsedMs(), 0);
    },
);


test(
    "clock should advance by a duration",
    () => {

        const clock = new SimulationClock(START);

        clock.advanceBy(300000);

        assert.equal(
            clock.nowISO(),
            "2026-12-25T12:05:00.000Z",
        );

        assert.equal(clock.elapsedMs(), 300000);
    },
);


test(
    "clock should advance to an absolute timestamp",
    () => {

        const clock = new SimulationClock(START);

        const target = Date.parse(
            "2026-12-25T14:00:00.000Z",
        );

        clock.advanceTo(target);

        assert.equal(clock.now(), target);

        assert.equal(
            clock.elapsedMs(),
            2 * 60 * 60 * 1000,
        );
    },
);


test(
    "clock should reject backward movement",
    () => {

        const clock = new SimulationClock(START);

        assert.throws(
            () => clock.advanceTo(clock.now() - 1),

            /cannot move backwards/,
        );
    },
);


test(
    "clock should reject invalid timestamps",
    () => {

        assert.throws(
            () => new SimulationClock("invalid-date"),
        );

        assert.throws(
            () => new SimulationClock(Infinity),
        );
    },
);


test(
    "clock should reject invalid durations",
    () => {

        const clock = new SimulationClock(START);

        assert.throws(
            () => clock.advanceBy(-1),
        );

        assert.throws(
            () => clock.advanceBy(2.5),
        );

        assert.throws(
            () => clock.advanceBy(NaN),
        );
    },
);