# Poker Performance Testing

TypeScript + [k6](https://k6.io/) load tests with a configurable loading profile.

## Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- [k6](https://k6.io/docs/get-started/installation/) installed

## Setup

```bash
npm install
```

## Run tests

**TypeScript (k6 v0.52+):**

```bash
npm test
```

**Compiled JS (any k6 version):**

```bash
npm run test:compiled
```

**Custom base URL:**

```bash
BASE_URL=https://your-poker-api.example.com npm test
```

**FPS Poker (from casino-performance-testing):**

```bash
FPS_API=https://fps.prf.use1.casino.fndlint.net USER_ID=... SESSION_TOKEN=... npm run test:poker
```

Without `SESSION_TOKEN`, only the get_balance step runs. See `scenario.json` (poker scenario) and `src/poker/`.

## Loading profile

Default stages in `src/load.ts`:

| Phase     | Duration | VUs |
|----------|----------|-----|
| Ramp-up  | 30s      | 0 → 10 |
| Sustain  | 1m       | 10 |
| Ramp-up  | 20s      | 10 → 30 |
| Sustain  | 1m       | 30 |
| Ramp-down| 30s      | 30 → 0 |

Edit `src/load.ts` to change stages, thresholds, or the scenario.

## Scripts

- `npm run typecheck` – Type-check only
- `npm run build` – Compile TypeScript to `dist/load.js`
- `npm test` – Run k6 with TypeScript (generic load)
- `npm run test:poker` – Run FPS poker load (get_balance, credit_funds, buyin/leave, tournament flow)
- `npm run test:compiled` – Build then run k6 on compiled JS
- `npm run build:poker` – Compile poker load to `dist/fps-poker-load.js`
