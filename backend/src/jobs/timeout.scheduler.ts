import type {
    ProcessedTimeoutResult,
} from "../modules/assignments/assignment.service.js";

import type {
    TimeoutSchedulerConfig,
} from "./timeout.scheduler.config.js";


export interface TimeoutJob {

    processAcceptanceTimeouts():
        Promise<ProcessedTimeoutResult>;
}


export class TimeoutScheduler {

    private timer:
        ReturnType<typeof setInterval> | undefined;

    private activeExecution:
        Promise<void> | undefined;


    constructor(
        private readonly job: TimeoutJob,

        private readonly config: TimeoutSchedulerConfig,
    ) { }


    get isStarted(): boolean {
        return this.timer !== undefined;
    }


    get isRunning(): boolean {
        return this.activeExecution !== undefined;
    }


    start(): void {

        if (!this.config.enabled) {
            return;
        }

        if (this.timer !== undefined) {
            return;
        }

        this.timer = setInterval(
            () => {
                void this.runOnce();
            },

            this.config.intervalMs,
        );

        console.info(
            "Timeout scheduler started",
            {
                intervalMs: this.config.intervalMs,
            },
        );
    }


    async runOnce(): Promise<void> {

        if (this.activeExecution !== undefined) {
            return;
        }

        const execution = Promise.resolve()
            .then(() => this.execute());

        this.activeExecution = execution;

        try {

            await execution;

        } finally {

            this.activeExecution = undefined;
        }
    }


    private async execute(): Promise<void> {

        const startedAt = performance.now();

        try {

            const result =
                await this.job.processAcceptanceTimeouts();

            if (result.processedCount === 0) {
                return;
            }

            const durationMs = Math.round(
                performance.now() - startedAt,
            );

            console.info(
                "Acceptance timeout processing completed",
                {
                    evaluatedAt: result.evaluatedAt,

                    processedCount:
                        result.processedCount,

                    recoveredCount:
                        result.recovery?.recoveredCount ?? 0,

                    manualInterventionCount:
                        result.recovery
                            ?.manualInterventionCount ?? 0,

                    failedCount:
                        result.recovery?.failedCount ?? 0,

                    durationMs,
                },
            );

        } catch (error) {

            console.error(
                "Acceptance timeout processing failed",
                {
                    error:
                        error instanceof Error
                            ? error.message
                            : "Unknown scheduler error",

                    durationMs: Math.round(
                        performance.now() - startedAt,
                    ),
                },
            );
        }
    }


    async stop(): Promise<void> {

        if (this.timer !== undefined) {

            clearInterval(this.timer);

            this.timer = undefined;

            console.info(
                "Timeout scheduler stopped",
            );
        }

        if (this.activeExecution !== undefined) {

            await this.activeExecution;
        }
    }
}