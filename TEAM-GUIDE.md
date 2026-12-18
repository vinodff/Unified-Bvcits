# Team guide — CampusBridge

Start here if you have just joined the project. The [README](README.md) explains what the
product does. This page explains how to get it running, where everything lives and how we
work together during HackWithAditya 2026.

## 1. Get it running

You need **Node.js 22 or newer** and **Git**.

```sh
git clone https://github.com/vinodff/Unified-Bvcits.git
cd Unified-Bvcits
npm ci
npm run dev
```

Open <http://localhost:3000/dashboard>. The demo works without any API keys.

Copy `.env.example` to `.env.local` only if you are connecting Supabase or another
service. **Never commit `.env.local`** — it is already in `.gitignore`.

## 2. How the code is organised

Everything you write goes inside `src/`, split into four parts:

| Folder | What goes here | Can import from |
|---|---|---|
| `src/app` | Pages, layouts and API routes (Next.js App Router) | everything below |
| `src/frontend` | React components, styles, browser-only hooks | `shared`, and `backend` only through `"use server"` actions |
| `src/backend` | Server-only logic: AI providers, database, auth, agents | `shared` |
| `src/shared` | Types, campus data and pure functions used by both sides | nothing else in `src` |

Keep to the **Can import from** column. It stops server secrets from reaching the browser
and keeps the pure logic easy to test. Import with the `@/` alias, for example
`import { agents } from "@/shared/bridge/catalog"`.

Tests sit next to the file they test (`score.ts` → `score.test.ts`). Browser tests are in
`tests/e2e/`.

## 3. Where each feature lives

| Feature | Screen (UI) | Logic | Routes / API | Owner |
|---|---|---|---|---|
| Dashboard and landing page | `src/frontend/components/bridge/` (`Dashboard.tsx`, `Landing.tsx`) | `src/shared/bridge/catalog.ts` | `src/app/(bridge)/dashboard`, `src/app/page.tsx` | |
| Circulars (draft → HOD approval → publish) | `src/frontend/components/bridge/circulars/` | `src/shared/bridge/circulars/workflow.ts` | — | |
| Opportunity Scout | `src/frontend/components/bridge/tools/` | `src/backend/opportunities/`, `src/shared/opportunities/`, `src/backend/bridge/tools/opportunities.ts` | `src/app/api/opportunities/`, `src/app/dashboard/opportunities/` | |
| Resume Coach | `src/frontend/components/bridge/tools/` | `src/shared/resume/`, `src/backend/resume/` | `src/app/dashboard/resume/` | |
| Campus Assistant (English / Telugu) | `src/frontend/components/bridge/assistant/` | `src/shared/campus-agent/` | `src/app/api/assistant/`, `src/app/api/speech/` | |
| Build an agent / My agents | `src/frontend/components/bridge/tools/AgentTools.tsx` | `src/shared/bridge/tools/model.ts`, `src/backend/bridge/tools/run.ts` | — | |
| Placement Prep | `src/frontend/components/placement/` | `src/backend/placement/`, `src/shared/placement/` | `src/app/placement-portal/`, `src/app/api/placement/` | |
| Campaign and Blog agents | `src/app/admin/marketing-studio/` | `src/backend/marketing/`, `src/shared/marketing/` | `src/app/api/marketing/`, `src/app/blog/` | |
| Login, roles and security | `src/frontend/auth/`, `src/frontend/components/auth/` | `src/backend/auth/`, `src/shared/auth/`, `src/proxy.ts` | `src/app/login/`, `supabase/migrations/` | |
| Results portal | `src/app/admin/results/` | `src/backend/results/`, `src/shared/results/` | `src/app/api/results/` | |
| Original BVCITS campus site | `src/frontend/components/` (`home`, `departments`, `layout`…) | `src/shared/data/` | `src/app/campus/`, `src/app/departments/` and the other pages | |
| Phase-2 CampusBridge app (R1–R5) | `src/frontend/components/campusbridge/` | `src/backend/campusbridge/`, `src/shared/campusbridge/` | `src/app/campusbridge/`, `src/app/api/cb/` — see [docs/CAMPUSBRIDGE.md](docs/CAMPUSBRIDGE.md) | |
| Tests and setup | — | `vitest.config.mts`, `playwright.config.ts` | `tests/e2e/` | |

Fill in the **Owner** column once the team agrees who does what.

## 4. Before you push

Run these from the project folder:

```sh
npm run typecheck   # TypeScript errors
npm test            # unit tests
npm run build       # production build
```

Run `npm run test:e2e` as well if you changed a screen. First-time setup:
`npx playwright install chromium`.

## 5. Git workflow during the hackathon

1. Run `git pull` before you start working.
2. Work on your own branch, for example `git checkout -b kiran/opportunity-scout`.
3. Commit small changes with clear messages, at least every three hours.
4. Every member commits before each mentor review. The judges check who wrote what.
5. Open a pull request into `main` and ask one teammate to review it.
6. Use synthetic sample data only. Never commit real student details, passwords or keys.
7. If an AI tool helped you write code, say so in the commit or pull request. You must be
   able to explain every line you commit.

## 6. Folders you can ignore

| Folder | Why it is there |
|---|---|
| `node_modules/` | Installed packages (`npm ci` creates it) |
| `.next/`, `.next-build/` | Build output, regenerated automatically |
| `tmp/` | Local screenshots and test output, not shared through Git |
| `.data/` | Local data written while the app runs |
| `scrape/` | Pages and images collected from the original BVCITS website |

## 7. More documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — how the agents and data flow fit together
- [docs/README.md](docs/README.md) — index of all design, database and feature docs
- [CLAUDE.md](CLAUDE.md) and [docs/AGENT-RULES.md](docs/AGENT-RULES.md) — rules for AI coding assistants working on this repo
