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

const router = Router();

export const assignmentRepository =
  new InMemoryAssignmentRepository(database);

export const assignmentService =
  new AssignmentService(
    assignmentRepository,
  );

const assignmentController =
  new AssignmentController(
    assignmentService,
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

export default router;