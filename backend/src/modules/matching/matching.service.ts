import { AppError } from "../../errors/AppError.js";

import type {
  DonationService,
} from "../donations/donation.service.js";

import type {
  VolunteerService,
} from "../volunteers/volunteer.service.js";

import type {
  NgoService,
} from "../ngos/ngo.service.js";

import {
  findBestRescuePlans,
} from "./matching.engine.js";

import {
  buildMatchingResponse,
} from "./matching.response.js";

import type {
  MatchingResponse,
} from "./matching.response.js";

export class MatchingService {
  constructor(
    private readonly donationService: Pick<
      DonationService,
      "getDonationById"
    >,

    private readonly volunteerService: Pick<
      VolunteerService,
      "getAllVolunteers"
    >,

    private readonly ngoService: Pick<
      NgoService,
      "getAllNgos"
    >,
  ) {}

  async getRecommendations(
    donationId: string,

    limit: number,
  ): Promise<MatchingResponse> {
    const donation =
      await this.donationService
        .getDonationById(donationId);

    if (!donation) {
      throw new AppError(
        "Donation not found",
        404,
      );
    }

    const [volunteers, ngos] =
      await Promise.all([
        this.volunteerService
          .getAllVolunteers(),

        this.ngoService
          .getAllNgos(),
      ]);

    const evaluatedAt =
      new Date().toISOString();

    const result = findBestRescuePlans({
      donation,

      volunteers,

      ngos,

      currentTime: evaluatedAt,

      topK: limit,
    });

    return buildMatchingResponse(
      result,
      evaluatedAt,
    );
  }
}