import test from "node:test";
import assert from "node:assert/strict";

import {
  canTransitionDonation,
  isDonationExpired,
  isDonationAvailableForMatching,
  validateDonationTransition,
} from "../src/modules/donations/donation.lifecycle.js";

const currentTime =
  "2026-12-18T12:00:00.000Z";

const futureDeadline =
  "2026-12-18T13:00:00.000Z";

const pastDeadline =
  "2026-12-18T11:00:00.000Z";

test("allows pending donation approval", () => {
  assert.equal(
    canTransitionDonation(
      "PENDING_APPROVAL",
      "AVAILABLE",
    ),
    true,
  );
});

test("allows pending donation rejection", () => {
  assert.equal(
    canTransitionDonation(
      "PENDING_APPROVAL",
      "REJECTED",
    ),
    true,
  );
});

test("allows expiration of pending donation", () => {
  assert.equal(
    canTransitionDonation(
      "PENDING_APPROVAL",
      "EXPIRED",
    ),
    true,
  );
});

test("prevents direct delivery of pending donation", () => {
  assert.equal(
    canTransitionDonation(
      "PENDING_APPROVAL",
      "DELIVERED",
    ),
    false,
  );
});

test("allows assignment of available donation", () => {
  assert.equal(
    canTransitionDonation(
      "AVAILABLE",
      "ASSIGNED",
    ),
    true,
  );
});

test("allows pre-pickup cancellation", () => {
  assert.equal(
    canTransitionDonation(
      "ACCEPTED",
      "AVAILABLE",
    ),
    true,
  );
});

test("prevents reassignment after pickup through availability", () => {
  assert.equal(
    canTransitionDonation(
      "PICKED_UP",
      "AVAILABLE",
    ),
    false,
  );
});

test("prevents reassignment of delivered donation", () => {
  assert.equal(
    canTransitionDonation(
      "DELIVERED",
      "ASSIGNED",
    ),
    false,
  );
});

test("prevents approval of rejected donation", () => {
  assert.equal(
    canTransitionDonation(
      "REJECTED",
      "AVAILABLE",
    ),
    false,
  );
});

test("prevents assignment of expired donation", () => {
  assert.equal(
    canTransitionDonation(
      "EXPIRED",
      "ASSIGNED",
    ),
    false,
  );
});

test("detects expired donation", () => {
  assert.equal(
    isDonationExpired(
      { deliveryDeadline: pastDeadline },
      currentTime,
    ),
    true,
  );
});

test("detects donation at exact deadline as expired", () => {
  assert.equal(
    isDonationExpired(
      { deliveryDeadline: currentTime },
      currentTime,
    ),
    true,
  );
});

test("recognizes unexpired donation", () => {
  assert.equal(
    isDonationExpired(
      { deliveryDeadline: futureDeadline },
      currentTime,
    ),
    false,
  );
});

test("allows available unexpired donation for matching", () => {
  assert.equal(
    isDonationAvailableForMatching(
      {
        status: "AVAILABLE",
        deliveryDeadline: futureDeadline,
      },
      currentTime,
    ),
    true,
  );
});

test("excludes pending donations from matching", () => {
  assert.equal(
    isDonationAvailableForMatching(
      {
        status: "PENDING_APPROVAL",
        deliveryDeadline: futureDeadline,
      },
      currentTime,
    ),
    false,
  );
});

test("excludes expired available donations from matching", () => {
  assert.equal(
    isDonationAvailableForMatching(
      {
        status: "AVAILABLE",
        deliveryDeadline: pastDeadline,
      },
      currentTime,
    ),
    false,
  );
});

test("throws for invalid state transition", () => {
  assert.throws(
    () =>
      validateDonationTransition(
        "DELIVERED",
        "AVAILABLE",
      ),
    /Invalid donation transition/,
  );
});