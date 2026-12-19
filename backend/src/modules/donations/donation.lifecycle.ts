import type {
  Donation,
  DonationStatus,
} from "./donation.types.js";

import { AppError } from "../../errors/AppError.js";

import {
  parseTimestamp,
} from "../../utils/time.js";

export const DONATION_TRANSITIONS: Readonly<
  Record<DonationStatus, readonly DonationStatus[]>
> = {
  PENDING_APPROVAL: [
    "AVAILABLE",
    "REJECTED",
    "EXPIRED",
  ],

  AVAILABLE: [
    "ASSIGNED",
    "EXPIRED",
  ],

  ASSIGNED: [
    "ACCEPTED",
    "AVAILABLE",
    "EXPIRED",
    "EXCEPTION",
  ],

  ACCEPTED: [
    "PICKED_UP",
    "AVAILABLE",
    "EXPIRED",
    "EXCEPTION",
  ],

  PICKED_UP: [
    "IN_TRANSIT",
    "EXCEPTION",
  ],

  IN_TRANSIT: [
    "DELIVERED",
    "EXCEPTION",
  ],

  DELIVERED: [],

  REJECTED: [],

  EXPIRED: [],

  EXCEPTION: [
    "IN_TRANSIT",
  ],
};

export function canTransitionDonation(
  currentStatus: DonationStatus,

  nextStatus: DonationStatus,
): boolean {
  return DONATION_TRANSITIONS[
    currentStatus
  ].includes(nextStatus);
}

export function isDonationExpired(
  donation: Pick<Donation, "deliveryDeadline">,

  currentTime: string,
): boolean {
  const deadlineMs = parseTimestamp(
    donation.deliveryDeadline,
  );

  const currentMs = parseTimestamp(currentTime);

  return currentMs >= deadlineMs;
}

export function isDonationAvailableForMatching(
  donation: Pick<
    Donation,
    "status" | "deliveryDeadline"
  >,

  currentTime: string,
): boolean {
  return (
    donation.status === "AVAILABLE" &&
    !isDonationExpired(donation, currentTime)
  );
}

export function validateDonationTransition(
  currentStatus: DonationStatus,

  nextStatus: DonationStatus,
): void {
  if (
    !canTransitionDonation(
      currentStatus,
      nextStatus,
    )
  ) {
    throw new AppError(
      `Invalid donation transition from ${currentStatus} to ${nextStatus}`,
      409,
    );
  }
}