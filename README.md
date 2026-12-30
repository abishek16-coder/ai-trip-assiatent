# Roamwise - AI Trip Planner

Turn your dates, budget and travel style into a day-by-day itinerary with an interactive map,
a code-computed budget breakdown and booking requests. Save trips, edit or regenerate a single
day, share a read-only link, and send a booking request to the travel desk - all mobile-first,
with light and dark themes and print/PDF styles.

> **Runs with zero API keys.** Accounts + storage, AI, map places and email each fall back to
> a clearly-labelled mock when their keys are missing, and a banner on every page shows which
> parts are in demo mode. Weather and MapLibre maps work without any key at all.

**Zero-cost architecture (no paid services, no billing):**

| Job | Service | Key needed? |
| --- | --- | --- |
| AI itinerary (primary, fallback) | **OpenRouter**, then **Groq** (OpenAI-compatible JSON mode) | Yes (both optional; one is enough) |
| Places: geocoding + road routes | **Geoapify** free tier | Yes (optional; mock pins without it) |
| Map rendering | **MapLibre GL JS** + OpenStreetMap raster tiles (or Geoapify vector style) | No |
| Weather outlook | **Open-Meteo** | No |
| Accounts + database | **Supabase** Auth + PostgreSQL with Row Level Security | Yes (mock accounts without it) |
| Booking-request email | **Resend** | Yes (logged to console without it) |

**Not in v1:** chatbot, hotel search, payments, group collaboration, voice input,
subscriptions. Booking is a **request only** - no payment is collected and nothing is
confirmed. Prices, durations and opening times are labelled estimates; the app never invents
hotel availability, ratings, review scores or booking links.

---

## Tech stack

- **Next.js 16** (App Router, React 19, TypeScript strict)
- **Tailwind CSS 4** + **shadcn/ui** primitives (Radix UI), Fraunces + Geist fonts
- **Supabase** Auth (Google OAuth + Email/Password) + PostgreSQL (`@supabase/ssr` in the
  browser, `@supabase/supabase-js` on the server). Schema, RLS policies and the rate-limit
  function live in `supabase/migrations/0001_initial.sql`.
- **AI service** (`src/lib/ai/`): OpenRouter primary + Groq fallback over the OpenAI-compatible
  `/chat/completions` API with `response_format: { type: "json_object" }`. Model IDs come from
  env, never hard-coded. Every response is parsed and validated with **Zod**; each provider is
  tried twice before falling back, and the provider that succeeded is stored as the trip
  `source`.
- **MapLibre GL JS** directly (client-only, loaded with `ssr: false`): numbered DOM markers per
  day, popups, GeoJSON line layers for straight sequence lines (dashed) and optional Geoapify
  road routes (solid). No React wrapper.
- **Geoapify** forward geocoding + routing (`src/lib/places/geoapify.ts`), cached and throttled.
- **Open-Meteo** keyless weather forecast (`src/lib/weather.ts`).
- **Resend** HTTP API for booking-request emails (`src/lib/mailer.ts`).
- **Playwright** end-to-end checks (Chrome channel) + Node's built-in test runner via `tsx`
  for unit tests (`tests/unit/`).

Requires **Node.js >= 20.9** (developed on Node 24).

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
| Accounts + saved trips (Supabase) | In-memory mock accounts and store (`data-testid`-friendly demo sign-in on `/login`; any email works, no real password check). Data resets when the server restarts. |
| AI itinerary (OpenRouter / Groq) | A deterministic **sample itinerary** with the same shape as the real output, labelled "Sample itinerary - no AI key used". |
| Map places (Geoapify) | Deterministic illustrative pins near the destination (small built-in gazetteer + stable offsets), flagged `approximate` and labelled "Illustrative pin ... not an exact address". No network calls. |
| Weather (Open-Meteo) | Keyless live forecast estimate when the dates are within ~16 days; otherwise a clear "unavailable" message. With `MOCK_MODE=true`: deterministic sample weather labelled "Demo weather". |
| Booking email (Resend) | The full email is written to the server log under a **`MOCK EMAIL`** header instead of being sent; the booking is saved with `emailStatus: "mock"`. |

**Force demo mode.** Set `MOCK_MODE=true` to force every integration into mock mode even when
keys are present:

```powershell
$env:MOCK_MODE="true"; npm run dev
```

Other demo-only variables (never set these in production):

- `MOCK_SESSION_SECRET` - random 32+ character secret used to sign the mock session cookie; a
  development fallback is used when unset.
- `MOCK_EMAIL_FAIL=true` - in mock mode, simulate an email delivery failure to exercise the
  keep-booking / `email_failed` path.

