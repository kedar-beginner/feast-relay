import type {
    AssignmentRepository,
} from "../assignments/assignment.repository.js";

import type {
    RecoveryEventRepository,
} from "./recovery-event.repository.js";

import {
    calculateRecoveryAnalytics,
} from "./recovery-analytics.engine.js";

import {
    calculateRecoveryOperationAnalytics,
} from "./recovery-event.analytics.js";

import type {
    RecoveryAnalytics,
} from "./recovery-analytics.types.js";

import type {
    RecoveryOperationAnalytics,
} from "./recovery-event.analytics.js";


export interface RecoveryAnalyticsReport {

    readonly generatedAt: string;

    readonly assignments: RecoveryAnalytics;

    readonly operations: RecoveryOperationAnalytics;

    readonly retention: {

        readonly retainedEvents: number;

        readonly droppedEvents: number;

        readonly hasEvictedEvents: boolean;
    };
}


export class AnalyticsService {

    constructor(
        private readonly assignmentRepository:
            Pick<AssignmentRepository, "findAll">,

        private readonly eventRepository:
            Pick<
                RecoveryEventRepository,
                "findAll" | "droppedCount"
            >,

        private readonly clock: () => string =
            () => new Date().toISOString(),
    ) { }


    async getRecoveryAnalytics():
        Promise<RecoveryAnalyticsReport> {

        const assignments =
            await this.assignmentRepository.findAll();

        const events =
            this.eventRepository.findAll();

        const droppedEvents =
            this.eventRepository.droppedCount();

        const assignmentAnalytics =
            calculateRecoveryAnalytics(
                assignments,
            );

        const operationAnalytics =
            calculateRecoveryOperationAnalytics(
                events,
            );

        return {

            generatedAt: this.clock(),

            assignments: assignmentAnalytics,

            operations: operationAnalytics,

            retention: {

                retainedEvents: events.length,

                droppedEvents,

                hasEvictedEvents:
                    droppedEvents > 0,
            },
        };
    }
}