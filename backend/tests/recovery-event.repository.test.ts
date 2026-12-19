import test from "node:test";

import assert from "node:assert/strict";

import {
    InMemoryRecoveryEventRepository,
} from "../src/modules/analytics/recovery-event.repository.js";

import {
    RecoveryEventRecorder,
} from "../src/modules/analytics/recovery-event.recorder.js";

import type {
    RecoveryEvent,
} from "../src/modules/analytics/recovery-event.types.js";


function createEvent(
    id: string,

    assignmentId: string = "A1",
): RecoveryEvent {

    return {
        id,

        originalAssignmentId: assignmentId,

        replacementAssignmentId: null,

        source: "ACCEPTANCE_TIMEOUT",

        outcome: "NO_REPLACEMENT_FOUND",

        requiresManualIntervention: true,

        recordedAt: "2026-12-19T12:00:00.000Z",

        executionDurationMs: 15,
    };
}


test(
    "event repository should initially be empty",
    () => {

        const repository =
            new InMemoryRecoveryEventRepository();

        assert.equal(repository.count(), 0);

        assert.equal(repository.droppedCount(), 0);

        assert.deepEqual(repository.findAll(), []);
    },
);


test(
    "event repository should store events",
    () => {

        const repository =
            new InMemoryRecoveryEventRepository();

        const event = createEvent("E1");

        repository.append(event);

        assert.equal(repository.count(), 1);

        assert.deepEqual(
            repository.findAll(),
            [event],
        );
    },
);


test(
    "duplicate event IDs should be rejected",
    () => {

        const repository =
            new InMemoryRecoveryEventRepository();

        repository.append(createEvent("E1"));

        assert.throws(
            () => repository.append(
                createEvent("E1"),
            ),

            /Recovery event already exists/,
        );
    },
);


test(
    "events should be retrievable by assignment",
    () => {

        const repository =
            new InMemoryRecoveryEventRepository();

        repository.append(createEvent("E1", "A1"));

        repository.append(createEvent("E2", "A2"));

        repository.append(createEvent("E3", "A1"));

        const result =
            repository.findByAssignmentId("A1");

        assert.equal(result.length, 2);

        assert.deepEqual(
            result.map((event) => event.id),

            ["E1", "E3"],
        );
    },
);


test(
    "repository should evict oldest events at capacity",
    () => {

        const repository =
            new InMemoryRecoveryEventRepository(2);

        repository.append(createEvent("E1"));

        repository.append(createEvent("E2"));

        repository.append(createEvent("E3"));

        assert.equal(repository.count(), 2);

        assert.equal(repository.droppedCount(), 1);

        assert.deepEqual(
            repository.findAll().map(
                (event) => event.id,
            ),

            ["E2", "E3"],
        );
    },
);


test(
    "repository should reject invalid maximum capacity",
    () => {

        assert.throws(
            () =>
                new InMemoryRecoveryEventRepository(0),

            /positive integer/,
        );

        assert.throws(
            () =>
                new InMemoryRecoveryEventRepository(-5),

            /positive integer/,
        );
    },
);


test(
    "repository should return independent object copies",
    () => {

        const repository =
            new InMemoryRecoveryEventRepository();

        const event = createEvent("E1");

        repository.append(event);

        const first = repository.findAll();

        const second = repository.findAll();

        assert.notEqual(first[0], event);

        assert.notEqual(first[0], second[0]);

        assert.deepEqual(first, second);
    },
);


test(
    "event recorder should capture recovery failures",
    () => {

        const repository =
            new InMemoryRecoveryEventRepository();

        const recorder =
            new RecoveryEventRecorder(repository);

        recorder.record(
            "VOLUNTEER_REJECTION",

            {
                outcome: "RECOVERY_FAILED",

                originalAssignmentId: "A1",

                replacement: null,

                requiresManualIntervention: true,

                evaluatedAt:
                    "2026-12-19T12:00:00.000Z",
            },

            12.34567,
        );

        const event = repository.findAll()[0];

        assert.ok(event);

        assert.equal(
            event.outcome,
            "RECOVERY_FAILED",
        );

        assert.equal(
            event.source,
            "VOLUNTEER_REJECTION",
        );

        assert.equal(
            event.executionDurationMs,
            12.346,
        );

        assert.equal(
            event.replacementAssignmentId,
            null,
        );
    },
);


test(
    "event recorder failure should not propagate",
    (t) => {

        t.mock.method(console, "error", () => {});

        const repository =
            new InMemoryRecoveryEventRepository();

        t.mock.method(
            repository,

            "append",

            () => {
                throw new Error(
                    "Simulated event storage failure",
                );
            },
        );

        const recorder =
            new RecoveryEventRecorder(repository);

        assert.doesNotThrow(() => {

            recorder.record(
                "MANUAL",

                {
                    outcome: "RECOVERY_FAILED",

                    originalAssignmentId: "A1",

                    replacement: null,

                    requiresManualIntervention: true,

                    evaluatedAt:
                        "2026-12-19T12:00:00.000Z",
                },

                10,
            );
        });
    },
);