# Roamwise — AI Trip Planner

Turn your dates, budget and travel style into a day-by-day itinerary with a map, a
code-computed budget breakdown and booking requests. Save trips, edit or regenerate a
single day, share a read-only link, and send a booking request to the travel desk — all
mobile-first, with light and dark themes and print/PDF styles.

> **Runs with zero API keys.** Accounts + storage, AI and email each fall back to a
> clearly-labelled mock when their keys are missing, and a banner on every page shows
> which parts are in demo mode.

**Not in v1:** chatbot, hotel search, payments, group collaboration, voice input,
subscriptions. Booking is a **request only** — no payment is collected and nothing is
confirmed. Prices, durations and opening times are labelled estimates; the app never
invents hotel availability, ratings, review scores or booking links.

---

## Tech stack

- **Next.js 16** (App Router, React 19, TypeScript strict)
- **Tailwind CSS 4** + **shadcn/ui** primitives (Radix UI), Fraunces + Geist fonts
- **Firebase** Auth (Google + Email/Password) + Firestore (via `firebase` Web SDK and
  `firebase-admin` on the server)
- **Google Gemini** via the official `@google/genai` SDK, structured JSON output
  validated with **Zod** (one retry on invalid/unparseable output)
- **Leaflet** + **react-leaflet** with OpenStreetMap tiles (client-only)
- **Nominatim** (OpenStreetMap) server-side geocoding with caching and a 1 request/second queue
- **Nodemailer** over Gmail SMTP for booking-request emails
- **Playwright** end-to-end checks (Chrome channel)

Requires **Node.js ≥ 20.9**.

---

## Quick start (no keys, demo mode)

```powershell
npm install
npm run dev
```

Open <http://localhost:3000>.

With no configuration at all:

| Integration | What happens without keys |
| --- | --- |
| Accounts + saved trips (Firebase) | In-memory mock accounts and store (`data-testid`-friendly demo sign-in on `/login`; any email works, no real password check). Data resets when the server restarts. |
| AI itinerary (Gemini) | A deterministic **sample itinerary** with the same shape as the real output, labelled "Sample itinerary · no AI key used". |
| Booking email (Gmail) | The full email is written to the server log under a **`MOCK EMAIL`** header instead of being sent; the booking is saved with `emailStatus: "mock"`. |

**Force demo mode.** Set `MOCK_MODE=true` to force every integration into mock mode even
when keys are present:

```powershell
$env:MOCK_MODE="true"; npm run dev
```

