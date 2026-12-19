import test from "node:test";

import assert from "node:assert/strict";

import request from "supertest";

import app from "../src/app.js";

import {
  registerDonation,
  approveDonation,
  registerVolunteer,
  registerNgo,
} from "./helpers/rescue-scenario.js";

const BASE = "/api/v1";

test("FeastRelay complete food rescue workflow", async (t) => {
  t.mock.timers.enable({
    apis: ["Date"],

    now: Date.parse(
      "2026-12-19T12:00:00.000Z",
    ),
  });

  const timeline: Array<{
    event: string;
    time: string;
    donation: string;
    volunteer: string;
    assignment: string;
    reserved: number;
    received: number;
    remaining: number;
  }> = [];

  console.log(
    "\n========================================",
  );

  console.log(
    "FEASTRELAY END-TO-END RESCUE SIMULATION",
  );

  console.log(
    "========================================\n",
  );

  // Step 1: Register donation.

  const donationId = await registerDonation(
    150,
    10,
    60,
  );

  // Step 2: Verify pending donation behavior.

  const pending = await request(app)
    .get(
      `${BASE}/donations/${donationId}/recommendations`,
    )
    .expect(200);

  assert.equal(
    pending.body.data.outcome,
    "DONATION_INELIGIBLE",
  );

  // Step 3: Approve donation.

  await approveDonation(donationId);

  // Step 4: Register volunteers.

  const firstVolunteer =
    await registerVolunteer({
      vehicleType: "BIKE",

      capacity: 200,

      latitude: 26.182,

      longitude: 91.75,
    });

  const secondVolunteer =
    await registerVolunteer({
      vehicleType: "CAR",

      capacity: 300,

      latitude: 26.16,

      longitude: 91.72,
    });

  const insufficientVolunteer =
    await registerVolunteer({
      vehicleType: "BICYCLE",

      capacity: 40,

      latitude: 26.184,

      longitude: 91.745,
    });

  // Step 5: Register NGOs.

  const firstNgo = await registerNgo({
    name: "Helping Hands",

    totalCapacity: 500,

    latitude: 26.175,

    longitude: 91.72,
  });

  const secondNgo = await registerNgo({
    name: "Food For All",

    totalCapacity: 500,

    latitude: 26.15,

    longitude: 91.69,
  });

  const incompatibleNgo =
    await registerNgo({
      name: "Community Kitchen",

      totalCapacity: 500,

      latitude: 26.184,

      longitude: 91.745,

      acceptedFoodTypes: ["NON_VEG"],
    });

  // Step 6: Request recommendations.

  const matching = await request(app)
    .get(
      `${BASE}/donations/${donationId}/recommendations?limit=5`,
    )
    .expect(200);

  const result = matching.body.data;

  assert.equal(result.outcome, "MATCH_FOUND");

  assert.equal(
    result.eligibilitySummary.totalVolunteers,
    3,
  );

  assert.equal(
    result.eligibilitySummary.totalNgos,
    3,
  );

  assert.equal(
    result.eligibilitySummary.eligibleVolunteers,
    2,
  );

  assert.equal(
    result.eligibilitySummary.eligibleNgos,
    2,
  );

  assert.equal(
    result.eligibilitySummary
      .remainingCombinations,
    4,
  );

  assert.equal(
    result.matchingSummary.evaluatedCombinations,
    4,
  );

  const best = result.recommendations[0];

  assert.ok(best);

  assert.equal(best.tier, "PREFERRED");

  assert.ok(
    [
      firstVolunteer,
      secondVolunteer,
    ].includes(best.volunteerId),
  );

  assert.ok(
    [firstNgo, secondNgo].includes(best.ngoId),
  );

  assert.notEqual(
    best.volunteerId,
    insufficientVolunteer,
  );

  assert.notEqual(
    best.ngoId,
    incompatibleNgo,
  );

  console.log("\nELIGIBILITY SUMMARY");

  console.table(result.eligibilitySummary);

  console.log("\nMATCHING STATISTICS");

  console.table(result.matchingSummary);

  console.log("\nREJECTION ANALYTICS");

  console.table(result.rejectionSummary);

  console.log("\nSELECTED RECOMMENDATION");

  console.table({
    Volunteer: best.volunteerId,

    NGO: best.ngoId,

    Score: best.score,

    Tier: best.tier,

    Risk: best.riskLevel,

    Distance: best.estimatedRoadDistanceKm,

    Duration: best.estimatedDurationMinutes,

    Slack: best.slackMinutes,
  });

  console.log("\nSCORING BREAKDOWN");

  console.table(best.scoreBreakdown);

  console.log("\nDECISION EXPLANATION");

  for (const explanation of best.explanation) {
    console.log(`- ${explanation}`);
  }

  const volunteerId: string =
    best.volunteerId;

  const ngoId: string = best.ngoId;

  let assignmentId: string | undefined;

  // Step 7: Record resource state.

  async function captureState(
    event: string,
  ) {
    const [donation, volunteer, ngo] =
      await Promise.all([
        request(app)
          .get(`${BASE}/donations/${donationId}`)
          .expect(200),

        request(app)
          .get(`${BASE}/volunteers/${volunteerId}`)
          .expect(200),

        request(app)
          .get(`${BASE}/ngos/${ngoId}`)
          .expect(200),
      ]);

    let assignmentStatus = "NONE";

    if (assignmentId) {
      const assignment = await request(app)
        .get(
          `${BASE}/assignments/${assignmentId}`,
        )
        .expect(200);

      assignmentStatus =
        assignment.body.data.status;
    }

    const ngoData = ngo.body.data;

    assert.equal(
      ngoData.remainingCapacity,

      ngoData.totalCapacity -
        ngoData.reservedCapacity -
        ngoData.receivedQuantity,
    );

    assert.ok(ngoData.remainingCapacity >= 0);

    assert.ok(ngoData.reservedCapacity >= 0);

    timeline.push({
      event,

      time: new Date().toLocaleTimeString(
        "en-IN",
        {
          timeZone: "Asia/Kolkata",
        },
      ),

      donation: donation.body.data.status,

      volunteer: volunteer.body.data.status,

      assignment: assignmentStatus,

      reserved: ngoData.reservedCapacity,

      received: ngoData.receivedQuantity,

      remaining: ngoData.remainingCapacity,
    });

    return {
      donation: donation.body.data,

      volunteer: volunteer.body.data,

      ngo: ngoData,
    };
  }

  await captureState("Initial");

  // Step 8: Create assignment.

  const assignmentRequest = {
    donationId,
    volunteerId,
    ngoId,
  };

  const idempotencyKey =
    "rescue-e2e-2026-001";

  const created = await request(app)
    .post(`${BASE}/assignments`)
    .set("Idempotency-Key", idempotencyKey)
    .send(assignmentRequest)
    .expect(201);

  assignmentId = created.body.data.id;

  let version: number =
    created.body.data.version;

  assert.equal(version, 1);

  const assigned = await captureState(
    "Assigned",
  );

  assert.equal(
    assigned.ngo.reservedCapacity,
    150,
  );

  // Step 9: Simulate a lost response and retry.

  const retry = await request(app)
    .post(`${BASE}/assignments`)
    .set("Idempotency-Key", idempotencyKey)
    .send(assignmentRequest)
    .expect(201);

  assert.deepEqual(
    retry.body.data,
    created.body.data,
  );

  const retried = await captureState(
    "Request retry",
  );

  assert.equal(
    retried.ngo.reservedCapacity,
    150,
  );

  // Step 10: Volunteer accepts.

  t.mock.timers.tick(2 * 60_000);

  const accepted = await request(app)
    .patch(
      `${BASE}/assignments/${assignmentId}/accept`,
    )
    .send({
      expectedVersion: version,
    })
    .expect(200);

  version = accepted.body.data.version;

  assert.equal(version, 2);

  await captureState("Accepted");

  // Step 11: Food pickup.

  t.mock.timers.tick(10 * 60_000);

  const pickup = await request(app)
    .patch(
      `${BASE}/assignments/${assignmentId}/pickup`,
    )
    .send({
      expectedVersion: version,
    })
    .expect(200);

  version = pickup.body.data.version;

  assert.equal(version, 3);

  const pickedUp = await captureState(
    "Picked up",
  );

  assert.equal(
    pickedUp.volunteer.status,
    "ON_DELIVERY",
  );

  // Step 12: Transportation begins.

  t.mock.timers.tick(3 * 60_000);

  const transit = await request(app)
    .patch(
      `${BASE}/assignments/${assignmentId}/start-transit`,
    )
    .send({
      expectedVersion: version,
    })
    .expect(200);

  version = transit.body.data.version;

  assert.equal(version, 4);

  await captureState("In transit");

  // Step 13: Simulate traffic disruption.

  t.mock.timers.tick(5 * 60_000);

  const exception = await request(app)
    .patch(
      `${BASE}/assignments/${assignmentId}/report-exception`,
    )
    .send({
      expectedVersion: version,

      reasonCode: "TRAFFIC_DISRUPTION",
    })
    .expect(200);

  version = exception.body.data.version;

  assert.equal(version, 5);

  const disrupted = await captureState(
    "Traffic disruption",
  );

  assert.equal(
    disrupted.donation.status,
    "EXCEPTION",
  );

  assert.equal(
    disrupted.ngo.reservedCapacity,
    150,
  );

  assert.equal(
    disrupted.volunteer.status,
    "ON_DELIVERY",
  );

  // Step 14: Coordinator confirms recovery.

  t.mock.timers.tick(5 * 60_000);

  const resumed = await request(app)
    .patch(
      `${BASE}/assignments/${assignmentId}/resume-transit`,
    )
    .send({
      expectedVersion: version,
    })
    .expect(200);

  version = resumed.body.data.version;

  assert.equal(version, 6);

  await captureState("Recovered");

  // Step 15: Complete delivery.

  t.mock.timers.tick(10 * 60_000);

  const delivered = await request(app)
    .patch(
      `${BASE}/assignments/${assignmentId}/deliver`,
    )
    .send({
      expectedVersion: version,
    })
    .expect(200);

  version = delivered.body.data.version;

  assert.equal(version, 7);

  const finalState = await captureState(
    "Delivered",
  );

  // Step 16: Verify final resource state.

  assert.equal(
    finalState.donation.status,
    "DELIVERED",
  );

  assert.equal(
    finalState.volunteer.status,
    "AVAILABLE",
  );

  assert.equal(
    finalState.ngo.reservedCapacity,
    0,
  );

  assert.equal(
    finalState.ngo.receivedQuantity,
    150,
  );

  assert.equal(
    finalState.ngo.remainingCapacity,
    350,
  );

  // Step 17: Verify delivery performance.

  const finalAssignment = delivered.body.data;

  const performance =
    finalAssignment.performance;

  assert.equal(
    performance.actualDurationMinutes,
    35,
  );

  assert.equal(
    performance.actualSlackMinutes,
    25,
  );

  assert.equal(
    performance.deliveredOnTime,
    true,
  );

  assert.equal(
    finalAssignment.history.length,
    7,
  );

  // Step 18: Prevent duplicate delivery.

  await request(app)
    .patch(
      `${BASE}/assignments/${assignmentId}/deliver`,
    )
    .send({
      expectedVersion: version,
    })
    .expect(409);

  const finalNgo = await request(app)
    .get(`${BASE}/ngos/${ngoId}`)
    .expect(200);

  assert.equal(
    finalNgo.body.data.receivedQuantity,
    150,
  );

  // Step 19: Verify completed donation cannot be rematched.

  const rematch = await request(app)
    .get(
      `${BASE}/donations/${donationId}/recommendations`,
    )
    .expect(200);

  assert.equal(
    rematch.body.data.outcome,
    "DONATION_INELIGIBLE",
  );

  // Step 20: Print complete demonstration.

  console.log("\nCOMPLETE RESCUE TIMELINE");

  console.table(timeline);

  console.log("\nDELIVERY PERFORMANCE");

  console.table(performance);

  console.log("\nASSIGNMENT AUDIT HISTORY");

  console.table(
    finalAssignment.history.map(
      (event: {
        fromStatus: string | null;
        toStatus: string;
        actor: string;
        timestamp: string;
        reasonCode: string | null;
      }) => ({
        From: event.fromStatus ?? "CREATED",

        To: event.toStatus,

        Actor: event.actor,

        Reason: event.reasonCode ?? "-",

        Time: new Date(
          event.timestamp,
        ).toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
        }),
      }),
    ),
  );

  console.log("\nFINAL SIMULATED IMPACT");

  console.table({
    "Portions rescued":
      finalAssignment.quantity,

    "Delivery completed":
      finalAssignment.status === "DELIVERED",

    "Delivered on time":
      performance.deliveredOnTime,

    "Actual duration (min)":
      performance.actualDurationMinutes,

    "Deadline buffer (min)":
      performance.actualSlackMinutes,

    "Disruptions handled": 1,

    "Duplicate reservations": 0,

    "Duplicate deliveries": 0,

    "Final assignment version":
      finalAssignment.version,
  });

  console.log(
    "\nALL RESCUE WORKFLOW ASSERTIONS PASSED\n",
  );
});