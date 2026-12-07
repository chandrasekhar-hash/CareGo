# CareGo Healthcare Platform

A healthcare coordination platform designed to assist international patients in exploring treatment pathways, comparing published healthcare costs, reviewing public hospital profiles, and managing care journeys in India.

## Folder Structure

```
CareGo Healthcare Platform/
├── frontend/             # React 19 + Vite + Tailwind CSS v4 application
│   ├── public/           # Static assets and favicons
│   ├── src/
│   │   ├── components/   # UI components & CostComparisonWidget
│   │   ├── content/      # Legal & policy notices
│   │   ├── data/         # Treatments, hospitals, static benchmarks, demo records
│   │   ├── pages/        # Treatments & Treatment Detail pages
│   │   ├── App.tsx       # Routes and application views
│   │   └── index.css     # Tailwind v4 styles & CareGo tokens
│   └── vite.config.ts    # Vite configuration + /api proxy to backend
├── backend/              # Node + Express + Zod API for xAI Grok cost research
│   ├── src/
│   │   ├── config.ts     # Environment configuration
│   │   ├── schemas.ts    # Request & validated response Zod schemas
│   │   ├── prompt.ts     # CareGo Grok research prompt & privacy rules
│   │   ├── cache.ts      # 24h research cache
│   │   ├── rateLimit.ts  # Sliding-window rate limiter
│   │   ├── xaiClient.ts  # xAI Responses API (/v1/responses + web_search) client
│   │   └── server.ts     # Express server exposing /api/cost-comparison/research
│   ├── tests/            # Automated backend tests
│   └── .env.example      # Required backend environment variable template
└── README.md
```

## Getting Started

### 1. Configure Backend Environment Variables

Copy `backend/.env.example` to `backend/.env` and set a valid xAI API key (`xai-...` from https://console.x.ai):

```bash
cp backend/.env.example backend/.env
```

Required variables in `backend/.env`:
- `XAI_API_KEY` — Server-side xAI API key (never place in `frontend/` or `VITE_` variables)
- `XAI_MODEL` — Active xAI model identifier (default: `grok-4.7`)
- `XAI_BASE_URL` — xAI API base URL (default: `https://api.x.ai/v1`)
- `PORT` — Backend port (default: `8787`)
- `CACHE_TTL_HOURS` — Cache TTL in hours (default: `24`)

### 2. Install & Run

```bash
# Backend
cd backend
pnpm install
pnpm dev

# Frontend (in another terminal)
cd frontend
pnpm install
pnpm dev
```

Vite automatically proxies `/api/*` requests to `http://localhost:8787`.

### 3. Run Tests & Production Build

```bash
npm run test:backend
npm run build
```
