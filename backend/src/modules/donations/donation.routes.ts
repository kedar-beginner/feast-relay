import { guarded } from "../../database/durable.js";
import { Router } from "express";

import {
  DonationController,
} from "./donation.controller.js";

import {
  DonationService,
} from "./donation.service.js";

import {
  InMemoryDonationRepository,
} from "./donation.repository.js";

import {
  database,
} from "../../database/database.instance.js";

const router = Router();

export const donationRepository =
  new InMemoryDonationRepository(database);

export const donationService =
  new DonationService(donationRepository);

const donationController =
  new DonationController(guarded(donationService));

router.post(
  "/",
  donationController.createDonation,
);

router.get(
  "/",
  donationController.getAllDonations,
);

router.get(
  "/:id",
  donationController.getDonationById,
);

router.patch(
  "/:id/approve",
  donationController.approveDonation,
);

router.patch(
  "/:id/reject",
  donationController.rejectDonation,
);

export default router;