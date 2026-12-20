import { guarded } from "../../database/durable.js";
import { Router } from "express";

import {
  donationService,
} from "../donations/donation.routes.js";

import {
  volunteerService,
} from "../volunteers/volunteer.routes.js";

import {
  ngoService,
} from "../ngos/ngo.routes.js";

import {
  MatchingService,
} from "./matching.service.js";

import {
  MatchingController,
} from "./matching.controller.js";

const router = Router();

export const matchingService =
  new MatchingService(
    donationService,
    volunteerService,
    ngoService,
  );

const matchingController =
  new MatchingController(guarded(matchingService));

router.get(
  "/:id/recommendations",

  matchingController.getRecommendations,
);

export default router;