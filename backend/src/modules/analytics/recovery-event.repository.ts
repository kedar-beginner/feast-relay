import type {
    RecoveryEvent,
} from "./recovery-event.types.js";


export interface RecoveryEventRepository {

    append(event: RecoveryEvent): void;

    findAll(): RecoveryEvent[];

    findByAssignmentId(
        assignmentId: string,
    ): RecoveryEvent[];

    count(): number;

    droppedCount(): number;
}


export class InMemoryRecoveryEventRepository
    implements RecoveryEventRepository {

    private readonly events =
        new Map<string, RecoveryEvent>();

    private droppedEvents = 0;


    constructor(
        private readonly maxEvents: number = 10000,
    ) {

        if (
            !Number.isSafeInteger(maxEvents) ||
            maxEvents <= 0
        ) {
            throw new Error(
                "Maximum event count must be a positive integer",
            );
        }
    }


    append(event: RecoveryEvent): void {

        if (this.events.has(event.id)) {
            throw new Error(
                "Recovery event already exists",
            );
        }

        const storedEvent = structuredClone(event);

        if (this.events.size >= this.maxEvents) {

            const oldestEventId =
                this.events.keys().next().value;

            if (oldestEventId !== undefined) {

                this.events.delete(oldestEventId);

                this.droppedEvents++;
            }
        }

        this.events.set(
            event.id,
            storedEvent,
        );
    }


    findAll(): RecoveryEvent[] {

        return Array.from(
            this.events.values(),

            (event) => structuredClone(event),
        );
    }


    findByAssignmentId(
        assignmentId: string,
    ): RecoveryEvent[] {

        return Array.from(this.events.values())
            .filter(
                (event) =>
                    event.originalAssignmentId ===
                    assignmentId,
            )
            .map(
                (event) => structuredClone(event),
            );
    }


    count(): number {
        return this.events.size;
    }


    droppedCount(): number {
        return this.droppedEvents;
    }
}