# FeastRelay operations dashboard
Use Node 26 and npm from the monorepo root. Run npm install, npm test --workspace=frontend, npm run build --workspace=frontend and npm run dev:frontend.

## Demo
Choose Saffron Banquets, simulate a decline, accept the replacement, confirm pickup, start transit and mark delivered. Inspect Network for capacity changes. Reset restores fixtures. The demo selects the first eligible replacement at the same NGO. It does not execute the backend ranking algorithm. The diagram uses approximate coordinates and decorative streets. Benchmarks are fixed results from the six December 19 synthetic reports.

## Local backend
Run npm run dev:backend separately and select Backend API. Set API_TARGET before launching Vite if Express is elsewhere. Only use a local development server with synthetic data. This client has no authentication. For deployment configure a same-origin /api reverse proxy and authentication separately.
The adapter expects /api/v1/{donations,volunteers,ngos,assignments} with arrays in data. Registration for volunteers and NGOs is outside this UI. Use existing backend fixtures or register partners via your API. An empty server displays an empty queue. Create a donation, approve, request matches, select a plan, then check the assignment. The server controls eligibility, time windows, version conflicts and recovery. API mode writes real records. If a request times out refresh before retrying. The map plots coordinates and straight lines, without road routing. The app refreshes every 15 seconds.