---

## Environment variables

Copy `.env.example` to `.env.local` and fill in what you need. Everything is optional for
local demo mode. Never commit `.env.local`.

| Variable | Needed for | Where to get it |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Canonical origin used in links (no trailing slash). Local: `http://localhost:3000`; production: your Vercel/custom domain. | Your deployment URL |
| `MOCK_MODE` | Set `true` to force all integrations to mock even if keys exist. Never in production. | - |
| `OPENROUTER_API_KEY` | Live AI itineraries (primary provider) | <https://openrouter.ai/keys> |
| `OPENROUTER_MODEL` | Model ID from OpenRouter, e.g. a free-tier model. Read from env, never hard-coded. | <https://openrouter.ai/models> |
| `OPENROUTER_BASE_URL` | Optional override. Default `https://openrouter.ai/api/v1`. | - |
| `GROQ_API_KEY` | Live AI fallback (and primary if OpenRouter is not configured) | <https://console.groq.com/keys> |
| `GROQ_MODEL` | Model ID from Groq. Read from env, never hard-coded. | <https://console.groq.com/docs/models> |
| `GROQ_BASE_URL` | Optional override. Default `https://api.groq.com/openai/v1`. | - |
| `GEOAPIFY_API_KEY` | Server-side live geocoding + road routing | <https://myprojects.geoapify.com> (free tier) |
| `NEXT_PUBLIC_GEOAPIFY_API_KEY` | Optional browser-visible key so MapLibre uses Geoapify's vector basemap style. Unset = OpenStreetMap raster tiles. | Same Geoapify project (use a separate key/project for the browser if you like) |
| `NEXT_PUBLIC_SUPABASE_URL` | Live accounts + storage (browser + server) | Supabase project > Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Live accounts (browser) | Same page (anon/publishable key) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only database access, auth token verification, rate limits. Bypasses RLS - never expose to the browser. | Same page (service_role/secret key) |
| `RESEND_API_KEY` | Live booking-request emails | <https://resend.com/api-keys> |
| `EMAIL_FROM` | Verified sender, e.g. `Roamwise <bookings@yourdomain.com>` (testing: `onboarding@resend.dev`) | <https://resend.com/domains> |
| `OWNER_EMAIL` | Inbox that receives booking requests | The travel desk's inbox |
| `MOCK_SESSION_SECRET` | Demo mode only: signs the mock session cookie | Generate a random 32+ character string |
| `MOCK_EMAIL_FAIL` | Demo mode only: `true` simulates email failure | - |

Open-Meteo needs **no variable at all** (keyless, free for non-commercial use).

How the mode switches decide (`src/lib/env.ts`):

- **Supabase live** only when `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` **and**
  `SUPABASE_SERVICE_ROLE_KEY` are all set (and `MOCK_MODE` is not `true`). Anything less -> full
  mock accounts + in-memory store.
- **AI live** when at least one of OpenRouter / Groq has **both** its key and its model ID set
  (and `MOCK_MODE` is not `true`). Providers are tried in order OpenRouter -> Groq.
- **Geoapify geocoding/routing live** when `GEOAPIFY_API_KEY` is set (and not forced mock).
- **MapLibre basemap** switches to Geoapify vector tiles only when `NEXT_PUBLIC_GEOAPIFY_API_KEY`
  is set; otherwise OpenStreetMap raster tiles. The map itself is always MapLibre.
- **Weather** is always Open-Meteo unless `MOCK_MODE=true`, when it becomes deterministic sample
  weather.
- **Resend live** only when `RESEND_API_KEY`, `EMAIL_FROM` **and** `OWNER_EMAIL` are all set.
- Any missing piece falls back to that integration's mock. The banner at the top of every page
  and the demo sign-in note on `/login` always state what is mocked.

---

## Going live - step by step

### 1. Supabase (accounts + saved trips + rate limits)

1. Create a free project at <https://supabase.com>.
2. **SQL Editor > New query**: paste the whole of `supabase/migrations/0001_initial.sql` and
   run it. It creates `trips`, `shares`, `bookings`, `rate_limits`, enables Row Level Security
   with owner-only policies, and creates the `consume_rate_limit(...)` function (executable by
   `service_role` only). The script is safe to re-run.
