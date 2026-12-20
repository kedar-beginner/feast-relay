# FeastRelay
**When a volunteer declines, who can still get the food there on time?**

[Try the live demo](https://52.62.127.83/) · [AWS architecture](docs/FeastRelay-Architecture.md) · [Release workflow](docs/FeastRelay-Release.md) · [Security review](docs/FeastRelay-Review.md)

A winter wedding in Mumbai has 180 meals left over. A community kitchen can take them. The volunteer assigned to collect them declines. A coordinator now needs another driver who can carry the food and meet the delivery deadline, without reserving another 180 places at the kitchen.

FeastRelay helps the coordinator make that decision, recover the pickup and track it through delivery. Built by **Kedar Kisan, IIT Guwahati**, for Winter Hacks 2026.

## Try a rescue in one minute

The public **Demo mode** uses synthetic data and simplified browser-side logic. No credentials are needed.

1. Open **Dispatch**, choose **Reset demo** and select **Saffron Banquets**. Scroll below the map and note the volunteer and receiving NGO.
2. Choose **Simulate decline**. Look for the replacement volunteer. Check **Network** to see the kitchen's reserved capacity.
3. Return to **Dispatch**. Choose **Accept pickup**, **Confirm pickup**, **Start transit** and **Mark delivered**. Check how the NGO's reserved and received quantities change.
4. Open **Benchmarks** to compare the same synthetic workloads with automatic recovery disabled and enabled.

The protected **Backend API** mode runs the full matching and recovery engine against shared records. Use the local steps below to try it without production credentials. All examples are synthetic. No meals claimed here were distributed in the field.

## How dispatch works

- **Check feasibility.** Evaluate volunteer and NGO combinations against availability, food type, carrying capacity, receiving capacity and timing.
- **Explain the choice.** The default score weights reliability at 45%, distance at 20%, duration at 15% and utilization at 20%. Inspect the estimated time, risk and remaining deadline buffer before assigning. The interface flags fallback plans for review.
- **Recover a failed pickup.** A pre-pickup decline can trigger reassignment. A replacement must satisfy the constraints. If no suitable alternative exists, the coordinator can see that intervention is needed. An in-transit disruption has a separate exception flow.
- **Keep records consistent.** The backend coordinates assignments, donation states, volunteer availability and NGO capacity. DynamoDB transactions check a shared revision so a stale writer cannot silently overwrite a newer dispatch.

## What the simulation found

The dashboard presents a fixed benchmark from 19 December 2026. Each pair uses the same generated workload for baseline and recovery. The metric is meals delivered on time divided by all meals offered in the simulated workload. The 35 pairs span six scenarios. Each row below reports a mean across seeds.

| Scenario | Pairs | Baseline | Recovery enabled | Change in percentage points |
|---|---:|---:|---:|---:|
| High disruption | 5 | 70.308% | 96.943% | +26.635 |
| Festive demand | 5 | 85.199% | 99.968% | +14.769 |
| Normal operations | 10 | 94.342% | 99.132% | +4.790 |
| No disruptions | 5 | 99.131% | 99.131% | 0.000 |
| Volunteer shortage | 5 | 47.994% | 47.718% | −0.277 |
| NGO capacity shortage | 5 | 47.607% | 47.588% | −0.020 |

Changes are rounded separately. The high-disruption scenario models 500 donations, 150 volunteers and 30 NGOs over four simulated hours with disruption probability set to 0.30. Reassignment helped most when pickups fell through and other volunteers were available. Shortage scenarios saw small declines. Adding partners is a separate operational problem.

## Run locally

Use Node.js 26 and npm from the monorepo root. Local storage defaults to memory. These commands do not require AWS credentials.

```bash
git clone https://github.com/kedar-beginner/feast-relay.git
cd feast-relay
npm ci
STORAGE_DRIVER=memory AUTO_RECOVERY_ON_REJECTION=true AUTO_RECOVERY_ON_CANCELLATION=true npm run dev:backend
```

In a second terminal in the same directory run `npm run dev:frontend`. Open [localhost:5173](http://localhost:5173/). Choose **Backend API** and load the sample rescue on an empty local server. Choose **Find matches**, inspect **Why this match?**, assign a preferred plan and choose **Reject assignment** before it times out. Follow the replacement through delivery. A local in-memory restart clears these records.

## Verify and reproduce

```bash
bash ops/check.sh
npm run benchmark -- --scenario highDisruption --runs 5 --seed 42 --export
```

For the remaining scenarios use `festive`, `noDisruption`, `volunteerShortage` and `ngoShortage` with the same flags. Use `normal` with 10 runs. The submission build passed 861 backend, 6 storage, 8 frontend and 1 API integration tests. The API test exercises seeding, matching, rejection, recovery, delivery and analytics.

## What runs on AWS

A single Ubuntu EC2 instance in Sydney serves the React/Vite dashboard over HTTPS through Nginx. The Express API listens on loopback. An EC2 IAM role supplies temporary credentials for DynamoDB. The backend loads state at startup and commits changed records with a revision check. During migration, all eight imported records matched after two service starts. S3 was used to transfer a release archive. GitHub Actions builds and tests the application, and the operator promotes a reviewed release from WSL.

**Limits.** This is a single-host prototype with a shared database partition. Estimates use a distance model and the map draws stop order. It does not provide live traffic navigation, verify food safety or model real-world outcomes. The operational dashboard uses synthetic data. See the [storage design](backend/DYNAMODB.md) for limits and [architecture](docs/FeastRelay-Architecture.md) for diagrams.

## Credits

React, Vite, TypeScript, Express, Zod, the AWS SDK for JavaScript and Leaflet are used under their respective licenses. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Dependencies are recorded in the workspace manifests and lockfile.

**AI assistance.** I used OpenAI ChatGPT and Codex for design discussions, code generation, debugging, test development, deployment scripts and documentation. The matching engine uses explicit rules and weighted scores.