This workspace's `.env.local` still contains leftover values from an older scaffold
(including Gmail credentials that fail SMTP login), so the local demo is run with
`MOCK_MODE=true`. Either keep setting it for demos, or replace/remove those variables
(see [Environment variables](#environment-variables)) and restart.

Other useful demo-only variables (never set these in production):

- `MOCK_SESSION_SECRET` — random 32+ character secret to sign the mock session cookie;
  a development fallback is used when unset.
- `MOCK_EMAIL_FAIL=true` — in mock mode, simulate an email delivery failure to exercise
  the keep-booking / `email_failed` path.

---

## Environment variables

Copy `.env.example` to `.env.local` and fill in what you need. Everything is optional
for local demo mode. Never commit `.env.local`.

| Variable | Needed for | Where to get it |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Canonical origin used for share links (no trailing slash). Local dev: `http://localhost:3000`; production: your Vercel/custom domain. | Your deployment URL |
| `MOCK_MODE` | Set `true` to force all integrations to mock even if keys exist. | — |
| `GEMINI_API_KEY` | Live AI itineraries | <https://aistudio.google.com/apikey> |
| `GEMINI_MODEL` | Live AI itineraries — model name is read from env, never hard-coded (e.g. a current Gemini Flash/Pro model) | <https://ai.google.dev/gemini-api/docs/models> |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Live Firebase Auth (browser) | Firebase console → Project settings → General → Your apps → Web app config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Live Firebase Auth | same as above |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Live Firebase Auth + Firestore | same as above |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Live Firebase Auth | same as above |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Server-side Admin SDK (verifying Firebase ID tokens, Firestore reads/writes, rate limits) | Firebase console → Project settings → Service accounts → Generate new private key. Paste the whole JSON on one line. |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Alternative to the JSON blob (all three required) | Same service account key fields; escape newlines in the private key as `\n`. |
| `GMAIL_USER` | Live booking emails — the Gmail account that sends them | A Google account with 2-Step Verification enabled |
| `GMAIL_APP_PASSWORD` | Live booking emails | <https://myaccount.google.com/apppasswords> (16-character App Password; a normal account password will fail with `535 … Application-specific password required`) |
| `OWNER_EMAIL` | Live booking emails — the inbox that receives booking requests | The travel desk / site owner's inbox |
| `NOMINATIM_USER_AGENT` | Optional but recommended in production — descriptive User-Agent with real contact info for OpenStreetMap geocoding | e.g. `Roamwise-Trip-Planner/1.0 (you@your-real-domain.com)`. Placeholder `@example.com` addresses get HTTP 403 from Nominatim. |

How the mode switches decide (`src/lib/env.ts`):

- **Firebase live** only when all four `NEXT_PUBLIC_FIREBASE_*` values **and** the Admin
  service account are set (and `MOCK_MODE` is not `true`). Anything less → full mock
  accounts + Firestore.
- **Gemini live** only when `GEMINI_API_KEY` **and** `GEMINI_MODEL` are set.
- **Gmail live** only when `GMAIL_USER`, `GMAIL_APP_PASSWORD` **and** `OWNER_EMAIL` are set.
- Any missing piece falls back to that integration's mock. The banner at the top of every
  page and the demo sign-in note on `/login` always state what is mocked.

---

## Going live — step by step

### 1. Firebase (accounts + Firestore)

1. Create a Firebase project at <https://console.firebase.google.com>.
2. **Build → Authentication → Sign-in method**: enable **Google** and **Email/Password**.
3. **Build → Firestore Database**: create a database (production mode is fine — the rules
   below lock it down).
4. **Project settings → General → Your apps**: add a Web app and copy the four
   `NEXT_PUBLIC_FIREBASE_*` values into `.env.local`.
5. **Project settings → Service accounts → Generate new private key**: paste the JSON
   into `FIREBASE_SERVICE_ACCOUNT_JSON` (or use the three split variables).
6. Deploy the security rules in `firestore.rules`:

   ```powershell
   npx firebase-tools login
   npx firebase-tools use --add          # pick your project, give it an alias
   npx firebase-tools deploy --only firestore:rules
   ```

   `firebase.json` points at `firestore.rules`; `firestore.indexes.json` is empty because
   the only query is `where("ownerUid", "==", uid)` (sorted in memory), so no composite
   index is needed.

7. **Authentication → Settings → Authorized domains**: add your production domain (and
   `localhost` is already allowed by default for local dev).

**Security model.** The browser never talks to Firestore directly — every read/write goes
through Next.js route handlers using the Admin SDK, scoped to the signed-in uid.
`firestore.rules` is a second line of defence: default deny, with the only client read
allowed being an owner reading their own `trips/{id}` document. `shares`, `bookings` and
`rateLimits` are server-only.

### 2. Gemini (itineraries)

1. Create an API key at <https://aistudio.google.com/apikey> → `GEMINI_API_KEY`.
2. Choose a current model from the [Gemini model list](https://ai.google.dev/gemini-api/docs/models) → `GEMINI_MODEL`.
3. Restart the dev server. The banner should no longer list the itinerary as sample data.

How generation works (`src/lib/ai/`):

- The prompt encodes the trip inputs (dates, budget, travellers, travel style, interests,
  food/stay/transport preferences) and the full JSON schema.
- `@google/genai` is called with `responseMimeType: "application/json"`, a
  `responseJsonSchema`, a timeout and a bounded output size.
- The response is parsed and validated with **Zod**. Invalid output or a provider error is
  retried **once**; if both attempts fail the API returns a friendly error.
- Budget totals, per-person share and the over-budget warning are **always computed in
  code** (`src/lib/budget.ts`) from category costs — never taken from the model.
- Regenerating a day replaces only that day; the stored budget is recalculated from the
  new day's activity costs.

### 3. Gmail (booking-request emails)

1. Use a Google account with 2-Step Verification.
2. Create a 16-character App Password at <https://myaccount.google.com/apppasswords>.
3. Set `GMAIL_USER`, `GMAIL_APP_PASSWORD` and `OWNER_EMAIL` in `.env.local` (and in Vercel).
4. Booking requests are sent from `GMAIL_USER` to `OWNER_EMAIL`, with `Reply-To` set to
   the traveller's name and email so the travel desk can reply directly. All dynamic values
   are HTML-escaped and line breaks in notes are preserved.
5. **If sending fails**, the booking is still saved, its status becomes `email_failed`
   (`emailStatus: "failed"`, error recorded), the error is logged, and the traveller still
   receives a reference ID plus a clear warning to keep it and contact the desk directly.
6. In mock mode (or when Gmail is not configured) the whole email is printed in the server
   log with a `MOCK EMAIL` header and nothing is sent — verified in the E2E run.

### 4. Nominatim / OpenStreetMap geocoding

- Every itinerary stop is geocoded server-side against
  `https://nominatim.openstreetmap.org/search` (see `src/lib/geocode.ts`).
- Requests are serialised through a single queue with **≥ 1.1 s spacing** (never more than
  1 request/second), cached (found results 30 days, not-found 1 day, bounded cache), and
  deduplicated while in flight.
- After a failed request (non-200 or network error) the code cools down for 15 seconds and
  marks stops `unavailable` instead of hammering Nominatim.
- Stops that cannot be located are skipped and listed under the map with an explicit
  reason ("Not found on OpenStreetMap" or "Geocoding service unavailable") rather than
  silently dropped or given fake coordinates.
- **Set `NOMINATIM_USER_AGENT` to a descriptive User-Agent with real contact information
  before production.** Nominatim's usage policy rejects generic/placeholder contact
  details (an `@example.com` address during development received HTTP 403).
- Sample (mock AI) itineraries look up only the destination once and place markers at
  small deterministic offsets around it, flagged as approximate ("Sample plan: pins … are
  illustrative").

---

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket (`.env.local` is git-ignored; never
   commit secrets).
2. In Vercel: **Add New → Project**, import the repo. Framework preset: **Next.js**;
   build command `npm run build`.
3. Add environment variables under **Project → Settings → Environment Variables**:
   - `NEXT_PUBLIC_APP_URL` = `https://<your-domain>` (used in share links)
   - All four `NEXT_PUBLIC_FIREBASE_*` values
   - The Firebase Admin credentials (`FIREBASE_SERVICE_ACCOUNT_JSON`, or the three split vars)
   - `GEMINI_API_KEY`, `GEMINI_MODEL`
   - `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `OWNER_EMAIL`
   - `NOMINATIM_USER_AGENT` (with your real contact)
   - Do **not** set `MOCK_MODE`, `MOCK_EMAIL_FAIL` or `MOCK_SESSION_SECRET` in production.
4. Deploy. After the first deploy, copy the production domain into **Firebase → Auth →
   Settings → Authorized domains**, and update `NEXT_PUBLIC_APP_URL` if you attach a custom
   domain, then redeploy so the new value is baked into the client/runtime config.
5. Deploy the Firestore rules from your machine (or run them in CI):
   `npx firebase-tools deploy --only firestore:rules --project <your-project-id>`.
6. **Notes for serverless:**
   - Without Firebase configured, the in-memory mock store lives per server instance — it
     is for local demos only, not multi-instance production. Configure Firebase for a real
     deployment.
   - The Nominatim cache/queue is per warm process; cold starts start empty.
   - Rate limits are stored in Firestore in live mode so they hold across instances.
   - Route handlers export `maxDuration` (`120 s` for trip generation, `90 s` for
     regenerating a day, `30 s` for booking email) because geocoding is limited to
     ≈ 1 stop per second and Gemini can take a while. Check your Vercel plan's function
     duration limit and raise it if long trips time out.

---

## How it works

### Pages

| Route | Purpose |
| --- | --- |
| `/` | Landing page — what Roamwise does, how it works, demo notice |
| `/plan` | Multi-step wizard (basics → style + interests → food/stay/transport → review) with validation; sign-in gated; creates a trip and opens it |
| `/login` | Sign in / sign up (Google + email/password) and password reset; in mock mode a clearly-labelled demo sign-in |
| `/trips` | My trips: loading / sign-in gate / error+retry / empty / list states; open, edit, duplicate, delete |
| `/trips/[id]` | Owner trip view: itinerary, map, budget, edit, duplicate, share link, delete, booking request, regenerate a single day, print |
| `/share/[token]` | Public **read-only** shared itinerary (noindex) — itinerary, map and budget only |

### API routes

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/auth/mock` | — | Demo mode only: creates the mock session cookie |
| `POST /api/generate-trip` | required | Validates the trip input, checks the AI rate limit, generates + saves the trip with geocoded stops and computed budget |
| `GET /api/trips` | required | Lists only the signed-in user's trips |
| `GET /api/trips/[id]` | owner | Loads a trip (404 for anyone else) |
| `PATCH /api/trips/[id]` | owner | Edits title, travellers and total budget; recalculates the budget summary and over-budget warning |
| `DELETE /api/trips/[id]` | owner | Deletes the trip and its share record |
| `POST /api/trips/[id]/regenerate` | owner | Regenerates one day (AI + geocoding for that day only), keeps other days unchanged |
| `POST /api/trips/[id]/duplicate` | owner | Copies the itinerary/budget into a new trip ("… (copy)"); never copies the share link |
| `POST /api/trips/[id]/share` | owner | Creates (or returns the existing) share token: 192 bits of randomness, URL-safe, `https://…/share/<token>` |
| `DELETE /api/trips/[id]/share` | owner | Revokes the share token; the old link immediately returns 404 |
| `POST /api/trips/[id]/booking` | owner | Validates + saves a booking request (`status: "new"`), emails `OWNER_EMAIL`, returns the booking/reference ID |

All error responses are JSON `{ error, fieldErrors?, retryAfterSeconds? }` with proper HTTP
status codes (400/401/404/413/415/429/500). API responses are `Cache-Control: no-store`.

### Data model (Firestore / mock store)

- `trips/{id}` — `ownerUid`, `title`, `summary`, `source` (`"gemini" | "mock"`), `input`
  (start city, destination, dates, travellers, total budget, travel type, interests, food
  preference, cuisine notes, stay/transport preferences), `days` (4 time-slotted activities
  per day with names, costs, durations, descriptions, tips and getting-there notes),
  `aiBudget`, code-computed `budget` (5 lines, total, per person, remaining, `withinBudget`,
  `overBy`), `places` (lat/lon, `approximate` flag), `skippedPlaces` (with reason),
  `shareToken`, `shareCreatedAt`, timestamps.
- `shares/{token}` — `{ tripId, createdAt }`. Tokens are 192-bit random, URL-safe, and only
  resolved server-side. Revoking deletes this record.
- `bookings/{id}` — `referenceId` (`RW-XXXXXXXX`), `tripId`, `uid`, traveller name/phone/
  email, travellers, preferred dates, notes, consent, `status` (`"new" | "email_failed"`),
  `emailStatus` (`"pending" | "sent" | "mock" | "failed"`), `emailError`, timestamps.
- `rateLimits/{bucketKey}` — fixed-window counters keyed by a SHA-256 hash of
  action + scope (user/IP) + identifier.

### Share links and privacy

The public share page receives a **scrubbed** projection (`toPublicTrip` in
`src/lib/public-trip.ts`): the trip ID, owner uid, share token, starting city, cuisine
notes, food/stay/transport/travel preferences and budget notes are removed. Any remaining
mention of the starting city in free text is replaced with "your starting city" as
defence in depth. The page is read-only: no edit/delete/regenerate/share/booking controls,
no booking or payment UI, and it is marked `noindex`. Revoking the link makes it return 404
immediately.

### Booking requests

The owner opens **Request booking** on their trip page. The dialog is prefilled with their
name, email, travellers and trip dates; they add a phone number, optional preferred dates
and notes, and must tick a consent box. The request is:

1. validated client- and server-side (Zod),
2. rate-limited per user and per IP,
3. saved to `bookings` **before** any email is attempted (so the request survives an email
   failure),
4. emailed to `OWNER_EMAIL` from `GMAIL_USER` with `Reply-To` set to the traveller,
5. updated to `emailStatus: "sent"` (or `"mock"` in demo mode). If sending fails, the
   booking stays saved with `status: "email_failed"` and `emailStatus: "failed"`, the error
   is logged, and the response is still `201` so the traveller keeps their reference ID and
   sees a clear warning.

No payment details are ever collected. The app never claims a booking is confirmed.

### Rate limits

Defined in `src/lib/rate-limit.ts` (fixed 1-hour windows, enforced per signed-in user **and**
per client IP; stored in Firestore in live mode, in memory in mock mode). Exceeding a limit
returns `429` with a `Retry-After` header and a friendly message.

| Action | Per user | Per IP |
| --- | --- | --- |
| AI generation / day regeneration (`ai`) | 20 / hour | 60 / hour |
| Booking requests (`booking`) | 8 / hour | 15 / hour |

If the limiter backend itself errors, checks fail open (logged) so travellers are not
locked out by an outage.

### Mock vs live behaviour

| Area | Live when | Mock behaviour |
| --- | --- | --- |
| Auth + trips + shares + bookings + rate limits | Firebase client config + Admin credentials present | Demo accounts (Google button or any email), in-memory store, cookie session |
| Itinerary | `GEMINI_API_KEY` + `GEMINI_MODEL` | Deterministic sample itinerary, labelled "Sample itinerary · no AI key used"; regenerate produces a different sample day |
| Booking email | `GMAIL_USER` + `GMAIL_APP_PASSWORD` + `OWNER_EMAIL` | Full email logged on the server with `MOCK EMAIL` header; booking saved with `emailStatus: "mock"` |
| Geocoding | Always real Nominatim (subject to network/UA); skipped stops are listed with a reason | Same — destinations are geocoded; sample pins are placed at illustrative offsets and labelled approximate |

### Mobile, theme, accessibility, print

- Mobile-first layouts verified at 390 px with zero horizontal overflow on every page
  (including all four wizard steps).
- Light and dark themes via the navbar toggle (`rw-theme` in local storage), with a
  no-flash theme script.
- Loading, empty, signed-out, error and retry states on `/trips`, `/trips/[id]` and the
  wizard; live regions and labelled icon buttons; dialogs trap focus and close on Escape.
- Print / save PDF styles: the navbar, footer, demo banner, action buttons, booking CTA,
  map and regenerate buttons are hidden; the trip title, summary, day-by-day plan, budget
  card and preference brief print cleanly on A4 (both owner and shared pages).

---

## Testing

Playwright scripts live in `e2e/` (run with Chrome installed: `npx playwright install chrome`
if needed). Start the dev server in mock mode first, then run scripts individually —
each uses fresh mock accounts. Some scripts create trips (and phase 5 uses up its
8/hour booking rate limit for its own fresh account), so restart the server between
repeated full runs to reset in-memory counters.

```powershell
# Terminal 1
$env:MOCK_MODE="true"; npm run dev

# Terminal 2
node e2e/phase1.mjs        # landing, theme toggle, mobile overflow, console errors
node e2e/phase2.mjs        # sign-in, wizard, generation, budget, regenerate one day
node e2e/phase3.mjs        # map: pins, dashed lines, day filter, popups, regenerate sync
node e2e/phase4.mjs        # /trips list, edit, duplicate, share page privacy, revoke, delete, owner-only 404s
node e2e/phase5.mjs        # booking dialog, validation, reference ID, mock email, rate limit, 401/404, mobile
node e2e/phase6.mjs        # demo banner, loading/error states, dark mode, print/PDF, mobile audit on all pages
```

**Email-failure path:** restart the server with `MOCK_EMAIL_FAIL=true` (plus
`MOCK_MODE=true`) and run `node e2e/phase5-fail.mjs` — it checks that the booking is kept,
marked `email_failed`, and the reference ID + warning are still shown.

Also run:

```powershell
npm run lint
npm run typecheck
npm run build
```

### What was verified in mock mode

All six E2E scripts above passed against the local dev server with `MOCK_MODE=true`, plus
`phase5-fail.mjs` with `MOCK_EMAIL_FAIL=true` (email failure path). `npm run build` and
`npm run lint` are clean (no errors, no warnings).

### Not tested live

Real integrations were **not** exercised end-to-end because no valid keys/accounts were
available in this environment:

- **Firebase live** auth (Google popup + email/password + password reset) and Firestore
  reads/writes/rate-limit transactions — code paths exist and build passes, but untested
  against a real project. Deploy `firestore.rules` before testing.
- **Gemini live** generation and JSON-schema validation/retry against the real API.
- **Gmail live** delivery of booking emails (and the Reply-To behaviour in a real inbox).
  A real SMTP attempt with the leftover `.env.local` credentials failed at login with
  `535 … Application-specific password required`; the app correctly kept the booking,
  marked it `email_failed`, and still showed the reference ID + warning.
- **Vercel** deployment (including function duration limits for long geocoding runs).

One integration that *was* exercised against a live service is Nominatim geocoding from
the local dev server. Requests with a placeholder `@example.com` contact in the User-Agent
were rejected with HTTP 403, so set `NOMINATIM_USER_AGENT` with real contact info before
production.

---

## Project structure

```
.
├─ e2e/                         Playwright scripts (phase1 … phase6, phase5-fail)
├─ firebase.json                Firestore rules/indexes deploy config
├─ firestore.rules              Default-deny rules; owner-only trip reads; everything else server-only
├─ firestore.indexes.json       Empty (no composite indexes needed)
├─ .env.example                 All environment variables, documented
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx             Fonts, metadata, providers, demo banner, navbar, footer
│  │  ├─ globals.css            Editorial "postcard atlas" theme tokens, map pins, print styles
│  │  ├─ page.tsx               Landing page
│  │  ├─ plan/page.tsx          Multi-step trip wizard
│  │  ├─ login/page.tsx         Sign in / sign up / password reset (live + demo)
│  │  ├─ trips/page.tsx         "My trips"
│  │  ├─ trips/[id]/page.tsx    Owner trip page
│  │  ├─ share/[token]/page.tsx Public read-only shared trip (noindex)
│  │  └─ api/
│  │     ├─ auth/mock/route.ts
│  │     ├─ generate-trip/route.ts
│  │     └─ trips/
│  │        ├─ route.ts                      GET list
│  │        └─ [id]/
│  │           ├─ route.ts                   GET / PATCH / DELETE
│  │           ├─ regenerate/route.ts
│  │           ├─ duplicate/route.ts
│  │           ├─ share/route.ts             POST create / DELETE revoke
│  │           └─ booking/route.ts
│  ├─ components/
│  │  ├─ navbar.tsx, footer.tsx, mode-banner.tsx, theme-toggle.tsx, providers.tsx
│  │  ├─ trip/
│  │  │  ├─ trip-page-client.tsx             Loading / gate / not-found / error states
│  │  │  ├─ trip-view.tsx                    Owner trip view + actions
│  │  │  ├─ trip-days.tsx                    Shared itinerary list
│  │  │  ├─ trip-map.tsx / trip-map-inner.tsx Leaflet map (client only, numbered day pins)
│  │  │  ├─ budget-card.tsx                  Budget breakdown + over-budget warning
│  │  │  ├─ booking-dialog.tsx               Booking request form + confirmation
│  │  │  ├─ edit-trip-dialog.tsx, delete-trip-dialog.tsx, share-dialog.tsx
│  │  │  └─ trips-list-client.tsx            /trips list + edit/duplicate/delete
│  │  └─ ui/                                 shadcn/ui primitives
│  ├─ context/auth-context.tsx  useAuth(): live Firebase or demo sessions, authedFetch()
│  └─ lib/
│     ├─ env.ts                 Runtime mode detection (mock vs live) + status
│     ├─ auth-server.ts         Bearer ID token verification (Admin) or mock cookie
│     ├─ store.ts, mock-store.ts, session.ts, ids.ts, firebase-admin.ts
│     ├─ schemas.ts, zod-errors.ts   Zod schemas shared by API + client
│     ├─ api.ts                 JSON/error helpers, public origin, client IP
│     ├─ ai/                    Gemini client, prompts, JSON schemas, mock generator, orchestrator
│     ├─ budget.ts              Code-computed budget totals / per-person / over-budget
│     ├─ geocode.ts             Nominatim queue, cache, mock offsets
│     ├─ public-trip.ts         Scrubbed public projection + skipped-place descriptions
│     ├─ mailer.ts              Booking email build + Gmail SMTP / mock logging
│     ├─ rate-limit.ts          Per-user + per-IP limits
│     ├─ trips-service.ts       Generate/save, regenerate day, edit patch, AI error copy
│     ├─ dates.ts, options.ts, utils.ts
└─ package.json
```

---

## Known limitations

- Prices, durations, opening times and map positions are planning estimates — not quotes,
  confirmed reservations or exact addresses. Always verify before travelling.
- Map lines are straight dashed lines showing visiting order per day — **not roads,
  walking routes or travel times**.
- Share links are read-only; the recipient cannot request a booking or edit.
- Booking requests have no admin dashboard — the travel desk works from the email inbox
  (and the `bookings` collection).
- Mock mode is single-process, in-memory, and resets on restart; it is not for production
  or multi-instance hosting.
- If the rate-limit store is unavailable, limits fail open (requests are logged).
- Geocoding treats places by name/destination; multiple branches or common names may point
  to the neighbourhood or a different matching place. Check pins before relying on them.
