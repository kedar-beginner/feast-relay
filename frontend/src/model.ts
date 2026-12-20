export type Point = {
  id: string;
  latitude: number;
  longitude: number;
  status: string;
};
export type Donation = Point & {
  pickupAvailableAt?: string;
  donorName: string;
  foodName: string;
  quantity: number;
  deliveryDeadline: string;
  pickupAddress: string;
};
export type Volunteer = Point & {
  name: string;
  vehicleType: string;
  capacity: number;
};
export type Ngo = Point & {
  name: string;
  totalCapacity: number;
  reservedCapacity: number;
  receivedQuantity: number;
};
export type Assignment = {
  id: string;
  donationId: string;
  ngoId: string;
  volunteerId: string;
  version: number;
  status: string;
  history?: {
    timestamp: string;
    toStatus: string;
    reasonCode: string | null;
    actor: string;
  }[];
  decision?: {
    matchingScore: number;
    riskLevel: string;
    estimatedDurationMinutes: number;
    deadlineSlackMinutes: number;
  };
  performance?: { deliveredOnTime: boolean; lateByMinutes: number };
  acceptanceDeadline?: string;
  recoveryOfAssignmentId?: string;
  createdAt: string;
};
export type State = {
  donations: Donation[];
  volunteers: Volunteer[];
  ngos: Ngo[];
  assignments: Assignment[];
};
export const empty: State = {
  donations: [],
  volunteers: [],
  ngos: [],
  assignments: [],
};
export const time = (minutes: number) =>
  new Date(Date.now() + minutes * 60000).toISOString();
export const remaining = (n: Ngo) =>
  n.totalCapacity - n.reservedCapacity - n.receivedQuantity;
