import {
    MinHeap,
} from "./min-heap.js";

import {
    SimulationClock,
    validateSimulationTimestamp,
} from "./simulation.clock.js";


export const EVENT_PRIORITIES = {

    DELIVERY_COMPLETED: 0,

    ACCEPTANCE_TIMEOUT: 1,

    VOLUNTEER_DISRUPTION: 2,

    VOLUNTEER_ACCEPTED: 3,

    FOOD_PICKED_UP: 4,

    TRANSIT_STARTED: 5,

    DONATION_ARRIVED: 6,

    DISPATCH: 7,

} as const;


export type SimulationEventType =
    keyof typeof EVENT_PRIORITIES;


export type SimulationEventHandler =
    () => void | Promise<void>;


interface ScheduledEvent {

    readonly timestamp: number;

    readonly priority: number;

    readonly sequence: number;

    readonly type: SimulationEventType;

    readonly handler: SimulationEventHandler;
}


export interface SimulationRunSummary {

    readonly processedEvents: number;

    readonly pendingEvents: number;

    readonly currentTime: string;

    readonly elapsedSimulationMs: number;
}


function compareEvents(
    first: ScheduledEvent,

    second: ScheduledEvent,
): number {

    return (
        first.timestamp - second.timestamp ||

        first.priority - second.priority ||

        first.sequence - second.sequence
    );
}


export class SimulationScheduler {

    private readonly events =
        new MinHeap<ScheduledEvent>(
            compareEvents,
        );

    private nextSequence = 0;

    private running = false;


    constructor(
        private readonly clock: SimulationClock,

        private readonly maximumEventsPerRun:
            number = 1_000_000,
    ) {

        if (
            !Number.isSafeInteger(
                maximumEventsPerRun,
            ) ||
            maximumEventsPerRun <= 0
        ) {
            throw new RangeError(
                "Invalid maximum event limit",
            );
        }
    }


    get pendingEvents(): number {
        return this.events.size;
    }


    get isRunning(): boolean {
        return this.running;
    }


    scheduleAt(
        timestamp: number,

        type: SimulationEventType,

        handler: SimulationEventHandler,
    ): void {

        validateSimulationTimestamp(timestamp);

        if (timestamp < this.clock.now()) {
            throw new RangeError(
                "Cannot schedule an event in the past",
            );
        }

        if (
            !Number.isSafeInteger(
                this.nextSequence,
            )
        ) {
            throw new Error(
                "Simulation event sequence exhausted",
            );
        }

        this.events.push({

            timestamp,

            priority: EVENT_PRIORITIES[type],

            sequence: this.nextSequence++,

            type,

            handler,
        });
    }


    scheduleAfter(
        delayMs: number,

        type: SimulationEventType,

        handler: SimulationEventHandler,
    ): void {

        if (
            !Number.isSafeInteger(delayMs) ||
            delayMs < 0
        ) {
            throw new RangeError(
                "Invalid event delay",
            );
        }

        this.scheduleAt(
            this.clock.now() + delayMs,

            type,

            handler,
        );
    }


    async run(): Promise<SimulationRunSummary> {

        return this.processEvents();
    }


    async runUntil(
        endTimeMs: number,
    ): Promise<SimulationRunSummary> {

        validateSimulationTimestamp(endTimeMs);

        if (endTimeMs < this.clock.now()) {

            throw new RangeError(
                "Simulation end time is in the past",
            );
        }

        return this.processEvents(endTimeMs);
    }


    private async processEvents(
        endTimeMs?: number,
    ): Promise<SimulationRunSummary> {

        if (this.running) {
            throw new Error(
                "Simulation is already running",
            );
        }

        this.running = true;

        let processedEvents = 0;

        try {

            while (!this.events.isEmpty) {

                const next = this.events.peek();

                if (!next) {
                    break;
                }

                if (
                    endTimeMs !== undefined &&
                    next.timestamp > endTimeMs
                ) {
                    break;
                }

                if (
                    processedEvents >=
                    this.maximumEventsPerRun
                ) {
                    throw new Error(
                        "Maximum simulation event limit exceeded",
                    );
                }

                const event = this.events.pop()!;

                this.clock.advanceTo(
                    event.timestamp,
                );

                await event.handler();

                processedEvents++;
            }

            if (endTimeMs !== undefined) {

                this.clock.advanceTo(
                    endTimeMs,
                );
            }

            return {

                processedEvents,

                pendingEvents:
                    this.events.size,

                currentTime:
                    this.clock.nowISO(),

                elapsedSimulationMs:
                    this.clock.elapsedMs(),
            };

        } finally {

            this.running = false;
        }
    }
}