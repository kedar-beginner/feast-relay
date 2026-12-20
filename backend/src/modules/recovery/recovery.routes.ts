import { guarded } from "../../database/durable.js";
import { Router } from "express";

import {
    database,
} from "../../database/database.instance.js";

import {
    InMemoryAssignmentRepository,
} from "../assignments/assignment.repository.js";

import {
    RecoveryService,
} from "./recovery.service.js";

import {
    RecoveryController,
} from "./recovery.controller.js";

import {
    recoveryEventRecorder,
} from "../analytics/recovery-event.instance.js";


const router = Router();


const assignmentRepository =
    new InMemoryAssignmentRepository(
        database,
    );


export const recoveryService =
    new RecoveryService(
        assignmentRepository,

        () => new Date().toISOString(),

        recoveryEventRecorder,
    );


const recoveryController =
    new RecoveryController(
        guarded(recoveryService),
    );


router.post(
    "/:id/recover",

    recoveryController.recoverAssignment,
);


export default router;