# FeastRelay Rescue Workflow

FeastRelay coordinates surplus food donations between donors,
volunteers and receiving NGOs.

## Running the demonstration

Install the project dependencies from the repository root.

```bash
npm ci
```

Execute the complete simulated rescue workflow.

```bash
npm run demo:rescue
```

The demonstration uses an isolated in-memory application
and a simulated clock. No external cloud credentials are
required.

## Rescue lifecycle

1. Register a surplus food donation.
2. Approve the donation for matching.
3. Register volunteers and receiving NGOs.
4. Evaluate volunteer and NGO eligibility.
5. Estimate travel duration and deadline risk.
6. Rank feasible rescue plans.
7. Reserve resources atomically.
8. Record volunteer acceptance.
9. Confirm food pickup.
10. Begin transportation.
11. Handle simulated transportation disruption.
12. Confirm recovery.
13. Record successful delivery.
14. Calculate delivery performance.

## Core engineering features

- Geographical distance calculation using the Haversine formula.
- Configurable vehicle speed and road distance estimation.
- Adaptive deadline buffers and heuristic risk assessment.
- Explainable multi-criteria candidate scoring.
- Streaming Top-K selection using a bounded binary heap.
- Conditional assignment transitions.
- Atomic in-memory resource reservation.
- Optimistic concurrency control.
- Idempotent assignment creation.
- Compensating resource release.
- Assignment audit history.
- Predicted versus actual delivery performance.

## Resource consistency

Each successful assignment reserves one donation,
one volunteer and the required NGO capacity.

Successful delivery transfers the assigned quantity
from reserved capacity into received quantity.

Pre-pickup cancellation releases the corresponding
reservation.

Post-pickup exceptions preserve resource ownership
until recovery is confirmed.

## Verification

```bash
npm run typecheck --workspace=@feast-relay/backend

npm run typecheck:test --workspace=@feast-relay/backend

npm run build

npm test
```

## Current limitations

- Data is stored in memory and is lost on restart.
- Transaction isolation is limited to a single Node.js process.
- Full database snapshots introduce transaction overhead.
- Travel times use configurable simulation assumptions.
- Risk scores are heuristic and have not been calibrated
  against historical delivery data.
- Transportation recovery requires coordinator confirmation.
- Automatic reassignment is under development.
- Authentication and authorization are pending.
- Demonstration outcomes use synthetic data and do not
  represent verified real-world food rescues.