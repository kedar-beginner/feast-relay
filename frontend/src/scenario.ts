import { api, load, time, type Plan } from "./model.ts";

export function assignmentBody(donationId: string, p: Plan) {
  if (p.tier === "FALLBACK")
    throw Error("Fallback only. Review the scheduling buffer first.");
  return { donationId, volunteerId: p.volunteerId, ngoId: p.ngoId };
}
export type Area={label:string;lat:number;lon:number}
export const areas:Area[]=[
 {label:'Mumbai',lat:19.062,lon:72.836},
 {label:'Sambalpur',lat:21.466,lon:83.981},
 {label:'Guwahati',lat:26.144,lon:91.736},
 {label:'Delhi',lat:28.613,lon:77.209},
 {label:'Bengaluru',lat:12.972,lon:77.595}
]
export function offset(c:Area,n:number,e:number){
 if(!Number.isFinite(c.lat)||!Number.isFinite(c.lon)||Math.abs(c.lat)>84||Math.abs(c.lon)>180)throw Error('Choose a centre within ±84° latitude and ±180° longitude.')
 const longitude=c.lon+e/Math.cos(c.lat*Math.PI/180)
 return {latitude:c.lat+n, longitude:((longitude+540)%360)-180}
}
export async function seedScenario(c:Area=areas[0]) {
  offset(c,0,0)
  const existing = await load();
  if (Object.values(existing).some((rows) => rows.length))
    throw Error(
      "Use an empty local server for the sample rescue. No data changed.",
    );
  const addresses = ["Sample kitchen, "+c.label,"Sample food bank, "+c.label];
  for (const [i, name] of ["Sunrise Kitchen", "Community Food Bank"].entries()) {
    await api("ngos", "POST", {
      name,
      address: addresses[i],
      ...offset(c,i ? .008:-.005,i?-.004:-.006),
      totalCapacity: 400,
      acceptedFoodTypes: ["VEG", "VEGAN"],
    });
  }
  for (const [i, name] of ["Aarav Shah", "Isha Rao", "Tara Singh"].entries()) {
    const v = await api("volunteers", "POST", {
      name,
      phone: "900000000" + i,
      vehicleType: "VAN",
      capacity: 220,
      ...offset(c,[-.003,.004,.007][i],[.003,.006,.001][i]),
    });
    await api("volunteers/" + v.id + "/availability", "PATCH", {
      status: "AVAILABLE",
    });
  }
  const d = await api("donations", "POST", {
    donorName: "Saffron Banquets",
    foodName: "Vegetable biryani",
    foodType: "VEG",
    quantity: 180,
    pickupAddress: "Sample pickup, "+c.label,
    ...offset(c,0,0),
    pickupAvailableAt: time(-1),
    deliveryDeadline: time(120),
  });
  await api("donations/" + d.id + "/approve", "PATCH");
  return d.id as string;
}
export function recoveryMessage(
  result: {
    outcome: string;
    replacement?: { volunteerId: string } | null;
    requiresManualIntervention: boolean;
  },
  name: (id: string) => string,
) {
  const outcome = result.outcome.replaceAll("_", " ").toLowerCase();
  return result.replacement
    ? "Recovery · " + outcome + " · " + name(result.replacement.volunteerId)
    : "Recovery · " +
        outcome +
        (result.requiresManualIntervention
          ? " · Coordinator review required."
          : ".");
}
