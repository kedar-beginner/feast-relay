import request from "supertest";

import app from "../../src/app.js";

import type {
  VehicleType,
} from "../../src/modules/volunteers/volunteer.types.js";

import type {
  FoodType,
} from "../../src/modules/donations/donation.types.js";

const BASE = "/api/v1";

let volunteerSequence = 0;

export function minutesFromNow(
  minutes: number,
): string {
  return new Date(
    Date.now() + minutes * 60_000,
  ).toISOString();
}

export async function registerDonation(
  quantity = 150,

  pickupDelayMinutes = 10,

  deadlineMinutes = 60,
): Promise<string> {
  const response = await request(app)
    .post(`${BASE}/donations`)
    .send({
      donorName: "Grand Wedding Hall",

      foodName: "Vegetable Pulao",

      foodType: "VEG",

      quantity,

      pickupAddress: "Pan Bazaar, Guwahati",

      latitude: 26.185,

      longitude: 91.746,

      pickupAvailableAt:
        minutesFromNow(pickupDelayMinutes),

      deliveryDeadline:
        minutesFromNow(deadlineMinutes),
    })
    .expect(201);

  return response.body.data.id;
}

export async function approveDonation(
  donationId: string,
): Promise<void> {
  await request(app)
    .patch(
      `${BASE}/donations/${donationId}/approve`,
    )
    .expect(200);
}

interface VolunteerOptions {
  vehicleType?: VehicleType;

  capacity?: number;

  latitude?: number;

  longitude?: number;

  available?: boolean;
}

export async function registerVolunteer(
  options: VolunteerOptions = {},
): Promise<string> {
  volunteerSequence++;

  const response = await request(app)
    .post(`${BASE}/volunteers`)
    .send({
      name: `Demo Volunteer ${volunteerSequence}`,

      phone: String(
        9000000000 + volunteerSequence,
      ),

      vehicleType:
        options.vehicleType ?? "BIKE",

      capacity:
        options.capacity ?? 200,

      latitude:
        options.latitude ?? 26.182,

      longitude:
        options.longitude ?? 91.750,
    })
    .expect(201);

  const volunteerId: string =
    response.body.data.id;

  if (options.available !== false) {
    await request(app)
      .patch(
        `${BASE}/volunteers/${volunteerId}/availability`,
      )
      .send({
        status: "AVAILABLE",
      })
      .expect(200);
  }

  return volunteerId;
}

interface NgoOptions {
  name?: string;

  totalCapacity?: number;

  latitude?: number;

  longitude?: number;

  acceptedFoodTypes?: FoodType[];
}

export async function registerNgo(
  options: NgoOptions = {},
): Promise<string> {
  const response = await request(app)
    .post(`${BASE}/ngos`)
    .send({
      name:
        options.name ?? "Helping Hands",

      address: "Guwahati, Assam",

      totalCapacity:
        options.totalCapacity ?? 500,

      latitude:
        options.latitude ?? 26.175,

      longitude:
        options.longitude ?? 91.720,

      acceptedFoodTypes:
        options.acceptedFoodTypes ?? ["VEG"],
    })
    .expect(201);

  return response.body.data.id;
}

export async function createRescueScenario() {
  const donationId =
    await registerDonation();

  await approveDonation(donationId);

  const volunteerId =
    await registerVolunteer();

  const ngoId =
    await registerNgo();

  const response = await request(app)
    .post(`${BASE}/assignments`)
    .send({
      donationId,
      volunteerId,
      ngoId,
    })
    .expect(201);

  return {
    donationId,

    volunteerId,

    ngoId,

    assignmentId:
      response.body.data.id as string,

    version:
      response.body.data.version as number,
  };
}