export class SeededRandom {

    private state: number;


    constructor(seed: number) {

        if (
            !Number.isInteger(seed) ||
            seed < 0 ||
            seed > 0xffffffff
        ) {
            throw new RangeError(
                "Seed must be an unsigned 32-bit integer",
            );
        }

        this.state = seed >>> 0;
    }


    // Mulberry32 PRNG for reproducible simulations.

    next(): number {

        this.state =
            (this.state + 0x6D2B79F5) >>> 0;

        let value = this.state;

        value = Math.imul(
            value ^ (value >>> 15),

            value | 1,
        );

        value ^= value + Math.imul(
            value ^ (value >>> 7),

            value | 61,
        );

        return (
            (value ^ (value >>> 14)) >>> 0
        ) / 4294967296;
    }


    integer(
        min: number,

        max: number,
    ): number {

        if (
            !Number.isSafeInteger(min) ||
            !Number.isSafeInteger(max) ||
            min > max ||
            max - min + 1 > 4294967296
        ) {
            throw new RangeError(
                "Invalid integer range",
            );
        }

        return Math.floor(
            this.next() * (max - min + 1),
        ) + min;
    }


    decimal(
        min: number,

        max: number,
    ): number {

        if (
            !Number.isFinite(min) ||
            !Number.isFinite(max) ||
            min > max ||
            !Number.isFinite(max - min)
        ) {
            throw new RangeError(
                "Invalid decimal range",
            );
        }

        return min + this.next() * (max - min);
    }


    chance(probability: number): boolean {

        if (
            !Number.isFinite(probability) ||
            probability < 0 ||
            probability > 1
        ) {
            throw new RangeError(
                "Probability must be between 0 and 1",
            );
        }

        return this.next() < probability;
    }


    pick<T>(
        values: readonly T[],
    ): T {

        if (values.length === 0) {
            throw new RangeError(
                "Cannot select from an empty array",
            );
        }

        const index = this.integer(
            0,

            values.length - 1,
        );

        return values[index]!;
    }


    shuffle<T>(
        values: readonly T[],
    ): T[] {

        const result = [...values];

        for (
            let index = result.length - 1;

            index > 0;

            index--
        ) {

            const randomIndex = this.integer(
                0,
                index,
            );

            const current = result[index]!;

            result[index] = result[randomIndex]!;

            result[randomIndex] = current;
        }

        return result;
    }
}