3. **Project Settings > API**: copy the Project URL into `NEXT_PUBLIC_SUPABASE_URL`, the
   anon/publishable key into `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and the service_role/secret key
   into `SUPABASE_SERVICE_ROLE_KEY` (server-only).
4. **Authentication > Providers**: Email/Password is enabled by default. To enable Google
   sign-in, turn on the Google provider and add your Google OAuth client ID/secret (Supabase's
   docs page for the Google provider has the exact callback URL to paste into Google Cloud
   Console; if you only want email/password, skip this step).
5. **Authentication > URL Configuration**:
   - Site URL: `http://localhost:3000` for local dev (or your production URL).
   - Redirect URLs: add `http://localhost:3000/auth/callback?next=**` and
     `https://<your-domain>/auth/callback?next=**`.
   These are required for OAuth and password-recovery links; `/auth/callback` exchanges the
   one-time code for a session cookie.
6. Optional: **Authentication > Emails** - customize the confirmation and password-recovery
   templates if you want your own wording. Delivery uses Supabase's built-in email service on
   the free tier (rate-limited) unless you configure your own SMTP.
7. Restart the dev server. The banner should no longer list accounts/saved trips as mock.

**Security model.** The browser only uses Supabase Auth (anon key) - it never queries tables
directly from the app. Every trip, share, booking and rate-limit read/write goes through Next.js
route handlers using the service-role client, and every query is additionally scoped to the
signed-in user's uid in code. Row Level Security is enabled on all tables as a second line of
defence: owner-only policies for `trips`, `shares`, `bookings`; `rate_limits` has no browser
policies and is reachable only through the security-definer function.

### 2. AI providers (OpenRouter primary, Groq fallback)

1. **OpenRouter**: create an API key at <https://openrouter.ai/keys>, pick a current model ID
   from <https://openrouter.ai/models> (free-tier models are clearly marked), and set
   `OPENROUTER_API_KEY` + `OPENROUTER_MODEL`.
2. **Groq (recommended fallback)**: create an API key at <https://console.groq.com/keys>, pick a
   current model ID from <https://console.groq.com/docs/models>, and set `GROQ_API_KEY` +
   `GROQ_MODEL`.
3. Restart the dev server. The banner should no longer list the itinerary as sample data.

How generation works (`src/lib/ai/`):

- The prompt encodes the trip inputs (dates, budget, travellers, travel style, interests,
  food/stay/transport preferences), the day count and the JSON schema instructions. All
  user-supplied values are sent as data, never as instructions.
- Each provider is called at `{baseUrl}/chat/completions` with `response_format: { type:
  "json_object" }`. OpenRouter also receives `HTTP-Referer` and `X-Title` attribution headers.
- OpenRouter is tried first with up to **2 attempts**; a network error, rate limit, 5xx, invalid
  JSON or Zod-invalid shape counts as a failed attempt. Non-retryable errors (400/401/403/404)
  skip the retry and move on immediately. Then Groq gets up to 2 attempts.
- If everything fails, the API returns a friendly error (`AiGenerationError`); no partial or
  unvalidated model output is ever saved.
- Budget totals, per-person share and the over-budget warning are **always computed in code**
  (`src/lib/budget.ts`) from category costs - never taken from the model.
- Regenerating a day replaces only that day; the stored budget is recalculated from the new
  day's activity costs, places and routes.

### 3. Geoapify (map places + optional road routes)

1. Create a free account at <https://myprojects.geoapify.com> and create a project (free tier,
   no card required).
2. Copy the API key into `GEOAPIFY_API_KEY` (server-side geocoding + routing).
3. Optional: copy it into `NEXT_PUBLIC_GEOAPIFY_API_KEY` so MapLibre renders Geoapify's vector
   basemap style instead of OpenStreetMap raster tiles.
4. Restart the dev server. The banner should no longer mention illustrative map pins.

How places and routes work (`src/lib/geocode.ts`, `src/lib/routing.ts`):

- Every stop is geocoded server-side with
  `https://api.geoapify.com/v1/geocode/search?text=...&limit=1&format=json&apiKey=...`.
- Results are cached (found 30 days, not-found 1 day, bounded cache), identical in-flight
  lookups are deduplicated, requests are spaced **>= 250 ms** apart (under Geoapify's 5 req/s
  free-tier limit), and after a failure the geocoder cools down for 15 seconds and marks stops
  `unavailable` instead of hammering the API.
- Stops that cannot be located are skipped and listed under the map with an explicit reason
  ("Not found in map search" or "Geocoding service unavailable") rather than silently dropped
  or given fake coordinates.
- When geocoding is live, each day with 2+ located stops also requests a driving route
  (`https://api.geoapify.com/v1/routing?waypoints=...&mode=drive&apiKey=...`), stored as
  `routes: [{ day, coordinates: [lat, lon][], provider: "geoapify" }]` on the trip. Routing is
  optional: failures just leave the dashed straight lines. Routes are never built from
  illustrative (approximate) pins.
