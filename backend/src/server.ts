import "dotenv/config";
import { guarded, startStorage } from "./database/durable.js";

import app from "./app.js";

import {
    assignmentService,
} from "./modules/assignments/assignment.routes.js";

import {
    TimeoutScheduler,
} from "./jobs/timeout.scheduler.js";

import {
    loadTimeoutSchedulerConfig,
} from "./jobs/timeout.scheduler.config.js";


const PORT = Number(process.env.PORT ?? 3000);


const schedulerConfig =
    loadTimeoutSchedulerConfig();


const timeoutScheduler = new TimeoutScheduler(
    guarded(assignmentService),

    schedulerConfig,
);


await startStorage();

const server = app.listen(PORT, () => {

    console.log(
        `FeastRelay API running on port ${PORT}`,
    );

    console.log(
        `Environment: ${process.env.NODE_ENV}`,
    );

    console.log(
        `Health: http://localhost:${PORT}/api/health`,
    );

    if (schedulerConfig.enabled) {

        timeoutScheduler.start();

    } else {

        console.info(
            "Timeout scheduler disabled",
        );
    }
});


let shuttingDown = false;


async function shutdown(
    signal: string,
): Promise<void> {

    if (shuttingDown) {
        return;
    }

    shuttingDown = true;

    console.info(
        `Received ${signal}. Shutting down FeastRelay...`,
    );

    const serverClosed = new Promise<void>(
        (resolve, reject) => {

            server.close((error) => {

                if (error) {
                    reject(error);

                    return;
                }

                resolve();
            });
        },
    );

    try {

        await Promise.all([
            timeoutScheduler.stop(),

            serverClosed,
        ]);

        console.info(
            "FeastRelay shutdown completed",
        );

        process.exitCode = 0;

    } catch (error) {

        console.error(
            "FeastRelay shutdown failed",
            error,
        );

        process.exitCode = 1;
    }
}


process.once("SIGINT", () => {
    void shutdown("SIGINT");
});


process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
});