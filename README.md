# Suraksha360

[![CI](https://github.com/yashgupta4221/Suraksha-360/actions/workflows/ci.yml/badge.svg)](https://github.com/yashgupta4221/Suraksha-360/actions/workflows/ci.yml)

An urban safety platform with two halves that feed one control room:

* **Traveller app** — live journey tracking with route-deviation and abnormal-stop
  detection, an explainable safety score (rules + a trained ML model), one-tap
  SOS that alerts trusted contacts by SMS, voice-triggered emergency detection,
  and a shared community safety map.
* **CCTV intelligence** — a Python service that runs YOLOv8-pose + ByteTrack on
  camera feeds and detects **falls** and **fights** in real time.

Both raise alerts into Supabase, and the **authority dashboard** receives them
instantly over Realtime, where officers acknowledge and resolve them.

<!-- Add a demo GIF here: docs/demo.gif (SOS → control room, and a CCTV fall alert) -->

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    T[Traveller app<br/>Next.js]
    A[Authority dashboard<br/>Next.js]
  end
  subgraph Server["Next.js server (Vercel / Docker)"]
    API["/api/ai · /api/notify/sms · /api/vision/token<br/>auth + rate limits + Zod"]
  end
  subgraph Supabase
    DB[(Postgres + RLS<br/>profiles.role · sos_alerts<br/>cctv_alerts · community_reports)]
    RT[[Realtime]]
  end
  V["Vision service<br/>FastAPI · YOLOv8-pose · ByteTrack<br/>fall + fight detection"]
  CAM[(Cameras / RTSP / video files)]

  T -- SOS, reports --> DB
  T --> API
  API -- Gemini / Twilio --> EXT[External APIs]
  CAM --> V
  V -- "fall/fight (service role)" --> DB
  DB --> RT --> A
  A -- "signed 10-min token" --> V
  API -. issues token .-> A
```

## Features and how they work

| Feature | Implementation |
|---|---|
| Route deviation / abnormal stop | Distance to the planned OSRM route, with hysteresis (8 s sustained breach) and thresholds widened by the phone's GPS accuracy to cut jitter false alarms. Evaluated in [`evaluation/`](evaluation/README.md). |
| Safety score | Transparent rule-based score blended with a scikit-learn model trained in [`ml/`](ml/); every point change has a named reason. |
| SOS | 10 s cancel window → SMS to trusted contacts (Twilio), optional auto-call, and an **anonymised** alert (≈1 km sector, no name/phone) to the control room. |
| Community map | Reports stored in Postgres; trust (flagged / unverified / verified by an independent nearby report) and a 5-per-hour limit are enforced by a **database trigger**, so clients can't bypass them. |
| CCTV | Person tracking, pose, fall state machine (normal → falling → fallen), fight detection from proximity + fast wrist motion + reach. Alerts are de-duplicated with a cooldown and posted in the background with retries. |
| Control room | Live SOS + CCTV alerts via Supabase Realtime, acknowledge / resolve workflow. |

## Security model

* **Roles in the database.** `profiles.role` is `user` or `authority`. A trigger
  blocks users from changing their own role; only an administrator (SQL editor /
  service role) can grant it.
* **Enforced on the server, twice.** Middleware checks the role before serving
  `/authority/*` and `/cctv`, and Postgres **row-level security** limits who can
  read or write every table — so even a modified client can't see other people's
  alerts or forge one.
* **Camera feeds need a token.** The web app issues authority users a 10-minute
  HMAC-SHA256 token; the vision service verifies it (constant-time) on every
  endpoint except `/health`. CORS is restricted to the app's origin.
* **API routes** require a signed-in user, validate input with Zod, cap body size
  and are rate limited per user (AI: 20/min, SMS: 15/10 min).
* **Privacy.** SOS alerts store a coarse sector only. Gender estimation in the
  vision service is **off by default**, never triggers alerts, and is labelled
  as an estimate — appearance-based gender inference has known bias and privacy
  problems.

These rules are covered by automated tests (`supabase/tests/10_rls_test.sql`).

## Running it

### 1. Supabase (once)

1. Create a project at supabase.com.
2. In the SQL editor run, in order:
   [`supabase/schema.sql`](supabase/schema.sql) then
   [`supabase/migrations/0002_roles_alerts_reports.sql`](supabase/migrations/0002_roles_alerts_reports.sql).
3. Sign up in the app, then give your account control-room access:
   ```sql
   update public.profiles set role = 'authority'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

### 2. Configure

```bash
cp .env.local.example .env.local
openssl rand -hex 32          # paste into VISION_SHARED_SECRET
```

Fill in the Supabase URL, anon key and service-role key
(Project Settings → API).

### 3. Start everything with Docker

```bash
# put any short clip of people walking at samples/demo.mp4 (see samples/README.md)
docker compose --env-file .env.local up --build
```

* App: http://localhost:3000
* Control room: http://localhost:3000/authority/login
* CCTV: http://localhost:3000/cctv (authority accounts only)

To use a phone as a camera, install an IP-camera app and set
`CAMERAS=cam1=http://<phone-ip>:8081/video` in `.env.local`.

<details>
<summary>Without Docker</summary>

```bash
npm install && npm run dev
cd vision-service && python3 -m venv .venv && source .venv/bin/activate \
  && pip install -r requirements.txt && VISION_SHARED_SECRET=... ./start.sh
```
</details>

## Tests

| Command | What it checks |
|---|---|
| `npm test` | Rate limiter, vision tokens, risk engine, geo maths (Vitest) |
| `npm run test:db` | Schema + migrations apply cleanly; RLS and triggers block self-promotion, forged alerts, trust spoofing, report flooding (needs Docker) |
| `cd vision-service && pytest` | Token auth (incl. cross-language format check), endpoint protection, CORS, fall / fight state machines, alert cooldown, evaluation scoring |
| `npm run lint && npm run typecheck && npm run build` | Static checks and production build |

GitHub Actions runs all of the above, plus both Docker builds, on every push and pull request.

## Evaluation

* **Journey anomalies:** [`evaluation/`](evaluation/README.md) — simulated GPS
  traces on real OSRM routes; compares a naive detector, fixed hysteresis and the
  shipped accuracy-aware detector (precision, recall, F1, latency, false alarms/hour).
* **CCTV detectors:** [`vision-service/eval/`](vision-service/eval/README.md) —
  runs the live pipeline over Le2i / UR Fall (falls) and RWF-2000 (fights).

Both are honest about their limits: simulated or benchmark data, not field trials.

## Tech stack

Next.js 15 (App Router) · TypeScript · Tailwind v4 · Zustand · TanStack Query ·
Supabase (Postgres, RLS, Realtime, Auth) · Leaflet + OpenStreetMap / OSRM ·
Gemini (optional) · Twilio (optional) · Capacitor (Android) · Python ·
FastAPI · OpenCV · Ultralytics YOLOv8-pose · ByteTrack · scikit-learn ·
Docker Compose · GitHub Actions · Vitest · pytest

## Project structure

```
src/app/            pages and API routes (traveller, authority, CCTV)
src/lib/            risk engine, ML model, geo, auth/session, rate limit, vision tokens
src/hooks/          live location, journey tracking, live alerts, role
supabase/           schema, migrations, RLS security tests
vision-service/     FastAPI CCTV service, detectors, tests, eval harness
evaluation/         GPS anomaly-detector evaluation
ml/                 safety-score model training
android-app/        Capacitor Android shell
```

## Roadmap

* Push notifications alongside SMS, with delivery status per contact
* Background location in the Android app (keeps tracking with the screen off)
* Field trial with consenting users to validate thresholds on real journeys
* Error monitoring (Sentry) and shared rate limiting (Redis) for multi-instance deploys
