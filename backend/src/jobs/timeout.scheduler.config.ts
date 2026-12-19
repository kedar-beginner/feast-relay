import { z } from "zod";


export interface TimeoutSchedulerConfig {
    readonly enabled: boolean;

    readonly intervalMs: number;
}


const timeoutSchedulerConfigSchema = z.object({

    TIMEOUT_SCHEDULER_ENABLED:
        z.enum(["true", "false"])
            .default("false"),

    TIMEOUT_SCHEDULER_INTERVAL_MS:
        z.string()
            .regex(/^\d+$/)
            .default("30000")
            .transform(Number)
            .pipe(
                z.number()
                    .int()
                    .min(1000)
                    .max(3600000),
            ),
});


export function loadTimeoutSchedulerConfig(
    env: NodeJS.ProcessEnv = process.env,
): TimeoutSchedulerConfig {

    const result =
        timeoutSchedulerConfigSchema.safeParse(env);

    if (!result.success) {

        throw new Error(
            "Invalid timeout scheduler configuration: " +
            result.error.issues
                .map(
                    (issue) =>
                        `${issue.path.join(".")}: ${issue.message}`,
                )
                .join(", "),
        );
    }

    return {
        enabled:
            result.data.TIMEOUT_SCHEDULER_ENABLED === "true",

        intervalMs:
            result.data.TIMEOUT_SCHEDULER_INTERVAL_MS,
    };
}