import { guarded } from "../../database/durable.js";
import { Router } from "express";

import {
    database,
} from "../../database/database.instance.js";

import {
    InMemoryAssignmentRepository,
} from "./assignment.repository.js";

import {
    AssignmentService,
} from "./assignment.service.js";

import {
    AssignmentController,
} from "./assignment.controller.js";

import {
    RecoveryTrigger,
} from "../recovery/recovery.trigger.js";

import {
    RecoveryService,
} from "../recovery/recovery.service.js";

import {
    TimeoutRecoveryProcessor,
} from "../recovery/recovery.timeout.js";

import {
    recoveryEventRecorder,
} from "../analytics/recovery-event.instance.js";

const router = Router();

export const assignmentRepository =
    new InMemoryAssignmentRepository(database);

const automaticRecoveryEnabled =
    process.env.AUTO_RECOVERY_ON_REJECTION === "true";

const rejectionRecoveryEnabled =
    process.env.AUTO_RECOVERY_ON_REJECTION === "true";


const cancellationRecoveryEnabled =
    process.env.AUTO_RECOVERY_ON_CANCELLATION === "true";


const timeoutRecoveryEnabled =
    process.env.AUTO_RECOVERY_ON_TIMEOUT === "true";


const automaticRecoveryService =
    new RecoveryService(
        assignmentRepository,

        () => new Date().toISOString(),

        recoveryEventRecorder,
    );


const automaticRecoveryTrigger =
    new RecoveryTrigger(
        automaticRecoveryService,
    );


const timeoutRecoveryProcessor =
    new TimeoutRecoveryProcessor(
        automaticRecoveryTrigger,
    );


export const assignmentService =
    new AssignmentService(
        assignmentRepository,

        () => new Date().toISOString(),

        rejectionRecoveryEnabled
            ? automaticRecoveryTrigger
            : undefined,

        cancellationRecoveryEnabled
            ? automaticRecoveryTrigger
            : undefined,

        timeoutRecoveryEnabled
            ? timeoutRecoveryProcessor
            : undefined,
    );

const rejectionRecoveryTrigger =
    automaticRecoveryEnabled
        ? new RecoveryTrigger(
            new RecoveryService(
                assignmentRepository,
            ),
        )
        : undefined;

const assignmentController =
    new AssignmentController(
        guarded(assignmentService),
    );

router.post(
    "/",
    assignmentController.createAssignment,
);

router.get(
    "/",
    assignmentController.getAllAssignments,
);

router.get(
    "/:id",
    assignmentController.getAssignmentById,
);

router.patch(
    "/:id/accept",

    assignmentController.acceptAssignment,
);

router.patch(
    "/:id/reject",

    assignmentController.rejectAssignment,
);

router.patch(
    "/:id/cancel",

    assignmentController.cancelAssignment,
);

router.post(
    "/process-timeouts",

    assignmentController.processTimeouts,
);

router.patch(
    "/:id/pickup",

    assignmentController.createFulfillmentHandler(
        "PICKUP",
    ),
);

router.patch(
    "/:id/start-transit",

    assignmentController.createFulfillmentHandler(
        "START_TRANSIT",
    ),
);

router.patch(
    "/:id/deliver",

    assignmentController.createFulfillmentHandler(
        "DELIVER",
    ),
);

router.patch(
    "/:id/report-exception",

    assignmentController.createFulfillmentHandler(
        "REPORT_EXCEPTION",
    ),
);

router.patch(
    "/:id/resume-transit",

    assignmentController.createFulfillmentHandler(
        "RESUME_TRANSIT",
    ),
);

export default router;