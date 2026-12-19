import test from "node:test";

import assert from "node:assert/strict";

import {
    SeededRandom,
} from "../src/simulation/seeded-random.js";


test(
    "same seed should produce identical sequences",
    () => {

        const first = new SeededRandom(42);

        const second = new SeededRandom(42);

        for (let i = 0; i < 1000; i++) {

            assert.equal(
                first.next(),
                second.next(),
            );
        }
    },
);


test(
    "different seeds should produce different sequences",
    () => {

        const first = new SeededRandom(42);

        const second = new SeededRandom(99);

        const a = Array.from(
            { length: 100 },
            () => first.next(),
        );

        const b = Array.from(
            { length: 100 },
            () => second.next(),
        );

        assert.notDeepEqual(a, b);
    },
);


test(
    "random values should stay within unit interval",
    () => {

        const random = new SeededRandom(42);

        for (let i = 0; i < 10000; i++) {

            const value = random.next();

            assert.ok(value >= 0);

            assert.ok(value < 1);
        }
    },
);


test(
    "integer values should remain within inclusive range",
    () => {

        const random = new SeededRandom(123);

        for (let i = 0; i < 1000; i++) {

            const value = random.integer(10, 100);

            assert.ok(Number.isInteger(value));

            assert.ok(value >= 10);

            assert.ok(value <= 100);
        }
    },
);


test(
    "equal integer bounds should return the same value",
    () => {

        const random = new SeededRandom(42);

        assert.equal(
            random.integer(50, 50),
            50,
        );
    },
);


test(
    "decimal values should remain inside requested range",
    () => {

        const random = new SeededRandom(42);

        for (let i = 0; i < 1000; i++) {

            const value = random.decimal(
                19.0,
                19.5,
            );

            assert.ok(value >= 19.0);

            assert.ok(value <= 19.5);
        }
    },
);


test(
    "zero probability should always return false",
    () => {

        const random = new SeededRandom(42);

        for (let i = 0; i < 1000; i++) {

            assert.equal(
                random.chance(0),
                false,
            );
        }
    },
);


test(
    "probability one should always return true",
    () => {

        const random = new SeededRandom(42);

        for (let i = 0; i < 1000; i++) {

            assert.equal(
                random.chance(1),
                true,
            );
        }
    },
);


test(
    "pick should select an existing value",
    () => {

        const random = new SeededRandom(42);

        const vehicles = [
            "BIKE",
            "CAR",
            "VAN",
        ];

        for (let i = 0; i < 100; i++) {

            const selected = random.pick(vehicles);

            assert.ok(
                vehicles.includes(selected),
            );
        }
    },
);


test(
    "shuffle should preserve all original elements",
    () => {

        const random = new SeededRandom(42);

        const original = [1, 2, 3, 4, 5];

        const shuffled = random.shuffle(original);

        assert.deepEqual(
            [...shuffled].sort((a, b) => a - b),
            original,
        );

        assert.deepEqual(
            original,
            [1, 2, 3, 4, 5],
        );
    },
);


test(
    "shuffle should be reproducible",
    () => {

        const first = new SeededRandom(42);

        const second = new SeededRandom(42);

        const values = [1, 2, 3, 4, 5];

        assert.deepEqual(
            first.shuffle(values),
            second.shuffle(values),
        );
    },
);


test(
    "invalid seed should be rejected",
    () => {

        assert.throws(
            () => new SeededRandom(-1),
        );

        assert.throws(
            () => new SeededRandom(1.5),
        );

        assert.throws(
            () => new SeededRandom(4294967296),
        );
    },
);


test(
    "invalid random operations should throw",
    () => {

        const random = new SeededRandom(42);

        assert.throws(
            () => random.integer(100, 10),
        );

        assert.throws(
            () => random.decimal(10, 5),
        );

        assert.throws(
            () => random.chance(1.5),
        );

        assert.throws(
            () => random.chance(-0.1),
        );

        assert.throws(
            () => random.pick([]),
        );
    },
);