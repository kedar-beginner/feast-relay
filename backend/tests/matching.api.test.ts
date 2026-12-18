import test from "node:test";
import assert from "node:assert/strict";

import request from "supertest";

import app from "../src/app.js";

const donationsEndpoint =
  "/api/v1/donations";

const volunteersEndpoint =
  "/api/v1/volunteers";

const ngosEndpoint =
  "/api/v1/ngos";

let phoneSequence = 0;

async function createDonation(
  approve = true,
): Promise<string> {
  const now = Date.now();

  const response = await request(app)
    .post(donationsEndpoint)
    .send({
      donorName: "Test Wedding Hall",

      foodName: "Vegetable Pulao",

      quantity: 150,

      foodType: "VEG",

      pickupAddress: "Pan Bazaar, Guwahati",

      latitude: 26.185,

      longitude: 91.746,

      pickupAvailableAt:
        new Date(
          now + 10 * 60_000,
        ).toISOString(),

      deliveryDeadline:
        new Date(
          now + 120 * 60_000,
        ).toISOString(),
    })
    .expect(201);

  const id: string = response.body.data.id;

  if (approve) {
    await request(app)
      .patch(`${donationsEndpoint}/${id}/approve`)
      .expect(200);
  }

  return id;
}

async function createVolunteer(
  capacity = 200,
): Promise<string> {
  phoneSequence++;

  const response = await request(app)
    .post(volunteersEndpoint)
    .send({
      name: "Demo Volunteer",

      phone: String(
        9000000000 + phoneSequence,
      ),

      vehicleType: "BIKE",

      capacity,

      latitude: 26.182,

      longitude: 91.75,
    })
    .expect(201);

  const id: string = response.body.data.id;

  await request(app)
    .patch(
      `${volunteersEndpoint}/${id}/availability`,
    )
    .send({
      status: "AVAILABLE",
    })
    .expect(200);

  return id;
}

async function createNgo(
  acceptedFoodTypes: string[] = ["VEG"],
): Promise<string> {
  const response = await request(app)
    .post(ngosEndpoint)
    .send({
      name: "Test Helping Hands",

      address: "Guwahati, Assam",

      latitude: 26.175,

      longitude: 91.72,

      totalCapacity: 500,

      acceptedFoodTypes,
    })
    .expect(201);

  return response.body.data.id;
}

function recommendationsUrl(
  donationId: string,
): string {
  return (
    `${donationsEndpoint}/${donationId}` +
    "/recommendations"
  );
}

test("returns 404 for unknown donation", async () => {
  await request(app)
    .get(recommendationsUrl("unknown-id"))
    .expect(404);
});

test("returns ineligible outcome for pending donation", async () => {
  const id = await createDonation(false);

  const response = await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  assert.equal(
    response.body.data.outcome,
    "DONATION_INELIGIBLE",
  );

  assert.equal(
    response.body.data.recommendations.length,
    0,
  );
});

test("returns matching recommendations", async () => {
  const id = await createDonation();

  await createVolunteer();

  await createNgo();

  const response = await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  assert.equal(response.body.success, true);

  assert.equal(
    response.body.data.outcome,
    "MATCH_FOUND",
  );

  assert.ok(
    response.body.data.recommendations.length > 0,
  );
});

test("respects recommendation limit", async () => {
  const id = await createDonation();

  await createVolunteer();

  await createVolunteer();

  await createNgo();

  const response = await request(app)
    .get(`${recommendationsUrl(id)}?limit=1`)
    .expect(200);

  assert.equal(
    response.body.data.recommendations.length,
    1,
  );
});

test("uses default recommendation limit", async () => {
  const id = await createDonation();

  const response = await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  assert.equal(
    response.body.data.matchingSummary
      .requestedRecommendations,
    5,
  );
});

test("rejects zero recommendation limit", async () => {
  await request(app)
    .get(
      `${recommendationsUrl("test")}?limit=0`,
    )
    .expect(400);
});

test("rejects negative recommendation limit", async () => {
  await request(app)
    .get(
      `${recommendationsUrl("test")}?limit=-5`,
    )
    .expect(400);
});

test("rejects fractional recommendation limit", async () => {
  await request(app)
    .get(
      `${recommendationsUrl("test")}?limit=1.5`,
    )
    .expect(400);
});

test("rejects excessive recommendation limit", async () => {
  await request(app)
    .get(
      `${recommendationsUrl("test")}?limit=101`,
    )
    .expect(400);
});

