export type Comparator<T> = (
  a: T,
  b: T,
) => number;

export class BoundedHeap<T> {
  private readonly heap: T[] = [];

  constructor(
    private readonly capacity: number,

    private readonly compare: Comparator<T>,
  ) {
    if (
      !Number.isSafeInteger(capacity) ||
      capacity <= 0
    ) {
      throw new RangeError(
        "Heap capacity must be a positive integer",
      );
    }
  }

  get size(): number {
    return this.heap.length;
  }

  get isFull(): boolean {
    return this.size === this.capacity;
  }

  peek(): T | undefined {
    return this.heap[0];
  }

  offer(value: T): boolean {
    if (!this.isFull) {
      this.heap.push(value);

      this.siftUp(this.size - 1);

      return true;
    }

    const root = this.heap[0]!;

    if (this.compare(value, root) <= 0) {
      return false;
    }

    this.heap[0] = value;

    this.siftDown(0);

    return true;
  }

  toSortedArray(): T[] {
    return [...this.heap].sort(
      (a, b) => this.compare(b, a),
    );
  }

  private swap(
    first: number,
    second: number,
  ): void {
    const temporary = this.heap[first]!;

    this.heap[first] = this.heap[second]!;

    this.heap[second] = temporary;
  }

  private siftUp(index: number): void {
    while (index > 0) {
      const parentIndex = Math.floor(
        (index - 1) / 2,
      );

      if (
        this.compare(
          this.heap[index]!,
          this.heap[parentIndex]!,
        ) >= 0
      ) {
        break;
      }

      this.swap(index, parentIndex);

      index = parentIndex;
    }
  }

  private siftDown(index: number): void {
    while (true) {
      const leftIndex = 2 * index + 1;

      const rightIndex = 2 * index + 2;

      let worstIndex = index;

      if (
        leftIndex < this.size &&
        this.compare(
          this.heap[leftIndex]!,
          this.heap[worstIndex]!,
        ) < 0
      ) {
        worstIndex = leftIndex;
      }

      if (
        rightIndex < this.size &&
        this.compare(
          this.heap[rightIndex]!,
          this.heap[worstIndex]!,
        ) < 0
      ) {
        worstIndex = rightIndex;
      }

      if (worstIndex === index) {
        break;
      }

      this.swap(index, worstIndex);

      index = worstIndex;
    }
  }
}