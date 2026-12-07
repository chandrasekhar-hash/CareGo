# CareGo Healthcare Platform

CareGo is a comprehensive healthcare platform helping international patients organize medical records, compare treatment costs and hospital estimates in India, and coordinate care from travel planning through follow-up.

## Project Structure

- `frontend/` - React 19 + Vite + Tailwind CSS v4 Single Page Application
  - `frontend/src/main.tsx` - React entrypoint; mounts `App.tsx`
  - `frontend/src/App.tsx` - Primary application router and UI pages
  - `frontend/src/index.css` - Global CSS styling and Tailwind CSS v4 design tokens
  - `frontend/src/components/` - Reusable UI components
  - `frontend/src/data/` - Mock data and models
  - `frontend/index.html` - HTML shell
  - `frontend/package.json` - Frontend dependencies and scripts
  - `frontend/vite.config.ts` - Vite configuration with Tailwind CSS v4 & React plugin

## Development

To start the frontend development server:

```bash
cd frontend
pnpm install # or npm install
pnpm dev     # or npm run dev
```

Or from the root directory:

```bash
npm run dev
```

## Dependencies & Tech Stack

- **Runtime**: React 19 & React DOM 19
- **Routing**: React Router DOM v7
- **Animations**: Motion (Framer Motion v14)
- **Icons**: Lucide React
- **Charts**: Recharts
- **Styling**: Tailwind CSS v4 with `@tailwindcss/vite`
- **Build Tool**: Vite 8 & TypeScript 5.7
