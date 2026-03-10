# PawSoul NextG

PawSoul NextG is a pet health management platform with:
- Frontend web/mobile-style app (React + Vite)
- Backend API (Node.js + Express + SQLite + MQTT)
- UAT deployment assets (Docker Compose)

## Repository structure

```text
.
├── backend/                     # API server and services
├── components/                  # Frontend shared UI components
├── screens/                     # Frontend screens
├── docker-compose.uat.yml       # UAT end-to-end stack
├── Dockerfile.web               # Frontend container build
├── DEPLOYMENT_EXECUTION_GUIDE.md
└── START_DEPLOYMENT.md
```

## Local development

### Frontend

```bash
npm install
# Optional: set VITE_API_BASE_URL for local development
# echo "VITE_API_BASE_URL=http://localhost:3001" > .env.local
npm run dev
```

### Backend

```bash
cd backend
npm install
npm run dev
```

Backend health endpoint: `http://localhost:3001/health`
Frontend auth screens now call backend `/api/auth/*` endpoints.

## UAT deployment (recommended path)

Use:
- [START_DEPLOYMENT.md](/Users/alextsang/Documents/IOS/pawsoulNextg/START_DEPLOYMENT.md)
- [DEPLOYMENT_EXECUTION_GUIDE.md](/Users/alextsang/Documents/IOS/pawsoulNextg/DEPLOYMENT_EXECUTION_GUIDE.md)

Quick commands:

```bash
cp backend/.env.uat.example backend/.env.uat
# Fill secrets in backend/.env.uat
cp .env.uat.example .env.local

docker run --rm -it \
  -v "$PWD/deploy/mosquitto:/mosquitto/config" \
  eclipse-mosquitto:2 \
  mosquitto_passwd -c /mosquitto/config/password.txt pawsoul_uat

docker compose -f docker-compose.uat.yml build
docker compose -f docker-compose.uat.yml up -d
```

Or with npm scripts:

```bash
npm run uat:build
npm run uat:up
```

## Current status notes

- Backend TypeScript build is expected to pass (`cd backend && npm run build`).
- Full backend test suite includes environment-dependent tests (socket/timeout constraints may fail in restricted environments).
- Frontend includes prototype flows; some screens are UI-first and not fully wired to backend APIs yet.
