import { useState, useEffect } from "react";
import { api, type Assignment, type Volunteer, type State } from "./model";
export type Save = (path: string, data: object, method?: string) => void;
function Coordinates({ v }: { v?: Volunteer }) {
  return (
    <>
      <label>
        Latitude
        <input
          name="latitude"
          required
          type="number"
          min="-90"
          max="90"
          step="any"
          defaultValue={v?.latitude ?? 19.061}
        />
      </label>
      <label>
        Longitude
        <input
          name="longitude"
          required
          type="number"
          min="-180"
          max="180"
          step="any"
          defaultValue={v?.longitude ?? 72.837}
        />
      </label>
    </>
  );
}
const coords = (f: FormData) => ({
  latitude: Number(f.get("latitude")),
  longitude: Number(f.get("longitude")),
});
export function PartnerForm({
  save,
  disabled,
}: {
  save: Save;
  disabled: boolean;
}) {
  const [kind, set] = useState("");
  const van = kind === "volunteers";
  return (
    <section className="panel partners">
      <div className="line">
        <h2>Register a partner</h2>
        <div className="buttons">
          {["volunteers", "ngos"].map((item, i) => (
            <button
              disabled={disabled}
              key={item}
              className={kind === item ? "primary" : ""}
              onClick={() => set(kind === item ? "" : item)}
            >
              {kind === item ? "Close" : i ? "+ NGO" : "+ Volunteer"}
            </button>
          ))}
        </div>
      </div>
      {kind && (
        <form
          key={kind}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const name = f.get("name"),
              capacity = Number(f.get("capacity"));
            save(
              kind,
              van
                ? {
                    name,
                    ...coords(f),
                    capacity,
                    vehicleType: f.get("vehicle"),
                    phone: f.get("phone"),
                  }
                : {
                    name,
                    ...coords(f),
                    totalCapacity: capacity,
                    address: f.get("address"),
                    acceptedFoodTypes: f.getAll("types"),
                  },
              "POST",
            );
          }}
        >
          <fieldset disabled={disabled}>
            <label>
              Name
              <input name="name" minLength={2} maxLength={100} required />
            </label>
            {van ? (
              <>
                <label>
                  Phone · synthetic only
                  <input
                    name="phone"
                    pattern="[6-9][0-9]{9}"
                    placeholder="9000000004"
                    required
                  />
                </label>
                <label>
                  Vehicle
                  <select name="vehicle">
                    {["VAN", "CAR", "TRUCK", "BIKE", "BICYCLE"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <label>
                Address
                <input name="address" minLength={5} required />
              </label>
            )}
            <label>
              Meal capacity
              <input
                name="capacity"
                type="number"
                min={1}
                required
                defaultValue={200}
              />
            </label>
            <Coordinates />
            {!van && (
              <div>
                Accepted food{" "}
                {["VEG", "VEGAN", "NON_VEG"].map((x) => (
                  <label key={x}>
                    <input
                      type="checkbox"
                      name="types"
                      value={x}
                      defaultChecked
                    />
                    {x}
                  </label>
                ))}
              </div>
            )}
            <button className="primary">
              Register {van ? "volunteer" : "NGO"}
            </button>
          </fieldset>
          <small>
            {van
              ? "New volunteers start offline. Set them available below."
              : "Choose at least one food category."}
          </small>
        </form>
      )}
    </section>
  );
}
export function VolunteerControls({
  v,
  save,
  disabled,
}: {
  v: Volunteer;
  save: Save;
  disabled: boolean;
}) {
  const root = "volunteers/" + v.id;
  return (
    <fieldset disabled={disabled} className="controls">
      {["AVAILABLE", "OFFLINE"].includes(v.status) && (
        <button
          onClick={() =>
            save(root + "/availability", {
              status: v.status === "AVAILABLE" ? "OFFLINE" : "AVAILABLE",
            })
          }
        >
          {v.status === "AVAILABLE" ? "Go offline" : "Set available"}
        </button>
      )}
      <details>
        <summary>Location</summary>
        <form
          key={v.latitude + "-" + v.longitude}
          onSubmit={(e) => {
            e.preventDefault();
            save(root + "/location", coords(new FormData(e.currentTarget)));
          }}
        >
          <Coordinates v={v} />
          <button>Update location</button>
        </form>
      </details>
    </fieldset>
  );
}
type Report = {
  assignments: {
    disruptionCount: number;
    reassignedDonations: number;
    mealsDeliveredAfterRecovery: number;
    recoveredDeliveredDonations: number;
  };
  operations: {
    recordedEventCount: number;
    successfulRecoveryCount: number;
    manualInterventionCount: number;
  };
  retention: { droppedEvents: number };
};
export function LiveReport({ stamp }: { stamp: string }) {
  const [report, set] = useState<Report>(),
    [problem, fail] = useState("");
  useEffect(() => {
    let active = true;
    api("analytics/recovery")
      .then((x) => {
        if (active) {
          set(x);
          fail("");
        }
      })
      .catch((e) => {
        if (active) fail(String(e));
      });
    return () => {
      active = false;
    };
  }, [stamp]);
  if (problem || !report) return <p>{problem || "Loading recovery events…"}</p>;
  const { assignments: a, operations: o } = report;
  return (
    <section className="panel live">
      <div className="line">
        <h2>Recovery activity</h2>
        <small>
          Server memory · {report.retention.droppedEvents} events evicted
        </small>
      </div>
      <div className="stats">
        {[
          ["Disruptions", a.disruptionCount],
          ["Recorded attempts", o.recordedEventCount],
          ["Successful recoveries", o.successfulRecoveryCount],
          ["Manual reviews", o.manualInterventionCount],
          ["Delivered after recovery", a.recoveredDeliveredDonations],
          ["Meals after recovery", a.mealsDeliveredAfterRecovery],
        ].map(([label, value]) => (
          <div key={label}>
            <strong>{value}</strong>
            <small>{label}</small>
          </div>
        ))}
      </div>
    </section>
  );
}
export function Timeline({ s, id }: { s: State; id: string }) {
  const list = s.assignments
    .filter((a) => a.donationId === id)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  if (!list.length) return null;
  return (
    <section className="history">
      <h3>Assignment history</h3>
      {list.map((a) => (
        <History key={a.id} a={a} s={s} />
      ))}
    </section>
  );
}
function History({ a, s }: { a: Assignment; s: State }) {
  const name = (x: Assignment) =>
    s.volunteers.find((v) => v.id === x.volunteerId)?.name ?? x.volunteerId;
  const prior = s.assignments.find((x) => x.id === a.recoveryOfAssignmentId);
  return (
    <article>
      <b>
        {prior ? "Reassigned · " + name(prior) + " → " : "Assigned · "}
        {name(a)}
      </b>
      {a.history?.map((e, i) => (
        <div className="event" key={i}>
          <time>{new Date(e.timestamp).toLocaleTimeString()}</time>{" "}
          {e.toStatus.replaceAll("_", " ")} · {e.actor}{" "}
          {e.reasonCode?.replaceAll("_", " ")}
        </div>
      )) ?? <p>{a.status.replaceAll("_", " ")}</p>}
      {a.performance && (
        <strong>
          {a.performance.deliveredOnTime
            ? "Delivered on time"
            : "Late by " + a.performance.lateByMinutes.toFixed(1) + " min"}
        </strong>
      )}
    </article>
  );
}
