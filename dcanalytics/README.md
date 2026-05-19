# DCAnalytics

DCAnalytics is a fullstack pet project for monitoring and analytics of data center engineering infrastructure. The backend receives telemetry, stores it in PostgreSQL, evaluates thresholds, creates alerts, and runs a TypeScript sensor simulator. The frontend shows an engineering dashboard with KPI cards, Apache ECharts graphs, a rack heatmap, active alerts, and simulation controls.

## Stack

- Backend: Node.js, TypeScript, NestJS
- Frontend: Vue 3, TypeScript, Vite
- Realtime model: HTTP polling every 15 seconds, no WebSocket, Socket.IO, or SignalR
- Database: PostgreSQL via Docker Compose
- ORM: Prisma
- Charts: Apache ECharts
- Styling: plain CSS

## Project Structure

```text
dcanalytics/
  backend/
  frontend/
  docker-compose.yml
  README.md
```

## Run Locally

Start PostgreSQL:

```bash
docker compose up -d
```

Install and prepare backend:

```bash
cd backend
npm install
npm run prisma:migrate
npm run seed
npm run start:dev
```

Install and run frontend in another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the dashboard at `http://localhost:5173`. The Vite dev server proxies `/api` to `http://localhost:3000`.

## Seed Data

The seed creates:

- `Rack-01` ... `Rack-12`
- `UPS-01`
- `CoolingUnit-01`
- `PowerUnit-01`
- Sensors and thresholds for racks, UPS, cooling, and power devices
- A default simulation state with a 15 second telemetry interval

## API

Telemetry:

- `POST /api/telemetry`
- `GET /api/telemetry/history?deviceId=rack-03&sensorType=Temperature&period=1h`

Dashboard:

- `GET /api/dashboard/summary`
- `GET /api/dashboard/racks`

Alerts:

- `GET /api/alerts/active`
- `POST /api/alerts/:id/resolve`

Simulation:

- `GET /api/simulation/status`
- `POST /api/simulation/start`
- `POST /api/simulation/stop`
- `POST /api/simulation/reset`
- `POST /api/simulation/scenarios/overheat-rack` with `{ "rackId": "rack-03" }`
- `POST /api/simulation/scenarios/cooling-failure`
- `POST /api/simulation/scenarios/power-drop`
- `POST /api/simulation/scenarios/high-humidity`
- `POST /api/simulation/scenarios/sensor-offline` with `{ "rackId": "rack-07" }`

## Polling

The frontend does not use WebSocket or similar realtime transports. Every 15 seconds it requests:

- `/api/dashboard/summary`
- `/api/dashboard/racks`
- `/api/alerts/active`
- `/api/simulation/status`
- `/api/telemetry/history` for Rack-03 temperature, power usage, and humidity charts

The Refresh button triggers the same data load manually.

## Simulation Scenarios

- Overheat Rack: Rack-03 heats through warning and critical thresholds.
- Cooling Failure: CoolingUnit-01 fails and several racks heat up.
- Power Drop: PowerUnit-01 voltage drops and UPS battery charge decreases.
- High Humidity: Rack humidity rises above warning and critical thresholds.
- Sensor Offline: Rack-07 stops sending telemetry; after more than 30 seconds it becomes Offline.
- Reset to Normal: resolves active alerts, clears the scenario, returns devices to Normal, and keeps simulation running if it was running before reset.

## Interview Demo Script

1. Start PostgreSQL with `docker compose up -d`.
2. Start backend with `npm run start:dev`.
3. Start frontend with `npm run dev`.
4. Open `http://localhost:5173`.
5. Click Start Simulation.
6. Wait for polling or click Refresh.
7. Confirm KPI cards, charts, and heatmap update with generated telemetry.
8. Click Overheat Rack-03.
9. After a few refresh cycles, check that Rack-03 temperature rises, Rack-03 becomes Warning/Critical, the temperature chart changes, and an alert appears.
10. Click Reset to Normal.

## Notes

Telemetry processing is centralized in `TelemetryProcessingService`, so simulator-generated data and external `POST /api/telemetry` requests follow the same persistence, threshold, alert, and device-status logic.
