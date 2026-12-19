import test from "node:test";

import assert from "node:assert/strict";

import {
    MinHeap,
} from "../src/simulation/min-heap.js";

import {
    SeededRandom,
} from "../src/simulation/seeded-random.js";


test(
    "empty heap should return undefined",
    () => {

        const heap = new MinHeap<number>(
            (a, b) => a - b,
        );

        assert.equal(heap.size, 0);

        assert.equal(heap.isEmpty, true);

        assert.equal(heap.peek(), undefined);

        assert.equal(heap.pop(), undefined);
    },
);


test(
    "heap should extract elements in ascending order",
    () => {

        const heap = new MinHeap<number>(
            (a, b) => a - b,
        );

        for (const value of [8, 4, 10, 1, 7, 3]) {
            heap.push(value);
        }

        const result: number[] = [];

        while (!heap.isEmpty) {
            result.push(heap.pop()!);
        }

        assert.deepEqual(
            result,
            [1, 3, 4, 7, 8, 10],
        );
    },
);


test(
    "heap should support duplicate values",
    () => {

        const heap = new MinHeap<number>(
            (a, b) => a - b,
        );

        heap.push(4);

        heap.push(2);

        heap.push(2);

        heap.push(4);

        assert.equal(heap.pop(), 2);

        assert.equal(heap.pop(), 2);

        assert.equal(heap.pop(), 4);

        assert.equal(heap.pop(), 4);
    },
);


test(
    "peek should not remove the minimum element",
    () => {

        const heap = new MinHeap<number>(
            (a, b) => a - b,
        );

        heap.push(10);

        heap.push(5);

        assert.equal(heap.peek(), 5);

        assert.equal(heap.peek(), 5);

        assert.equal(heap.size, 2);
    },
);


test(
    "heap should support custom object ordering",
    () => {

        const heap = new MinHeap<{
            timestamp: number;
            id: string;
        }>(
            (a, b) => a.timestamp - b.timestamp,
        );

        heap.push({
            timestamp: 500,
            id: "A",
        });

        heap.push({
            timestamp: 100,
            id: "B",
        });

        assert.equal(heap.pop()?.id, "B");

        assert.equal(heap.pop()?.id, "A");
    },
);


test(
    "clear should remove all elements",
    () => {

        const heap = new MinHeap<number>(
            (a, b) => a - b,
        );

        heap.push(5);

        heap.push(10);

        heap.clear();

        assert.equal(heap.size, 0);

        assert.equal(heap.pop(), undefined);
    },
);


test(
    "heap should match sorted output for 10000 random values",
    () => {

        const random = new SeededRandom(42);

        const heap = new MinHeap<number>(
            (a, b) => a - b,
        );

        const values = Array.from(
            { length: 10000 },

            () => random.integer(-100000, 100000),
        );

        for (const value of values) {
            heap.push(value);
        }

        const expected = [...values].sort(
            (a, b) => a - b,
        );

        const actual: number[] = [];

        while (!heap.isEmpty) {
            actual.push(heap.pop()!);
        }

        assert.deepEqual(actual, expected);
    },
);