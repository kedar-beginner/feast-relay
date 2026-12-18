import test from "node:test";
import assert from "node:assert/strict";

import {
  BoundedHeap,
} from "../src/utils/bounded-heap.js";

const compareNumbers = (
  a: number,
  b: number,
): number => a - b;

test("creates an empty heap", () => {
  const heap = new BoundedHeap<number>(
    3,
    compareNumbers,
  );

  assert.equal(heap.size, 0);
  assert.equal(heap.peek(), undefined);
  assert.equal(heap.isFull, false);
});

test("rejects zero capacity", () => {
  assert.throws(
    () => new BoundedHeap(0, compareNumbers),
    RangeError,
  );
});

test("rejects negative capacity", () => {
  assert.throws(
    () => new BoundedHeap(-5, compareNumbers),
    RangeError,
  );
});

test("rejects fractional capacity", () => {
  assert.throws(
    () => new BoundedHeap(2.5, compareNumbers),
    RangeError,
  );
});

test("maintains minimum element at root", () => {
  const heap = new BoundedHeap(
    3,
    compareNumbers,
  );

  heap.offer(80);
  heap.offer(50);
  heap.offer(90);

  assert.equal(heap.peek(), 50);
});

test("retains top three numbers", () => {
  const heap = new BoundedHeap(
    3,
    compareNumbers,
  );

  const values = [
    65, 82, 71, 90, 55, 88, 95,
  ];

  for (const value of values) {
    heap.offer(value);
  }

  assert.deepEqual(
    heap.toSortedArray(),
    [95, 90, 88],
  );
});

test("does not exceed capacity", () => {
  const heap = new BoundedHeap(
    5,
    compareNumbers,
  );

  for (let i = 0; i < 10000; i++) {
    heap.offer(i);

    assert.ok(heap.size <= 5);
  }

  assert.equal(heap.size, 5);
});

test("discards weaker candidates", () => {
  const heap = new BoundedHeap(
    2,
    compareNumbers,
  );

  heap.offer(90);
  heap.offer(80);

  assert.equal(heap.offer(50), false);

  assert.deepEqual(
    heap.toSortedArray(),
    [90, 80],
  );
});

test("accepts stronger candidates", () => {
  const heap = new BoundedHeap(
    2,
    compareNumbers,
  );

  heap.offer(60);
  heap.offer(70);

  assert.equal(heap.offer(90), true);

  assert.deepEqual(
    heap.toSortedArray(),
    [90, 70],
  );
});

test("supports duplicate values", () => {
  const heap = new BoundedHeap(
    3,
    compareNumbers,
  );

  for (const value of [5, 5, 5, 4, 6]) {
    heap.offer(value);
  }

  assert.deepEqual(
    heap.toSortedArray(),
    [6, 5, 5],
  );
});

test("supports negative numbers", () => {
  const heap = new BoundedHeap(
    2,
    compareNumbers,
  );

  for (const value of [-20, -5, -10, -1]) {
    heap.offer(value);
  }

  assert.deepEqual(
    heap.toSortedArray(),
    [-1, -5],
  );
});

test("supports capacity one", () => {
  const heap = new BoundedHeap(
    1,
    compareNumbers,
  );

  for (const value of [5, 10, 1, 30, 20]) {
    heap.offer(value);
  }

  assert.deepEqual(
    heap.toSortedArray(),
    [30],
  );
});

test("sorting does not mutate heap", () => {
  const heap = new BoundedHeap(
    3,
    compareNumbers,
  );

  heap.offer(10);
  heap.offer(30);
  heap.offer(20);

  heap.toSortedArray();

  assert.equal(heap.peek(), 10);

  assert.equal(heap.size, 3);
});

test("supports custom object comparator", () => {
  const heap = new BoundedHeap<{
    id: string;
    score: number;
  }>(
    2,
    (a, b) => a.score - b.score,
  );

  heap.offer({ id: "A", score: 75 });
  heap.offer({ id: "B", score: 95 });
  heap.offer({ id: "C", score: 85 });

  assert.deepEqual(
    heap.toSortedArray().map(
      (item) => item.id,
    ),
    ["B", "C"],
  );
});

test("matches sorting across deterministic input sequences", () => {
  let seed = 42;

  function nextNumber(): number {
    seed = (
      Math.imul(1664525, seed) +
      1013904223
    ) >>> 0;

    return (seed % 10000) - 5000;
  }

  for (let k = 1; k <= 30; k++) {
    const heap = new BoundedHeap(
      k,
      compareNumbers,
    );

    const values = Array.from(
      { length: 1000 },
      () => nextNumber(),
    );

    for (const value of values) {
      heap.offer(value);
    }

    const expected = [...values]
      .sort((a, b) => b - a)
      .slice(0, k);

    assert.deepEqual(
      heap.toSortedArray(),
      expected,
    );
  }
});