test("rejects non-numeric recommendation limit", async () => {
  await request(app)
    .get(
      `${recommendationsUrl("test")}?limit=abc`,
    )
    .expect(400);
});

test("rejects unexpected query parameters", async () => {
  await request(app)
    .get(
      `${recommendationsUrl("test")}?other=true`,
    )
    .expect(400);
});

test("returns human-readable explanations", async () => {
  const id = await createDonation();

  await createVolunteer();

  await createNgo();

  const response = await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  const recommendation =
    response.body.data.recommendations[0];

  assert.ok(recommendation);

  assert.ok(
    Array.isArray(recommendation.explanation),
  );

  assert.ok(
    recommendation.explanation.length >= 4,
  );
});

test("includes scoring breakdown", async () => {
  const id = await createDonation();

  await createVolunteer();

  await createNgo();

  const response = await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  const recommendation =
    response.body.data.recommendations[0];

  assert.ok(recommendation);

  const breakdown =
    recommendation.scoreBreakdown;

  assert.equal(
    typeof breakdown.reliability,
    "number",
  );

  assert.equal(
    typeof breakdown.distance,
    "number",
  );

  assert.equal(
    typeof breakdown.duration,
    "number",
  );

  assert.equal(
    typeof breakdown.utilization,
    "number",
  );
});

test("excludes private contact and coordinate fields", async () => {
  const id = await createDonation();

  await createVolunteer();

  await createNgo();

  const response = await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  const serialized = JSON.stringify(
    response.body.data,
  );

  assert.equal(
    serialized.includes('"phone"'),
    false,
  );

  assert.equal(
    serialized.includes('"latitude"'),
    false,
  );

  assert.equal(
    serialized.includes('"longitude"'),
    false,
  );

  assert.equal(
    serialized.includes('"pickupAddress"'),
    false,
  );
});

test("recommendation request preserves donation state", async () => {
  const id = await createDonation();

  const before = await request(app)
    .get(`${donationsEndpoint}/${id}`)
    .expect(200);

  await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  const after = await request(app)
    .get(`${donationsEndpoint}/${id}`)
    .expect(200);

  assert.deepEqual(
    before.body.data,
    after.body.data,
  );
});

test("recommendations preserve volunteer availability", async () => {
  const donationId = await createDonation();

  const volunteerId = await createVolunteer();

  await createNgo();

  await request(app)
    .get(recommendationsUrl(donationId))
    .expect(200);

  const response = await request(app)
    .get(`${volunteersEndpoint}/${volunteerId}`)
    .expect(200);

  assert.equal(
    response.body.data.status,
    "AVAILABLE",
  );
});

test("recommendations do not reserve NGO capacity", async () => {
  const donationId = await createDonation();

  await createVolunteer();

  const ngoId = await createNgo();

  const before = await request(app)
    .get(`${ngosEndpoint}/${ngoId}`)
    .expect(200);

  await request(app)
    .get(recommendationsUrl(donationId))
    .expect(200);

  const after = await request(app)
    .get(`${ngosEndpoint}/${ngoId}`)
    .expect(200);

  assert.equal(
    before.body.data.reservedCapacity,
    after.body.data.reservedCapacity,
  );

  assert.equal(
    before.body.data.remainingCapacity,
    after.body.data.remainingCapacity,
  );
});

test("explains insufficient volunteer capacity", async () => {
  const id = await createDonation();

  await createVolunteer(50);

  const response = await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  const reasons =
    response.body.data.rejectionSummary;

  assert.ok(
    reasons.some(
      (reason: { code: string }) =>
        reason.code ===
        "VOLUNTEER_INSUFFICIENT_CAPACITY",
    ),
  );
});

test("explains incompatible NGO food types", async () => {
  const id = await createDonation();

  await createNgo(["NON_VEG"]);

  const response = await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  const reasons =
    response.body.data.rejectionSummary;

  assert.ok(
    reasons.some(
      (reason: { code: string }) =>
        reason.code ===
        "NGO_INCOMPATIBLE_FOOD_TYPE",
    ),
  );
});

test("sets no-store cache policy", async () => {
  const id = await createDonation();

  const response = await request(app)
    .get(recommendationsUrl(id))
    .expect(200);

  assert.equal(
    response.headers["cache-control"],
    "no-store",
  );
});