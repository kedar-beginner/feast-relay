export type Comparator<T> = (
    first: T,

    second: T,
) => number;


export class MinHeap<T> {

    private readonly items: T[] = [];


    constructor(
        private readonly compare: Comparator<T>,
    ) { }


    get size(): number {
        return this.items.length;
    }


    get isEmpty(): boolean {
        return this.items.length === 0;
    }


    peek(): T | undefined {
        return this.items[0];
    }


    push(value: T): void {

        this.items.push(value);

        this.bubbleUp(
            this.items.length - 1,
        );
    }


    pop(): T | undefined {

        if (this.items.length === 0) {
            return undefined;
        }

        const minimum = this.items[0]!;

        const last = this.items.pop()!;

        if (this.items.length > 0) {

            this.items[0] = last;

            this.bubbleDown(0);
        }

        return minimum;
    }


    clear(): void {
        this.items.length = 0;
    }


    private bubbleUp(
        index: number,
    ): void {

        while (index > 0) {

            const parent =
                Math.floor((index - 1) / 2);

            if (
                this.compare(
                    this.items[index]!,

                    this.items[parent]!,
                ) >= 0
            ) {
                break;
            }

            this.swap(index, parent);

            index = parent;
        }
    }


    private bubbleDown(
        index: number,
    ): void {

        const size = this.items.length;

        while (true) {

            const left = 2 * index + 1;

            const right = 2 * index + 2;

            let smallest = index;


            if (
                left < size &&
                this.compare(
                    this.items[left]!,

                    this.items[smallest]!,
                ) < 0
            ) {
                smallest = left;
            }


            if (
                right < size &&
                this.compare(
                    this.items[right]!,

                    this.items[smallest]!,
                ) < 0
            ) {
                smallest = right;
            }


            if (smallest === index) {
                break;
            }

            this.swap(index, smallest);

            index = smallest;
        }
    }


    private swap(
        first: number,

        second: number,
    ): void {

        const temporary = this.items[first]!;

        this.items[first] = this.items[second]!;

        this.items[second] = temporary;
    }
}