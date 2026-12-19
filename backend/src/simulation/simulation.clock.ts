const MAX_DATE_MS = 8_640_000_000_000_000;


export function validateSimulationTimestamp(
    timestamp: number,
): void {

    if (
        !Number.isSafeInteger(timestamp) ||
        Math.abs(timestamp) > MAX_DATE_MS
    ) {
        throw new RangeError(
            "Invalid simulation timestamp",
        );
    }
}


export class SimulationClock {

    private currentTimeMs: number;

    private readonly startTimeMs: number;


    constructor(
        startTime: string | number,
    ) {

        const timestamp =
            typeof startTime === "string"
                ? Date.parse(startTime)
                : startTime;

        validateSimulationTimestamp(timestamp);

        this.currentTimeMs = timestamp;

        this.startTimeMs = timestamp;
    }


    now(): number {
        return this.currentTimeMs;
    }


    nowISO(): string {

        return new Date(
            this.currentTimeMs,
        ).toISOString();
    }


    elapsedMs(): number {

        return this.currentTimeMs -
            this.startTimeMs;
    }


    advanceTo(
        timestamp: number,
    ): void {

        validateSimulationTimestamp(timestamp);

        if (timestamp < this.currentTimeMs) {
            throw new RangeError(
                "Simulation clock cannot move backwards",
            );
        }

        this.currentTimeMs = timestamp;
    }


    advanceBy(
        durationMs: number,
    ): void {

        if (
            !Number.isSafeInteger(durationMs) ||
            durationMs < 0
        ) {
            throw new RangeError(
                "Invalid simulation duration",
            );
        }

        this.advanceTo(
            this.currentTimeMs + durationMs,
        );
    }
}