export const current = (s: State, id: string) =>
  s.assignments
    .filter((a) => a.donationId === id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
export function demo(): State {
  const volunteers = [
    "Aarav Shah",
    "Isha Rao",
    "Rohan Das",
    "Nina Roy",
    "Kabir Jain",
    "Tara Singh",
  ].map((name, i) => ({
    id: "v" + i,
    name,
    vehicleType: i % 2 ? "CAR" : "VAN",
    capacity: 300,
    latitude: [19.069, 19.051, 19.047, 19.068, 19.042, 19.079][i],
    longitude: [72.832, 72.845, 72.86, 72.87, 72.835, 72.857][i],
    status: i < 3 ? ["ASSIGNED", "ON_DELIVERY", "ASSIGNED"][i] : "AVAILABLE",
  }));
  const ngos = [
    "Sunrise Community Kitchen",
    "Dharavi Food Bank",
    "Sahyog Trust",
  ].map((name, i) => ({
    id: "n" + i,
    name,
    latitude: [19.055, 19.044, 19.076][i],
    longitude: [72.866, 72.856, 72.845][i],
    totalCapacity: [600, 420, 550][i],
    reservedCapacity: [180, 96, 120][i],
    receivedQuantity: [110, 90, 60][i],
    status: "ACTIVE",
  }));
  const donations = [
    "Saffron Banquets",
    "Olive Kitchen",
    "Hill Road Café",
    "Bandra Market",
    "Palace Catering",
    "Lotus Hall",
  ].map((donorName, i) => ({
    id: "d" + i,
    donorName,
    foodName: [
      "Vegetable biryani",
      "Dal & rice",
      "Fresh sandwiches",
      "Fruit boxes",
      "Paneer wraps",
      "Khichdi",
    ][i],
    pickupAddress: [
      "Linking Road",
      "BKC",
      "Hill Road",
      "Bandra West",
      "Khar East",
      "Santacruz",
    ][i],
    quantity: [180, 96, 120, 85, 240, 110][i],
    latitude: [19.061, 19.062, 19.055, 19.05, 19.073, 19.08][i],
    longitude: [72.844, 72.866, 72.83, 72.834, 72.858, 72.869][i],
    status: [
      "ASSIGNED",
      "IN_TRANSIT",
      "ASSIGNED",
      "AVAILABLE",
      "PENDING_APPROVAL",
      "DELIVERED",
    ][i],
    deliveryDeadline: time(45 + i * 16),
  }));
  return {
    volunteers,
    ngos,
    donations,
    assignments: donations.slice(0, 3).map((d, i) => ({
      id: "a" + i,
      donationId: d.id,
      volunteerId: "v" + i,
      ngoId: "n" + i,
      status: d.status,
      version: 1,
      createdAt: time(-8),
    })),
  };
}
export type Plan = {
  volunteerId: string;
  ngoId: string;
  score?: number;
  tier?: string;
  riskLevel?: string;
  estimatedRoadDistanceKm?: number;
  estimatedDurationMinutes?: number;
  slackMinutes?: number;
  explanation?: string[];
};
export function plans(s: State, d: Donation, exclude = "") {
  return s.volunteers
    .filter(
      (v) =>
        v.status === "AVAILABLE" &&
        v.capacity >= d.quantity &&
        v.id !== exclude,
    )
    .flatMap((v) =>
      s.ngos
        .filter((n) => n.status === "ACTIVE" && remaining(n) >= d.quantity)
        .map((n) => ({ volunteerId: v.id, ngoId: n.id })),
    );
}
export function simulate(
  source: State,
  id: string,
  action: string,
  plan?: Plan,
) {
  const s = structuredClone(source),
    d = s.donations.find((x) => x.id === id)!,
    a = current(s, id);
  function assign(p: Plan) {
    s.volunteers.find((v) => v.id === p.volunteerId)!.status = "ASSIGNED";
    s.ngos.find((n) => n.id === p.ngoId)!.reservedCapacity += d.quantity;
    d.status = "ASSIGNED";
    s.assignments.unshift({
      ...p,
      id: crypto.randomUUID(),
      donationId: id,
      version: 1,
      status: d.status,
      createdAt: time(0),
      recoveryOfAssignmentId: action === "reject" ? a.id : undefined,
    });
  }
  if (action === "approve") d.status = "AVAILABLE";
  else if (action === "assign" && plan) assign(plan);
  else {
    const v = s.volunteers.find((x) => x.id === a.volunteerId)!,
      n = s.ngos.find((x) => x.id === a.ngoId)!;
    if (action === "reject") {
      a.status = "REJECTED";
      v.status = "AVAILABLE";
      n.reservedCapacity -= d.quantity;
      d.status = "AVAILABLE";
      const replacement = plans(s, d, v.id).find((p) => p.ngoId === n.id);
      if (replacement) assign(replacement);
    } else {
      a.status = (
        {
          accept: "ACCEPTED",
          pickup: "PICKED_UP",
          "start-transit": "IN_TRANSIT",
          deliver: "DELIVERED",
        } as Record<string, string>
      )[action];
      if (action !== "accept") d.status = a.status;
      if (action === "pickup") v.status = "ON_DELIVERY";
      if (action === "deliver") {
        v.status = "AVAILABLE";
        n.reservedCapacity -= d.quantity;
        n.receivedQuantity += d.quantity;
        v.latitude = n.latitude;
        v.longitude = n.longitude;
      }
    }
    a.version++;
  }
  return s;
}
export async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch("/api/v1/" + path, {
    method,
    signal: AbortSignal.timeout(12000),
    headers: {
      "Content-Type": "application/json",
      ...(path === "assignments" && method === "POST"
        ? { "Idempotency-Key": crypto.randomUUID() }
        : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch((e) => {
    throw Error(
      path + " · " + e.message + " · Check the Vite proxy and backend.",
    );
  });
  const result = await response.json().catch(() => null);
  if (!result || !response.ok || result.success === false)
    throw Error(
      path +
        " · " +
        (result?.errors
          ?.map((e: { message: string }) => e.message)
          .join(" / ") ||
          result?.message ||
          "Check Vite and the API on port 3000."),
    );
  return result.data;
}
export async function load(): Promise<State> {
  const [donations, volunteers, ngos, assignments] = await Promise.all(
    ["donations", "volunteers", "ngos", "assignments"].map((p) => api(p)),
  );
  if (![donations, volunteers, ngos, assignments].every(Array.isArray))
    throw Error("Expected four arrays in API data. Check the response format.");
  return { donations, volunteers, ngos, assignments };
}
export async function matchReport(
  id: string,
): Promise<{
  message: string;
  recommendations: Plan[];
  matchingSummary?: {
    evaluatedCombinations: number;
    feasibleCombinations: number;
  };
  rejectionSummary?: { message: string; count: number }[];
}> {
  const data = await api(
    "donations/" + encodeURIComponent(id) + "/recommendations?limit=5",
  );
  const rows = data?.recommendations ?? data;
  if (!Array.isArray(rows)) throw Error("Unexpected recommendations format");
  const items = rows.map((r) => {
    const volunteerId = r.volunteerId ?? r.volunteer?.id,
      ngoId = r.ngoId ?? r.ngo?.id;
    if (!volunteerId || !ngoId) throw Error("Missing recommendation IDs");
    return r.volunteerId && r.ngoId ? r : { volunteerId, ngoId };
  });
  return { ...data, recommendations: items };
}
export async function recommendations(id: string) {
  return (await matchReport(id)).recommendations;
}
