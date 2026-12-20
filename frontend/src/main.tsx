import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  api,
  load,
  empty,
  plans,
  current,
  remaining,
  simulate,
  demo,
  recommendations,
  time,
  type State,
  type Plan,
} from "./model";
import { MapView } from "./Map";
import "./style.css";
const results: [string, number, number, number, number][] = [
  ["High disruption", 70.308, 96.943, 26.635, 11244.4],
  ["Festive demand", 85.199, 99.968, 14.769, 6242.4],
  ["Normal operations", 94.342, 99.132, 4.79, 416.5],
  ["No disruptions", 99.131, 99.131, 0, 0],
  ["Volunteer shortage", 47.994, 47.718, -0.277, -121.6],
  ["NGO capacity shortage", 47.607, 47.588, -0.02, -8.4],
];
function Evidence() {
  return (
    <section className="panel">
      <h2>On-time meals · 35 paired simulations</h2>
      <p>
        December 19, 2026 · Synthetic workloads · Seeds 42–46, extended to 51
        for normal operations.
      </p>
      <div className="legend">
        ● Baseline <strong>● Recovery enabled</strong>
      </div>
      {results.map(([name, b, r, g, m]) => (
        <article key={name}>
          <div className="line">
            <b>{name}</b>
            <strong style={{ color: g < 0 ? "#ab461c" : "" }}>
              {g > 0 ? "+" : ""}
              {g.toFixed(3)} pp
            </strong>
          </div>
          {[b, r].map((val, i) => (
            <div key={i} className="line">
              <div className="track">
                <div
                  style={{
                    width: val + "%",
                    background: i ? "#15866b" : "#9caaa9",
                  }}
                />
              </div>
              {val.toFixed(2)}%
            </div>
          ))}
          <small>
            Mean change in on-time meals per run · {m > 0 ? "+" : ""}
            {m.toLocaleString("en-US")}
          </small>
        </article>
      ))}
      <p>
        Each pair uses the same workload. Gains are in percentage points. Both
        shortage scenarios had 95% intervals spanning zero. These results
        measure simulated outcomes only.
      </p>
    </section>
  );
}
const labels = ["Dispatch", "Network", "Benchmarks"];
const actions: Record<string, [string, string]> = {
  ASSIGNED: ["accept", "Accept pickup"],
  ACCEPTED: ["pickup", "Confirm pickup"],
  PICKED_UP: ["start-transit", "Start transit"],
  IN_TRANSIT: ["deliver", "Mark delivered"],
};
const title = (s: string) => s.replaceAll("_", " ").toLowerCase();
function App() {
  const [live, mode] = useState(false),
    [tab, show] = useState(0),
    [s, set] = useState<State>(demo),
    [id, select] = useState("d0"),
    [q, search] = useState(""),
    [msg, say] = useState(""),
    [busy, lock] = useState(false),
    [options, offer] = useState<Plan[] | null>(null),
    [form, open] = useState(false),
    [error, fail] = useState(""),
    [stamp, tick] = useState("");
  const revision = useRef(0);
  const d = s.donations.find((x) => x.id === id) ?? s.donations[0],
    a = d && current(s, d.id);
  const status =
    a && !["REJECTED", "CANCELLED", "TIMED_OUT", "EXPIRED"].includes(a.status)
      ? a.status
      : d?.status;
  const volunteer = (key: string) =>
    s.volunteers.find((x) => x.id === key)?.name ?? key;
  const ngo = (key: string) => s.ngos.find((x) => x.id === key)?.name ?? key;
  function choose(key: string) {
    select(key);
    offer(null);
    say("");
  }
  function reset(next: boolean) {
    revision.current++;
    mode(next);
    set(next ? empty : demo());
    choose("");
    search("");
    fail("");
    tick("");
    show(0);
    open(false);
  }
  async function refresh() {
    const rev = ++revision.current;
    try {
      const state = await load();
      if (rev === revision.current) {
        set(state);
        fail("");
        tick(new Date().toLocaleTimeString());
      }
    } catch (e) {
      if (rev === revision.current)
        fail(String(e) + " Displayed records may be stale.");
    }
  }
  useEffect(() => {
    if (!live || busy) return;
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      clearInterval(timer);
      revision.current++;
    };
  }, [live, busy]);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    lock(true);
    say("");
    try {
      await task();
    } catch (e) {
      say(String(e));
    } finally {
      lock(false);
    }
  }
  async function act(action: string, p?: Plan) {
    await run(async () => {
      if (action === "plans") {
        offer(live ? await recommendations(d.id) : plans(s, d).slice(0, 5));
        return;
      }
      if (live) {
        if (action === "approve")
          await api(
            "donations/" + encodeURIComponent(d.id) + "/approve",
            "PATCH",
          );
        else if (action === "assign")
          await api("assignments", "POST", { donationId: d.id, ...p });
        else if (action === "recover")
          await api(
            "assignments/" + encodeURIComponent(a.id) + "/recover",
            "POST",
            {},
          );
        else
          await api(
            "assignments/" + encodeURIComponent(a.id) + "/" + action,
            "PATCH",
            {
              expectedVersion: a.version,
              ...(action === "reject"
                ? { reasonCode: "VOLUNTEER_DECLINED" }
                : {}),
            },
          );
        say("Request completed. Check the updated assignment below.");
      } else {
        const next = simulate(s, d.id, action, p);
        set(next);
        if (action === "reject") {
          const replacement = current(next, d.id);
          say(
            replacement.id === a.id
              ? "No replacement available. Review manually."
              : volunteer(a.volunteerId) +
                  " declined. Reassigned to " +
                  volunteer(replacement.volunteerId) +
                  ".",
          );
        } else say("Demo updated · " + title(action.replace("-", " ")));
      }
      offer(null);
    });
  }
  const filtered = s.donations.filter((x) =>
    (x.donorName + " " + x.foodName + " " + x.pickupAddress)
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <>
      <header>
        <div className="wrap line">
          <div className="brand">
            <i>↗</i> FeastRelay
          </div>
          <nav>
            {labels.map((l, i) => (
              <button
                key={l}
                className={tab === i ? "on" : ""}
                onClick={() => show(i)}
              >
                {l}
              </button>
            ))}
          </nav>
          <select
            aria-label="Data source"
            disabled={busy}
            value={live ? "live" : "demo"}
            onChange={(e) => reset(e.target.value === "live")}
          >
            <option value="demo">Demo mode</option>
            <option value="live" disabled={location.protocol === "file:"}>
              Backend API
            </option>
          </select>
        </div>
      </header>
      <main className="wrap">
        <div className="line top">
          <div>
            <small className="eyebrow">
              {tab === 2
                ? "Simulation research"
                : live
                  ? "Backend API · " +
                    (error
                      ? "Disconnected"
                      : stamp
                        ? "Synced " + stamp
                        : "Connecting")
                  : "Mumbai · Interactive demo"}
            </small>
            <h1>
              {["Rescue dispatch", "Partner network", "Recovery impact"][tab]}
            </h1>
          </div>
          {tab !== 2 && (
            <div className="buttons">
              <button
                disabled={busy}
                onClick={() => (live ? refresh() : reset(false))}
              >
                {live ? "Refresh" : "Reset demo"}
              </button>
              {tab === 0 && (
                <button
                  className="primary"
                  disabled={busy || (live && !stamp)}
                  onClick={() => {
                    open(!form);
                    say("");
                  }}
                >
                  {form ? "Close" : "+ New donation"}
                </button>
              )}
            </div>
          )}
        </div>
        {error && tab !== 2 && <p role="alert">{error}</p>}
        {msg && tab === 0 && <p role="status">{msg}</p>}
        {tab === 0 && form && (
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const values = Object.fromEntries(new FormData(e.currentTarget));
              run(async () => {
                const data = {
                  donorName: String(values.donorName),
                  pickupAddress: String(values.pickupAddress),
                  foodName: String(values.foodName),
                  foodType: values.foodType,
                  quantity: Number(values.quantity),
                  latitude: Number(values.latitude),
                  longitude: Number(values.longitude),
                  pickupAvailableAt: time(5),
                  deliveryDeadline: time(Number(values.minutes)),
                };
                const item = live
                  ? await api("donations", "POST", data)
                  : {
                      ...data,
                      id: crypto.randomUUID(),
                      status: "PENDING_APPROVAL",
                    };
                if (!live) set({ ...s, donations: [item, ...s.donations] });
                choose(item.id);
                search("");
                open(false);
                say("Donation submitted for approval.");
              });
            }}
          >
            {[
              ["donorName", "Donor"],
              ["foodName", "Food"],
              ["pickupAddress", "Pickup address"],
              ["quantity", "Meals", 80, 1, 100000],
              ["latitude", "Latitude", 19.058, -90, 90],
              ["longitude", "Longitude", 72.841, -180, 180],
              ["minutes", "Deadline in minutes", 90, 10, 1440],
            ].map(([k, l, value, min, max]) => (
              <label key={k}>
                {l}
                <input
                  required
                  name={String(k)}
                  type={value ? "number" : "text"}
                  defaultValue={value}
                  min={min}
                  max={max}
                  step={min === 1 || min === 10 ? 1 : "any"}
                />
              </label>
            ))}
            <label>
              Type
              <select name="foodType">
                <option>VEG</option>
                <option>VEGAN</option>
                <option>NON_VEG</option>
              </select>
            </label>
            <small>Pickup opens in 5 minutes.</small>
            <button className="primary" disabled={busy}>
              Submit donation
            </button>
          </form>
        )}
        {tab === 2 ? (
          <Evidence />
        ) : (
          <>
            <div className="metrics">
              {[
                [
                  "Meals offered",
                  s.donations.reduce((t, x) => t + x.quantity, 0),
                ],
                [
                  "Active rescues",
                  s.assignments.filter(
                    (x) => actions[x.status] || x.status === "EXCEPTION",
                  ).length,
                ],
                [
                  "Volunteers available",
                  s.volunteers.filter((x) => x.status === "AVAILABLE").length,
                ],
                [
                  "Open NGO capacity",
                  s.ngos
                    .filter((x) => x.status === "ACTIVE")
                    .reduce((t, x) => t + remaining(x), 0),
                ],
              ].map(([k, val]) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{val.toLocaleString("en-US")}</b>
                </div>
              ))}
            </div>
            {tab === 1 ? (
              <div className="grid">
                <section className="panel">
                  <h2>Volunteers · {s.volunteers.length}</h2>
                  {s.volunteers.map((v) => (
                    <article key={v.id}>
                      <div className="line">
                        <b>{v.name}</b>
                        <em>{title(v.status)}</em>
                      </div>
                      <small>
                        {v.vehicleType} · {v.capacity} meals
                      </small>
                    </article>
                  ))}
                </section>
                <section className="panel">
                  <h2>NGO capacity · {s.ngos.length}</h2>
                  {s.ngos.map((n) => (
                    <article key={n.id}>
                      <b>{n.name}</b>
                      <p>
                        {n.status} · {remaining(n)} of {n.totalCapacity} open
                      </p>
                      <div className="track">
                        <div
                          style={{
                            width:
                              100 -
                              (100 * remaining(n)) / n.totalCapacity +
                              "%",
                          }}
                        />
                      </div>
                      <small>
                        {n.receivedQuantity} received · {n.reservedCapacity}{" "}
                        reserved
                      </small>
                    </article>
                  ))}
                </section>
              </div>
            ) : (
              <div className="grid">
                <section className="panel queue">
                  <h2>
                    Rescue queue <small>{filtered.length}</small>
                  </h2>
                  <input
                    type="search"
                    placeholder="Search donors, food or area"
                    aria-label="Search donations"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                  <div className="list">
                    {filtered.map((x) => (
                      <button
                        disabled={busy}
                        key={x.id}
                        className={d === x ? "selected" : ""}
                        onClick={() => choose(x.id)}
                      >
                        <div className="line">
                          <b>{x.donorName}</b>
                          <strong>{x.quantity}</strong>
                        </div>
                        <p>{x.foodName}</p>
                        <div className="line">
                          <em>
                            {title(
                              current(s, x.id)?.status === "ACCEPTED"
                                ? "ACCEPTED"
                                : x.status,
                            )}
                          </em>
                          <small>
                            Due{" "}
                            {new Date(x.deliveryDeadline).toLocaleTimeString(
                              [],
                              { hour: "2-digit", minute: "2-digit" },
                            )}
                          </small>
                        </div>
                      </button>
                    ))}
                  </div>
                  {!filtered.length && (
                    <p>
                      {q
                        ? "No matching donations."
                        : "No donations yet. Add one above."}
                    </p>
                  )}
                </section>
                <div>
                  <section className="panel geo">
                    <div className="line">
                      <h2>Dispatch map</h2>
                      <div className="legend">
                        <span>● Pickup</span>
                        <strong>● Volunteer</strong>
                        <b>■ NGO</b>
                      </div>
                    </div>
                    <MapView
                      s={s}
                      d={d}
                      demo={!live}
                      select={(key) => {
                        if (!busy) choose(key);
                      }}
                    />
                  </section>
                  {d && (
                    <section className="panel detail">
                      <div className="line">
                        <h2>
                          {d.donorName} · {d.quantity} meals
                        </h2>
                        <em>{title(status)}</em>
                      </div>
                      <p>
                        {d.foodName} · {d.pickupAddress} · Due{" "}
                        {new Date(d.deliveryDeadline).toLocaleString()}
                      </p>
                      {a && (
                        <div className="pair">
                          <div>
                            <small>Volunteer</small>
                            <b>{volunteer(a.volunteerId)}</b>
                          </div>
                          →
                          <div>
                            <small>Receiving NGO</small>
                            <b>{ngo(a.ngoId)}</b>
                          </div>
                        </div>
                      )}
                      <div className="buttons">
                        <fieldset disabled={busy || !!error}>
                          {status === "PENDING_APPROVAL" && (
                            <button
                              className="primary"
                              onClick={() => act("approve")}
                            >
                              Approve donation
                            </button>
                          )}
                          {status === "AVAILABLE" && (
                            <button
                              className="primary"
                              onClick={() => act("plans")}
                            >
                              Find matches
                            </button>
                          )}
                          {live &&
                            a &&
                            ["CANCELLED", "REJECTED", "TIMED_OUT"].includes(
                              a.status,
                            ) &&
                            status === "AVAILABLE" && (
                              <button onClick={() => act("recover")}>
                                Request recovery
                              </button>
                            )}
                          {a && actions[status] && (
                            <button
                              className="primary"
                              onClick={() => act(actions[status][0])}
                            >
                              {actions[status][1]}
                            </button>
                          )}
                          {a && status === "ASSIGNED" && (
                            <button
                              className="danger"
                              onClick={() => {
                                if (
                                  !live ||
                                  confirm(
                                    "Reject this assignment as the volunteer?",
                                  )
                                )
                                  act("reject");
                              }}
                            >
                              {live ? "Reject assignment" : "Simulate decline"}
                            </button>
                          )}
                          {status === "AVAILABLE" &&
                            options?.map((p, i) => (
                              <button key={i} onClick={() => act("assign", p)}>
                                Assign · {volunteer(p.volunteerId)} →{" "}
                                {ngo(p.ngoId)}
                              </button>
                            ))}
                          {options?.length === 0 && (
                            <small>No eligible matches found.</small>
                          )}
                        </fieldset>
                      </div>
                      {s.assignments
                        .filter((x) => x.donationId === d.id)
                        .map((x) => (
                          <p key={x.id}>
                            {x.recoveryOfAssignmentId
                              ? "↳ Recovery"
                              : "Assignment"}{" "}
                            · {volunteer(x.volunteerId)} · {title(x.status)}
                          </p>
                        ))}
                    </section>
                  )}
                </div>
              </div>
            )}
          </>
        )}
        <footer>
          {tab === 2
            ? "Source · FeastRelay benchmark exports"
            : live
              ? "API mode · Changes write to your server · Refreshes every 15 seconds"
              : "Demo data · Local scripted matching and recovery · Reset clears changes"}
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
