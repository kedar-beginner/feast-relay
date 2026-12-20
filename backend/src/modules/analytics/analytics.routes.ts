import { guarded } from "../../database/durable.js";
import { Router } from "express";

import {
    database,
} from "../../database/database.instance.js";

import {
    InMemoryAssignmentRepository,
} from "../assignments/assignment.repository.js";

import {
    recoveryEventRepository,
} from "./recovery-event.instance.js";

import {
    AnalyticsService,
} from "./analytics.service.js";

import {
    AnalyticsController,
} from "./analytics.controller.js";


const router = Router();


const assignmentRepository =
    new InMemoryAssignmentRepository(
        database,
    );


export const analyticsService =
    new AnalyticsService(
        assignmentRepository,

        recoveryEventRepository,
    );


const analyticsController =
    new AnalyticsController(
        guarded(analyticsService),
    );


router.get(
    "/recovery",

    analyticsController.getRecoveryAnalytics,
);


export default router;