- Sample (mock AI) itineraries look up only the destination once and place markers at small
  deterministic offsets around it, flagged as approximate ("Illustrative pin near ... - not an
  exact address").

### 4. Weather (Open-Meteo - nothing to sign up for)

- No API key. `src/lib/weather.ts` calls Open-Meteo's geocoding API to locate the destination
  and then `https://api.open-meteo.com/v1/forecast` for daily `weather_code`,
  `temperature_2m_max`, `temperature_2m_min` and `precipitation_probability_max`.
- Open-Meteo only forecasts roughly **16 days ahead**. Dates in the past or further out show a
  friendly "unavailable" note instead of a made-up forecast; failures never break the trip page.
- Values are shown as a forecast estimate, not a guarantee. `MOCK_MODE=true` switches to
  deterministic sample weather labelled "Demo weather".

### 5. Resend (booking-request emails)

1. Create a free account at <https://resend.com> and an API key at
   <https://resend.com/api-keys> -> `RESEND_API_KEY`.
2. Verify a sending domain at <https://resend.com/domains> and use a sender on it for
   `EMAIL_FROM` (e.g. `Roamwise <bookings@yourdomain.com>`). For quick testing you can use
   Resend's sandbox sender `onboarding@resend.dev`, which only delivers to your own account
   email.
3. Set `OWNER_EMAIL` to the inbox that should receive booking requests.
4. Booking requests are POSTed to `https://api.resend.com/emails` with `from = EMAIL_FROM`,
   `to = [OWNER_EMAIL]` and `reply_to` set to the traveller's email so the travel desk can reply
   directly. All dynamic values are HTML-escaped and line breaks in notes are preserved.
5. **If sending fails**, the booking is still saved, its status becomes `email_failed`
   (`emailStatus: "failed"`, error recorded), the error is logged, and the traveller still
   receives a reference ID plus a clear warning to keep it and contact the desk directly.
6. In mock mode (or when Resend is not fully configured) the whole email is printed in the
   server log with a `MOCK EMAIL` header and nothing is sent - verified in the E2E run.

---

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket (`.env.local` is git-ignored; never commit
   secrets).
2. In Vercel: **Add New > Project**, import the repo. Framework preset: **Next.js**; build
   command `npm run build`.
3. Add environment variables under **Project > Settings > Environment Variables**:
   - `NEXT_PUBLIC_APP_URL` = `https://<your-domain>`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (and/or `GROQ_API_KEY`, `GROQ_MODEL`)
   - `GEOAPIFY_API_KEY`, optionally `NEXT_PUBLIC_GEOAPIFY_API_KEY`
   - `RESEND_API_KEY`, `EMAIL_FROM`, `OWNER_EMAIL`
   - Do **not** set `MOCK_MODE`, `MOCK_EMAIL_FAIL` or `MOCK_SESSION_SECRET` in production.
4. Run `supabase/migrations/0001_initial.sql` against your production Supabase project (once).
5. In **Supabase > Authentication > URL Configuration**, add your production domain to Site URL
   and Redirect URLs: `https://<your-domain>/auth/callback?next=**`. If you use Google OAuth,
   add the same callback URL to the Google provider configuration.
6. Deploy, then update `NEXT_PUBLIC_APP_URL` (and `NEXT_PUBLIC_SUPABASE_*` if needed) and
   redeploy whenever the domain changes.
7. **Notes for serverless:**
   - Without Supabase configured, the in-memory mock store lives per server instance - it is for
     local demos only, not multi-instance production. Configure Supabase for a real deployment.
   - Rate limits are stored in Postgres (`consume_rate_limit`) in live mode, so they hold across
     instances. If the limiter itself errors, checks fail open (logged).
   - The geocode/throttle and weather caches are per warm process; cold starts start empty.
   - Route handlers export `maxDuration` (`120 s` for trip generation, `90 s` for regenerating a
     day, `30 s` for booking email) because geocoding/routing is throttled and AI providers can
     be slow. Check your Vercel plan's function duration limit and raise it if long trips time
     out.

---

## How it works

### Pages

| Route | Purpose |
| --- | --- |
| `/` | Landing page - what Roamwise does, how it works, demo notice |
| `/plan` | Multi-step wizard (basics -> style + interests -> food/stay/transport -> review) with validation; sign-in gated; creates a trip and opens it |
| `/login` | Sign in / sign up (Google + email/password) and password reset; in mock mode a clearly-labelled demo sign-in |
| `/reset-password` | Password-recovery landing page: sets a new password after the Supabase recovery email link is exchanged at `/auth/callback` |
| `/auth/callback` | Server route that exchanges the Supabase OAuth / recovery code for a session cookie |
| `/trips` | My trips: loading / sign-in gate / error+retry / empty / list states; open, edit, duplicate, delete |
| `/trips/[id]` | Owner trip view: itinerary, map, budget, weather outlook, edit, duplicate, share link, delete, booking request, regenerate a single day, print |
| `/share/[token]` | Public **read-only** shared itinerary (noindex) - itinerary, map, weather and budget only |

### API routes

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/auth/mock` | - | Demo mode only: creates/clears the mock session cookie |
| `POST /api/generate-trip` | required | Validates the trip input, checks the AI rate limit, generates + saves the trip with geocoded stops, optional road routes, weather-ready trip and computed budget |
| `GET /api/trips` | required | Lists only the signed-in user's trips |
| `GET /api/trips/[id]` | owner | Loads a trip plus its weather outlook (404 for anyone else) |
| `PATCH /api/trips/[id]` | owner | Edits title, travellers and total budget; recalculates the budget summary and over-budget warning |
| `DELETE /api/trips/[id]` | owner | Deletes the trip and its share record / bookings (cascade) |
| `POST /api/trips/[id]/regenerate` | owner | Regenerates one day (AI + geocoding + routing for that day only), keeps other days unchanged |
| `POST /api/trips/[id]/duplicate` | owner | Copies the itinerary, places, routes and budget into a new trip ("... (copy)"); never copies the share link |
| `POST /api/trips/[id]/share` | owner | Creates (or returns the existing) share token: 192 bits of randomness, URL-safe, `https://.../share/<token>` |
| `DELETE /api/trips/[id]/share` | owner | Revokes the share token; the old link immediately returns 404 |
| `POST /api/trips/[id]/booking` | owner | Validates + saves a booking request (`status: "new"`), emails `OWNER_EMAIL` via Resend, returns the booking/reference ID |

All error responses are JSON `{ error, fieldErrors?, retryAfterSeconds? }` with proper HTTP
status codes (400/401/404/413/415/429/500). API responses are `Cache-Control: no-store`.

In live mode the browser attaches the Supabase access token as `Authorization: Bearer <token>`
(see `authedFetch` in `src/context/auth-context.tsx`) and retries once after refreshing the
session on a 401. Server routes also accept the `@supabase/ssr` cookie session as a fallback.

### Data model (Supabase Postgres / mock store)

Defined in `supabase/migrations/0001_initial.sql` and mirrored by `src/lib/schemas.ts`:

- `trips` - `id`, `owner_uid` (references `auth.users`), `title`, `source`
  (`"openrouter" | "groq" | "mock"`; legacy `"gemini"` still parses), `summary`, `input`
  (start city, destination, dates, travellers, total budget, travel type, interests, food
  preference, cuisine notes, stay/transport preferences), `days` (4 time-slotted activities per
  day with names, costs, durations, descriptions, tips and getting-there notes), `ai_budget`,
  code-computed `budget` (totals, per person, remaining, `withinBudget`, `overBy`), `places`
  (lat/lon, `approximate` flag), `skipped_places` (with reason), `routes` (optional Geoapify
  per-day geometry), `share_token` / `share_created_at`, timestamps.
- `shares` - `token` (PK), `trip_id` (FK cascade), `created_at`. Tokens are 192-bit random,
  URL-safe, and only resolved server-side. Revoking deletes this row and clears the trip token.
- `bookings` - `id`, `reference_id` (`RW-XXXXXXXX`), `trip_id`, `uid`, traveller name/phone/
  email, travellers, preferred dates, notes, consent, `status` (`"new" | "email_failed"`),
  `email_status` (`"pending" | "sent" | "mock" | "failed"`), `email_error`, timestamps.
- `rate_limits` - `bucket_key`, `count`, `window_start`, `expires_at`; incremented atomically by
  `consume_rate_limit(p_bucket, p_limit, p_window_ms)` keyed by a SHA-256 hash of action + scope
  (user/IP) + identifier.

### Share links and privacy

The public share page receives a **scrubbed** projection (`toPublicTrip` in
`src/lib/public-trip.ts`): the trip ID, owner uid, share token, starting city, cuisine notes,
food/stay/transport/travel preferences and budget notes are removed. Any remaining mention of
the starting city in free text is replaced with "your starting city" as defence in depth. The
page is read-only: no edit/delete/regenerate/share/booking controls, no booking or payment UI,
and it is marked `noindex`. Revoking the link makes it return 404 immediately.

### Booking requests

The owner opens **Request booking** on their trip page. The dialog is prefilled with their
name, email, travellers and trip dates; they add a phone number, optional preferred dates and
notes, and must tick a consent box. The request is:

1. validated client- and server-side (Zod),
2. rate-limited per user and per IP,
3. saved to `bookings` **before** any email is attempted (so the request survives an email
   failure),
4. emailed to `OWNER_EMAIL` via Resend with `Reply-To` set to the traveller,
5. updated to `emailStatus: "sent"` (or `"mock"` in demo mode). If sending fails, the booking
   stays saved with `status: "email_failed"` and `emailStatus: "failed"`, the error is logged,
   and the response is still `201` so the traveller keeps their reference ID and sees a clear
   warning.

No payment details are ever collected. The app never claims a booking is confirmed.

### Map and routes

`src/components/trip/trip-map-inner.tsx` creates a MapLibre GL map directly:

- **Style**: `buildMapStyle(NEXT_PUBLIC_GEOAPIFY_API_KEY)` in `src/lib/map-style.ts` returns the
  Geoapify style URL when a key is set, otherwise an inline OpenStreetMap raster style. If the
  remote style fails to load, the map falls back to the OSM style automatically.
- **Pins**: numbered DOM buttons (`data-testid="map-pin"`, `data-day`, `data-seq`) created with
  `maplibregl.Marker`, coloured per day, with an accessible label and a `maplibregl.Popup`.
  Sequence numbers restart at 1 each day and follow the itinerary order.
- **Lines**: two GeoJSON layers. `roam-day-routes` (soft solid lines, opacity 0.35) draws
  Geoapify road routes when available; `roam-day-lines` (dashed `[2, 2]`) joins each day's stops
  in visiting order. The dashed lines are **straight lines, not actual roads**.
- Because WebGL layers are not DOM elements, the component mirrors what is drawn in a
  screen-reader list (`data-testid="map-line-summary"`) that the E2E suite also checks.
- **Day filter**: buttons show all days or one day; pins renumber 1..n and the view fits the
  visible stops. Zoom controls use MapLibre's `NavigationControl`; attribution shows
  "OpenStreetMap contributors".

### Rate limits

Defined in `src/lib/rate-limit.ts` (fixed 1-hour windows, enforced per signed-in user **and**
per client IP; stored in Postgres in live mode, in memory in mock mode). Exceeding a limit
returns `429` with a `Retry-After` header and a friendly message.

| Action | Per user | Per IP |
| --- | --- | --- |
| AI generation / day regeneration (`ai`) | 20 / hour | 60 / hour |
| Booking requests (`booking`) | 8 / hour | 15 / hour |

If the limiter backend itself errors, checks fail open (logged) so travellers are not locked
out by an outage.

### Mock vs live behaviour

| Area | Live when | Mock behaviour |
| --- | --- | --- |
| Auth + trips + shares + bookings + rate limits | Supabase URL + anon key + service-role key present | Demo accounts (Google button or any email), in-memory store, cookie session |
| Itinerary | `OPENROUTER_API_KEY` + `OPENROUTER_MODEL` and/or `GROQ_API_KEY` + `GROQ_MODEL` | Deterministic sample itinerary, labelled "Sample itinerary - no AI key used"; regenerate produces a different sample day |
| Geocoding + routes | `GEOAPIFY_API_KEY` present | Deterministic illustrative pins around the destination, flagged approximate, no network; no road routes (dashed straight lines only) |
| Map basemap | Always MapLibre; Geoapify vector style when `NEXT_PUBLIC_GEOAPIFY_API_KEY` is set | OpenStreetMap raster tiles via MapLibre |
| Weather | Always Open-Meteo when not forced mock (keyless) | With `MOCK_MODE=true`: deterministic sample weather labelled "Demo weather" |
| Booking email | `RESEND_API_KEY` + `EMAIL_FROM` + `OWNER_EMAIL` | Full email logged on the server with `MOCK EMAIL` header; booking saved with `emailStatus: "mock"` |

### Mobile, theme, accessibility, print

- Mobile-first layouts verified at 390 px with zero horizontal overflow on every page
  (including all four wizard steps).
- Light and dark themes via the navbar toggle (`rw-theme` in local storage), with a no-flash
  theme script.
- Loading, empty, signed-out, error and retry states on `/trips`, `/trips/[id]` and the wizard;
  live regions and labelled icon buttons; dialogs trap focus and close on Escape.
- Print / save PDF styles: the navbar, footer, demo banner, action buttons, booking CTA, map
  and regenerate buttons are hidden; the trip title, summary, day-by-day plan, budget card,
  weather card and preference brief print cleanly on A4 (both owner and shared pages).

---

## Testing

### Unit tests (no network, no keys)

```powershell
npm run test:unit
```

Uses Node's built-in test runner via `tsx` (`tests/unit/*.test.ts`) with stubbed `fetch`:

- `env.test.ts` - mock/live mode resolution for every integration, provider ordering, forced
  `MOCK_MODE`, partial config.
- `ai.test.ts` - request shape (model from env, auth + OpenRouter attribution headers, JSON
  mode), retry/fallback behaviour, non-retryable errors, Zod validation, day-count and numbering
  checks, `AiGenerationError`, zero-network mock mode.
- `geocode.test.ts` - Geoapify geocode/routing parsing, caching, in-flight dedupe, cooldown,
  deterministic mock geocoder, skip reasons, route building/merging.
- `weather.test.ts` - WMO code mapping, mock weather, Open-Meteo geocode + forecast mapping,
  cache, out-of-range/past dates, graceful degradation.
- `mailer.test.ts` - email escaping and content, mock logging, `MOCK_EMAIL_FAIL`, Resend payload
  + headers, API/network failure handling.

### End-to-end checks

Playwright scripts live in `e2e/` (run with Chrome installed: `npx playwright install chrome`
if needed). Start the dev server in mock mode first, then run scripts individually - each uses
fresh mock accounts. Some scripts create trips (and phase 5 uses up its 8/hour booking rate
limit for its own fresh account), so restart the server between repeated full runs to reset
in-memory counters.

```powershell
# Terminal 1
$env:MOCK_MODE="true"; npm run dev

# Terminal 2
node e2e/phase1.mjs        # landing, theme toggle, mobile overflow, console errors
node e2e/phase2.mjs        # sign-in, wizard, generation, budget, regenerate one day
node e2e/phase3.mjs        # MapLibre map: pins, dashed lines, day filter, popups, regenerate sync
node e2e/phase4.mjs        # /trips list, edit, duplicate, share page privacy, revoke, delete, owner-only 404s
node e2e/phase5.mjs        # booking dialog, validation, reference ID, mock email, rate limit, 401/404, mobile
node e2e/phase6.mjs        # demo banner, loading/error states, dark mode, print/PDF, mobile audit on all pages
```

**Email-failure path:** restart the server with `MOCK_EMAIL_FAIL=true` (plus
`MOCK_MODE=true`) and run `node e2e/phase5-fail.mjs` - it checks that the booking is kept,
marked `email_failed`, and the reference ID + warning are still shown.

Also run:

```powershell
npm run lint
npm run typecheck
npm run build
```

### What was verified

- `npm run test:unit` - all unit tests pass with stubbed network calls.
- `npm run lint`, `npm run typecheck`, `npm run build` - clean.
- All six E2E scripts plus `phase5-fail.mjs` pass against the local dev server with
  `MOCK_MODE=true` (mock AI, mock geocoder, mock weather, mock email, mock accounts, MapLibre
  map with OSM tiles).

### Not tested live

Real credentials were **not** available in this environment, so the live integrations were
tested only through unit tests with stubbed providers (and the mode logic):

- **Supabase live** - Google OAuth, email/password, password reset email, token verification,
  Postgres reads/writes and the `consume_rate_limit` RPC against a real project. Run
  `supabase/migrations/0001_initial.sql` first.
- **OpenRouter / Groq live** - real model responses, free-model rate limits and fallback in
  production.
- **Geoapify live** - real geocoding/routing results and the `NEXT_PUBLIC_GEOAPIFY_API_KEY`
  vector map style.
- **Open-Meteo live** - real forecast values (the request/response mapping is unit-tested).
- **Resend live** - real delivery and Reply-To behaviour in an inbox.
- **Vercel** deployment (including function duration limits for long geocoding/routing runs).

---

## Project structure

```
.
├── e2e/                              Playwright scripts (phase1 - phase6, phase5-fail)
├── supabase/migrations/0001_initial.sql  Tables, indexes, RLS policies, consume_rate_limit()
├── tests/unit/                       node:test unit tests (env, ai, geocode, weather, mailer)
├── .env.example                      All environment variables, documented
├── src/
│   ├── proxy.ts                      Next.js proxy: refreshes Supabase session cookies (no-op in mock)
│   ├── app/
│   │   ├── layout.tsx                Fonts, metadata, providers, demo banner, navbar, footer
│   │   ├── globals.css               Editorial "postcard atlas" theme tokens, MapLibre + pins, print styles
│   │   ├── page.tsx                  Landing page
│   │   ├── plan/page.tsx             Multi-step trip wizard
│   │   ├── login/page.tsx            Sign in / sign up / password reset (live + demo)
│   │   ├── reset-password/page.tsx   Choose a new password after recovery link
│   │   ├── trips/page.tsx            "My trips"
│   │   ├── trips/[id]/page.tsx       Owner trip page
│   │   ├── share/[token]/page.tsx    Public read-only shared trip (noindex)
│   │   ├── auth/callback/route.ts    Exchanges Supabase auth code for a session
│   │   └── api/
│   │       ├── auth/mock/route.ts
│   │       ├── generate-trip/route.ts
│   │       └── trips/
│   │           ├── route.ts               GET list
│   │           └── [id]/
│   │               ├── route.ts           GET (trip + weather) / PATCH / DELETE
│   │               ├── regenerate/route.ts
│   │               ├── duplicate/route.ts
│   │               ├── share/route.ts     POST create / DELETE revoke
│   │               └── booking/route.ts
│   ├── components/
│   │   ├── navbar.tsx, footer.tsx, mode-banner.tsx, theme-toggle.tsx, providers.tsx
│   │   ├── trip/
│   │   │   ├── trip-page-client.tsx   Loading / gate / not-found / error states
│   │   │   ├── trip-view.tsx          Owner trip view + actions
│   │   │   ├── trip-days.tsx          Shared itinerary list
│   │   │   ├── trip-map.tsx / trip-map-inner.tsx  MapLibre GL map (client only, numbered day pins)
│   │   │   ├── trip-weather.tsx       Weather outlook card (Open-Meteo / sample)
│   │   │   ├── budget-card.tsx        Budget breakdown + over-budget warning
│   │   │   ├── booking-dialog.tsx     Booking request form + confirmation
│   │   │   ├── edit-trip-dialog.tsx, delete-trip-dialog.tsx, share-dialog.tsx
│   │   │   └── trips-list-client.tsx  /trips list + edit/duplicate/delete
│   │   └── ui/                        shadcn/ui primitives
│   ├── context/auth-context.tsx       useAuth(): Supabase Auth or demo sessions, authedFetch()
│   └── lib/
│       ├── env.ts                     Runtime mode detection (mock vs live) + status
│       ├── auth-server.ts             Supabase access-token / cookie verification or mock cookie
│       ├── supabase/admin.ts, server.ts  Supabase clients (service-role admin, @supabase/ssr server)
│       ├── store.ts, mock-store.ts, session.ts, ids.ts
│       ├── schemas.ts, zod-errors.ts   Zod schemas shared by API + client
│       ├── api.ts                     JSON/error helpers, public origin, client IP
│       ├── ai/                        OpenRouter/Groq client, service (retry + fallback + Zod),
│       │                              prompts, JSON schemas, mock generator, orchestrator
│       ├── places/geoapify.ts         Geoapify geocode + routing REST client
│       ├── geocode.ts                 Queue, cache, cooldown, mock illustrative offsets
│       ├── routing.ts                 Optional per-day road routes (Geoapify only)
│       ├── map-style.ts               Geoapify style URL or OpenStreetMap raster fallback
│       ├── weather.ts                 Open-Meteo forecast + deterministic mock weather
│       ├── budget.ts                  Code-computed budget totals / per-person / over-budget
│       ├── public-trip.ts             Scrubbed public projection + skipped-place descriptions
│       ├── mailer.ts                  Booking email build + Resend API / mock logging
│       ├── rate-limit.ts              Per-user + per-IP limits (Postgres RPC / memory)
│       ├── trips-service.ts           Generate/save, regenerate day, edit patch, AI error copy
│       └── dates.ts, options.ts, utils.ts
└── package.json
```

---

## Known limitations

- Prices, durations, opening times and map positions are planning estimates - not quotes,
  confirmed reservations or exact addresses. Always verify before travelling.
- Map dashed lines are straight sequence lines showing visiting order per day - **not roads,
  walking routes or travel times**. Solid lines are Geoapify's driving-route estimates and only
  appear in live Geoapify mode.
- Weather is an Open-Meteo forecast estimate, only available for dates within roughly 16 days
  of today; sample weather in demo mode is not real.
- Share links are read-only; the recipient cannot request a booking or edit.
- Booking requests have no admin dashboard - the travel desk works from the email inbox (and the
  `bookings` table).
- Mock mode is single-process, in-memory, and resets on restart; it is not for production or
  multi-instance hosting.
- If the rate-limit store is unavailable, limits fail open (requests are logged).
- Geocoding treats places by name/destination; multiple branches or common names may point to
  the neighbourhood or a different matching place. Check pins before relying on them.
- OpenRouter free models and Groq free-tier limits change over time; pick a current model ID in
  env if a provider starts rejecting requests. The fallback chain keeps working as long as one
  provider is valid.
- Open-Meteo's free tier is for non-commercial use; review their terms for commercial launches.
