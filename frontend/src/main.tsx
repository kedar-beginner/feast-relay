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
  matchReport,
  time,
  type State,
  type Plan,
} from "./model";
import { Geo } from "./Geo";
import {
  PartnerForm,
  VolunteerControls,
  Timeline,
  LiveReport,
  type Save,
} from "./Operations";
import { type Area, areas,offset,seedScenario, recoveryMessage, assignmentBody } from "./scenario";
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
  EXCEPTION: ["resume-transit", "Resume transit"],
};
const title = (s: string) => s.replaceAll("_", " ").toLowerCase();
function nearby(area:Area){
 const data=demo()
 data.ngos[1].name="Community Food Bank"
 data.donations[3].donorName="Central Market"
 data.donations.forEach((x,i)=>x.pickupAddress=area.label+" · Sample pickup "+(i+1))
 for(const p of [...data.donations,...data.volunteers,...data.ngos])Object.assign(p,offset(area,p.latitude-19.061,(p.longitude-72.844)*.945))
 return data
}
function AreaPicker({area,change,disabled}:{area:Area;change:(a:Area)=>void;disabled:boolean}){
 const [lat,L]=useState(String(area.lat)),[lon,G]=useState(String(area.lon)),[notice,N]=useState('')
 function fill(a:Area){L(String(a.lat));G(String(a.lon));N(a.label)}
 return <details className="panel" style={{marginBottom:12}}><summary>Sample location · {area.label} ({area.lat.toFixed(3)}, {area.lon.toFixed(3)})</summary>
 <p>Use a preset or enter coordinates. Changing the location resets the browser demo. Existing API records stay unchanged.</p>
 <fieldset disabled={disabled}>{areas.map(a=><button key={a.label} onClick={()=>{fill(a);change(a)}}>{a.label}</button>)}</fieldset>
 <form onSubmit={e=>{e.preventDefault();change({label:'Custom area',lat:Number(lat),lon:Number(lon)})}}>
 <fieldset disabled={disabled} style={{marginTop:12}}><label>Latitude<input required type="number" step="any" min="-84" max="84" value={lat} onChange={e=>L(e.target.value)}/></label>
 <label>Longitude<input required type="number" step="any" min="-180" max="180" value={lon} onChange={e=>G(e.target.value)}/></label>
 <button type="button" onClick={()=>{if(!navigator.geolocation)return N("Location unavailable. Enter coordinates.");N("Waiting for permission…");navigator.geolocation.getCurrentPosition(({coords})=>{L(coords.latitude.toFixed(2));G(coords.longitude.toFixed(2));N("Rounded location ready. Click Apply coordinates.")},()=>N("Location unavailable. Use a preset or coordinates."),{timeout:8000})}}>Use approximate location</button>
 <button className="primary">Apply coordinates</button></fieldset><small>{notice} · Online maps request tiles for the viewed area. Use synthetic coordinates for public demos.</small></form></details>
}
function App() {
 const [area,place]=useState(areas[0])
  const [live, mode] = useState(false),
    [tab, show] = useState(0),
    [s, set] = useState<State>(()=>nearby(area)),
    [id, select] = useState("d0"),
    [q, search] = useState(""),
    [msg, say] = useState(""),
    [busy, lock] = useState(false),
    [options, offer] = useState<Plan[] | null>(null),
    [form, open] = useState(false),
    [error, fail] = useState(""),
    [stamp, tick] = useState("");
  const [report, describe] =
    useState<Awaited<ReturnType<typeof matchReport>>>();
  const [formKey, bump] = useState(0);
  const [now, clock] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => clock(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const save: Save = (path, data, method = "PATCH") => {
    run(async () => {
      await api(path, method, data);
      if (method === "POST") bump((x) => x + 1);
      offer(null);
      describe(undefined);
      say(method === "POST" ? "Partner registered." : "Partner updated.");
    });
  };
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
    describe(undefined);
    say("");
  }
  function reset(next: boolean) {
    revision.current++;
    mode(next);
    set(next ? empty : nearby(area));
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
        tick(new Date().toISOString());
      }
    } catch (e) {
      if (rev === revision.current)
        fail(String(e) + " Displayed records may be stale.");
    }
  }
  useEffect(() => {
    if (!live || busy) return;
    if (!stamp) refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      clearInterval(timer);
      revision.current++;
    };
  }, [live, busy]);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    revision.current++;
    lock(true);
    say("");
    try {
      await task();
    } catch (e) {
      say("Error · " + (e instanceof Error ? e.message : String(e)));
    } finally {
      if (live) await refresh();
      lock(false);
    }
  }
  async function act(action: string, p?: Plan) {
    await run(async () => {
      if (action === "plans") {
        if (live) {
          const r = await matchReport(d.id);
          describe(r);
          offer(r.recommendations);
        } else offer(plans(s, d).slice(0, 5));
        return;
      }
      if (live) {
        const root = "assignments/" + encodeURIComponent(a?.id ?? "") + "/";
        let message = "Request completed.";
        if (action === "approve" || action === "reject-donation")
          await api(
            "donations/" +
              encodeURIComponent(d.id) +
              (action === "approve" ? "/approve" : "/reject"),
            "PATCH",
          );
        else if (action === "assign" && p)
          await api("assignments", "POST", assignmentBody(d.id, p));
        else if (action === "recover")
          message = recoveryMessage(
            await api(root + "recover", "POST", {}),
            volunteer,
          );
        else {
          const reasons: Record<string, string> = {
            reject: "VOLUNTEER_DECLINED",
            cancel: "VEHICLE_BREAKDOWN",
            "report-exception": "TRAFFIC_DISRUPTION",
          };
          const result = await api(root + action, "PATCH", {
            expectedVersion: a.version,
            ...(reasons[action] ? { reasonCode: reasons[action] } : {}),
          });
          message = result.recovery
            ? recoveryMessage(result.recovery, volunteer)
            : ["reject", "cancel"].includes(action)
              ? "Assignment released. Use Request recovery to search for a replacement."
              : "Assignment updated.";
        }
        say(message);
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
      describe(undefined);
    });
  }
  const due = !!(
    live &&
    a?.status === "ASSIGNED" &&
    a.acceptanceDeadline &&
    Date.parse(a.acceptanceDeadline) <= now
  );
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
                disabled={busy}
                key={l}
                className={tab === i ? "on" : ""}
                onClick={() => {
                  show(i);
                  say("");
                }}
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
                        ? "Synced " + new Date(stamp).toLocaleTimeString()
                        : "Connecting")
                  : area.label+" · Interactive demo"}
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
                  disabled={busy || (live && (!stamp || !!error))}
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
        {tab===0&&(!live||(stamp&&!error&&Object.values(s).every(rows=>!rows.length)))&&<AreaPicker area={area} disabled={busy} change={x=>{place(x);open(false);if(!live){set(nearby(x));choose("d0");search("")}}}/>}
        {busy && (
          <div className="pending" role="status">
            Updating records…
          </div>
        )}
        {error && tab !== 2 && <p role="alert">{error}</p>}
        {msg && !busy && tab !== 2 && (
          <p role={msg.startsWith("Error") ? "alert" : "status"}>{msg}</p>
        )}
        {live &&
          tab === 0 &&
          stamp &&
          !error &&
          Object.values(s).every((rows) => !rows.length) && (
            <div className="panel starter line">
              <div>
                <h2>Try a 180-meal rescue</h2>
                <p>
                  Add three volunteers, two NGOs and an approved pickup to this
                  empty API.
                </p>
              </div>
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Create six synthetic records on this development server?",
                    )
                  )
                    run(async () => {
                      const key = await seedScenario(area);
                      choose(key);
                      open(false);
                      search("");
                      say("Sample ready. Find matches and assign a volunteer.");
                    });
                }}
              >
                Load sample rescue
              </button>
            </div>
          )}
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
                  pickupAvailableAt: time(0),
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
              ["latitude", "Latitude", area.lat, -90, 90],
              ["longitude", "Longitude", area.lon, -180, 180],
              ["minutes", "Deadline in minutes", 90, 10, 1440],
            ].map(([k, l, value, min, max]) => (
              <label key={k}>
                {l}
                <input
                  required
                  name={String(k)}
                  type={value !== undefined ? "number" : "text"}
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
            <small>Ready for pickup now.</small>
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
            {live && stamp && !error && tab === 1 && (
              <LiveReport stamp={stamp} />
            )}
            {tab === 1 && live && (
              <PartnerForm
                key={formKey}
                save={save}
                disabled={busy || !!error || !stamp}
              />
            )}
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
                      {live && (
                        <VolunteerControls
                          v={v}
                          save={save}
                          disabled={busy || !!error}
                        />
                      )}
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
                      {live && (
                        <div className="controls">
                          <button
                            disabled={
                              busy ||
                              !!error ||
                              (n.status === "ACTIVE" && n.reservedCapacity > 0)
                            }
                            onClick={() =>
                              save("ngos/" + n.id + "/status", {
                                status:
                                  n.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                              })
                            }
                          >
                            {n.status === "ACTIVE" ? "Deactivate" : "Activate"}
                          </button>
                          {n.status === "ACTIVE" && n.reservedCapacity > 0 && (
                            <small> Reserved meals pending</small>
                          )}
                        </div>
                      )}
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
                        {!["DELIVERED", "REJECTED", "EXPIRED"].includes(
                          x.status,
                        ) &&
                          Date.parse(x.deliveryDeadline) - now <= 1800000 && (
                            <strong className="urgent">
                              {Date.parse(x.deliveryDeadline) <= now
                                ? "Deadline passed"
                                : Math.ceil(
                                    (Date.parse(x.deliveryDeadline) - now) /
                                      60000,
                                  ) + " min left"}
                            </strong>
                          )}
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
                <div className="rightside">
                  <section className="panel geo">
                    <div className="line">
                      <h2>Dispatch map</h2>
                      <div className="legend">
                        <span>● Pickup</span>
                        <strong>● Volunteer</strong>
                        <b>■ NGO</b>
                      </div>
                    </div>
                    <Geo
                      s={s}
                      d={d}
                      demo={false}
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
                      {a?.decision && (
                        <p>
                          Score {a.decision.matchingScore.toFixed(1)} ·{" "}
                          {title(a.decision.riskLevel)} risk ·{" "}
                          {a.decision.estimatedDurationMinutes.toFixed(1)} min
                          estimate ·{" "}
                          {a.decision.deadlineSlackMinutes.toFixed(1)} min
                          buffer
                        </p>
                      )}
                      {a?.acceptanceDeadline && a.status === "ASSIGNED" && (
                        <p>
                          Accept by{" "}
                          {new Date(a.acceptanceDeadline).toLocaleTimeString()}
                        </p>
                      )}
                      {a && status !== "AVAILABLE" && (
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
                          {live && status === "PENDING_APPROVAL" && (
                            <button
                              className="danger"
                              onClick={() =>
                                confirm("Reject donation?") &&
                                act("reject-donation")
                              }
                            >
                              Reject donation
                            </button>
                          )}
                          {live && status === "ACCEPTED" && (
                            <button
                              className="danger"
                              onClick={() =>
                                confirm("Cancel for a vehicle breakdown?") &&
                                act("cancel")
                              }
                            >
                              Vehicle breakdown
                            </button>
                          )}
                          {live &&
                            ["PICKED_UP", "IN_TRANSIT"].includes(status) && (
                              <button
                                className="danger"
                                onClick={() =>
                                  confirm("Record a traffic disruption?") &&
                                  act("report-exception")
                                }
                              >
                                Report traffic delay
                              </button>
                            )}
                          {due && (
                            <button
                              onClick={() =>
                                confirm(
                                  "Process all overdue assignments on the server?",
                                ) &&
                                run(async () => {
                                  const r = await api(
                                    "assignments/process-timeouts",
                                    "POST",
                                    {},
                                  );
                                  say(
                                    "Processed " +
                                      r.processedCount +
                                      " timeouts.",
                                  );
                                })
                              }
                            >
                              Process overdue assignments
                            </button>
                          )}
                          {a && !due && actions[status] && (
                            <button
                              className="primary"
                              onClick={() => act(actions[status][0])}
                            >
                              {actions[status][1]}
                            </button>
                          )}
                          {a && !due && status === "ASSIGNED" && (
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
                          {status === "AVAILABLE" && report && (
                            <div className="report">
                              <b>{report.message}</b>
                              {report.matchingSummary && (
                                <p>
                                  {report.matchingSummary.evaluatedCombinations}{" "}
                                  plans evaluated ·{" "}
                                  {report.matchingSummary.feasibleCombinations}{" "}
                                  feasible
                                </p>
                              )}
                              {report.rejectionSummary?.map((r) => (
                                <small key={r.message}>
                                  {r.count} × {r.message}{" "}
                                </small>
                              ))}
                            </div>
                          )}
                          {status === "AVAILABLE" &&
                            options?.map((p, i) => (
                              <div
                                className="choice"
                                key={p.volunteerId + p.ngoId}
                              >
                                <div className="line">
                                  <b>
                                    #{i + 1} · {volunteer(p.volunteerId)} →{" "}
                                    {ngo(p.ngoId)}
                                  </b>
                                  {p.score != null && (
                                    <strong>Score {p.score}</strong>
                                  )}
                                </div>
                                {p.tier && (
                                  <p>
                                    {p.tier} · {p.riskLevel} risk ·{" "}
                                    {p.estimatedRoadDistanceKm} km est. ·{" "}
                                    {p.estimatedDurationMinutes} min ·{" "}
                                    {p.slackMinutes} min slack
                                  </p>
                                )}
                                {p.explanation && (
                                  <details>
                                    <summary>Why this match?</summary>
                                    {p.explanation.map((x) => (
                                      <p key={x}>{x}</p>
                                    ))}
                                  </details>
                                )}
                                <button
                                  disabled={p.tier === "FALLBACK"}
                                  onClick={() => act("assign", p)}
                                >
                                  {p.tier === "FALLBACK"
                                    ? "Review required"
                                    : "Assign " + volunteer(p.volunteerId)}
                                </button>
                              </div>
                            ))}
                          {options?.length === 0 && (
                            <small>No eligible matches found.</small>
                          )}
                        </fieldset>
                      </div>
                      <Timeline s={s} id={d.id} />
                    </section>
                  )}
                </div>
              </div>
            )}
            {live && stamp && !error && tab === 0 && (
              <LiveReport stamp={stamp} />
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
