# FeastRelay dispatch

Use Node 26 in the project root. Run npm install, npm test --workspace=frontend, npm run build --workspace=frontend and npm run build --workspace=backend. Run npm run test:api --workspace=frontend to exercise a private temporary instance of the built Express app with fresh in-memory data. This test uses a loopback port chosen by the OS and leaves any existing server alone.

## Rehearsal

In one terminal run AUTO_RECOVERY_ON_REJECTION=true AUTO_RECOVERY_ON_CANCELLATION=true npm run dev:backend. In another run npm run dev:frontend. Visit the local URL printed by Vite. Vite proxies /api to http://localhost:3000. Set API_TARGET before starting Vite to override it. Requests are same-origin in the browser. In deployment configure a corresponding reverse proxy.

- Demo mode runs a simplified, scripted flow in browser memory. Reset restores it.
- Backend API mode sends writes to Express. Use only synthetic data on a private development server. The backend has no authentication and its records disappear on restart.
- On an empty development API use Load sample rescue once. It creates partners and an approved donation through sequential requests. The initial emptiness check is not a transaction. Avoid concurrent setup. A network interruption can leave partial data. Inspect Network before retrying.
- Find matches, expand a recommendation and assign the first preferred plan. Reject the assignment before its acceptance deadline. If automatic recovery is disabled, choose Request recovery. Check that the replacement volunteer differs. Accept, confirm pickup, start transit and mark delivered.
- Network shows available volunteers and NGO capacity. After delivery the sample NGO should show 180 received and zero reserved. Recovery activity counts meals delivered after reassignment. Only a paired baseline experiment measures incremental benefit.
- The backend refreshes every 15 seconds and after actions. If a request times out, verify the resulting state before repeating a write. Check the browser Network tab for /api/v1 requests if the server appears disconnected.
- Benchmarks are fixed synthetic simulation results from December 19, 2026. They do not change with the live server.

## Map

The street layer uses Leaflet and OpenStreetMap tiles for interactive online viewing. Attribution stays visible. Tile requests reveal the visible area to the tile service. Do not use private locations. See https://operations.osmfoundation.org/policies/tiles/ before deployment. Use Diagram if offline. Lines indicate assignment stop order. Travel times come from the backend distance and speed estimates. No live GPS or road navigation is provided.
