import { guarded } from "../../database/durable.js";
import { Router } from "express";

import {
    VolunteerController
} from "./volunteer.controller.js";

import {
    VolunteerService
} from "./volunteer.service.js";

import {
    InMemoryVolunteerRepository
} from "./volunteer.repository.js";

import {
  database,
} from "../../database/database.instance.js";

const router = Router();

export const volunteerRepository =
  new InMemoryVolunteerRepository(database);

export const volunteerService =
    new VolunteerService(volunteerRepository);

const controller = new VolunteerController(guarded(volunteerService));

router.post("/", controller.createVolunteer);

router.get("/", controller.getAllVolunteers);

router.get("/:id", controller.getVolunteerById);

router.patch(
    "/:id/availability",
    controller.updateAvailability
);

router.patch(
    "/:id/location",
    controller.updateLocation
);

export default router;