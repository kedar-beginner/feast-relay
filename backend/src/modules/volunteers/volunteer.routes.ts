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

const router = Router();

export const volunteerRepository =
    new InMemoryVolunteerRepository();

export const volunteerService =
    new VolunteerService(volunteerRepository);

const controller = new VolunteerController(volunteerService);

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