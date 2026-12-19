import {
    randomUUID,
} from "node:crypto";

import type {
    RecoveryEventRepository,
} from "./recovery-event.repository.js";

import type {
    RecoveryEvent,
    RecoveryEventSource,
} from "./recovery-event.types.js";

import type {
    RecoveryTriggerResult,
} from "../recovery/recovery.trigger.js";


export class RecoveryEventRecorder {

    constructor(
        private readonly repository:
            RecoveryEventRepository,

        private readonly clock: () => string =
            () => new Date().toISOString(),
    ) { }


    record(
        source: RecoveryEventSource,

        result: RecoveryTriggerResult,

        executionDurationMs: number,
    ): void {

        if (result.outcome === "ALREADY_RECOVERED") {
            return;
        }

        try {

            const event: RecoveryEvent = {

                id: randomUUID(),

                originalAssignmentId:
                    result.originalAssignmentId,

                replacementAssignmentId:
                    result.replacement?.id ?? null,

                source,

                outcome: result.outcome,

                requiresManualIntervention:
                    result.requiresManualIntervention,

                recordedAt: this.clock(),

                executionDurationMs:
                    Math.max(
                        0,
                        Number(
                            executionDurationMs.toFixed(3),
                        ),
                    ),
            };

            this.repository.append(event);

        } catch (error) {

            console.error(
                "Failed to record recovery event",
                {
                    assignmentId:
                        result.originalAssignmentId,

                    source,

                    error:
                        error instanceof Error
                            ? error.message
                            : "Unknown event recording error",
                },
            );
        }
    }
}