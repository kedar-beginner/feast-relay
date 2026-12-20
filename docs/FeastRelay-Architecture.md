# FeastRelay on AWS

FeastRelay coordinates time-sensitive food pickups. A dispatcher reviews a donation, chooses a feasible volunteer and NGO, and tracks the rescue through delivery. If a volunteer declines, recovery can select a replacement while preserving the meal reservation.

## Runtime in Sydney

The deployment runs on one Ubuntu x86-64 t3.micro in ap-southeast-2. The diagram describes the service observed during the DynamoDB cutover. Public demo data and the shared API dataset have different lifetimes.

```mermaid
flowchart TD
  B[Browser] -->|HTTPS| N
  B -->|Map tiles| O[OpenStreetMap]
  subgraph AWS["AWS • Sydney"]
    subgraph EC2["EC2 • Ubuntu"]
      N[Nginx and TLS] -->|Static assets| F[React and Vite build]
      N -->|Authenticated API| E[Express on loopback 3080]
      S[Timeout scheduler] --> C[Storage coordinator]
      E --> C
      C --> M[Matching, dispatch and recovery]
      M --> C
    end
    I[EC2 IAM role] -.->|Temporary credentials| C
    C -->|Consistent reads and conditional writes| D[DynamoDB]
  end
```

**Demo mode** uses browser-side sample data. **Backend API** connects to the shared service behind Nginx Basic authentication. Each browser loads map tiles independently. Grid and diagram views remain available if tiles fail. Lines show stop order and straight-line distances. The map provides no turn-by-turn routing.

## A write through the service

1. Nginx terminates HTTPS. Port 80 redirects to HTTPS. Nginx challenges requests to the protected API. The internal health endpoint is restricted externally.
2. Express validates the request. Matching considers location, deadline feasibility and partner availability. Dispatch updates related records as one operation.
3. The coordinator serializes local requests and scheduled work. It checks the persisted revision and reloads the namespace when its cache is stale.
4. A DynamoDB transaction writes changed rows and conditionally advances the revision. On an unconfirmed commit, the coordinator invalidates the cache. Refresh before retrying a write.
5. The next process loads stored state before accepting requests. A successful health response alone cannot establish that a new donation persisted. Compare the API against the database using the review script.

| DynamoDB attribute | Meaning |
|---|---|
| Table | FeastRelay-Production |
| PK | FEAST#v1#production |
| SK | Collection and ID, event key or !revision |
| body | JSON-encoded record |
| rev | Version on the !revision metadata row |

The original import contained one donation, three volunteers, two NGOs and two assignments. All eight matched after two service starts at revision 1. The old recovery report was archived separately. Raw historical recovery events and idempotency keys were unavailable at migration. These counts describe that moment only.

## Release path introduced by this PR

```mermaid
flowchart TD
  P[Pull request] --> T[Build, tests and isolated smoke test]
  G[Reviewed main commit] --> T
  T -->|Successful main build only| A[Seven-day GitHub artifact]
  A -->|Operator selects current main| W[WSL release command]
  W -->|Pinned SSH host| R[New EC2 release directory]
  R --> Q[Read check on port 3081]
  Q -->|Pass| L[Switch current and restart systemd]
  L --> H[Check API and Nginx index]
  H -->|Failure| U[Restore previous code and index]
  H -->|Pass| V[Verify public HTTPS from WSL]
```

GitHub has no AWS deploy credentials in this design. The operator initiates production promotion from WSL. S3 previously transferred a private release archive during provisioning. It is outside the serving path. Certbot renews the IP certificate. Keep the SSH host, IP certificate and public URL consistent after any IP change.

## Capacity and limitations

A single host is a single point of failure. Deployments briefly restart the API. The scheduler and API share the same process. One DynamoDB partition, full-state comparison and serialized writes suit a small synthetic demo. The coordinator allows 99 changed rows plus the revision per transaction. Split large workloads before scaling. Shared judge access does not provide individual authorization or audit identities. Use synthetic records only.

CloudWatch alarms, dashboard and backup/PITR work are deferred. An SNS subscription alone does not monitor availability. The code rollback procedure leaves DynamoDB contents unchanged.

[Deployment runbook](FeastRelay-Release.md) · [Security and cost review](FeastRelay-Review.md)
