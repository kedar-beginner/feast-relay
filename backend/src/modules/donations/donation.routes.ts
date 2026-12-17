import { Router } from "express";

import { DonationController } from "./donation.controller.js";

import { DonationService } from "./donation.service.js";

import {
    InMemoryDonationRepository
} from "./donation.repository.js";

const router = Router();

const repository = new InMemoryDonationRepository();

const service = new DonationService(repository);

const controller = new DonationController(service);

router.post("/", controller.createDonation);

router.get("/", controller.getAllDonations);

router.get("/:id", controller.getDonationById);

export default router;