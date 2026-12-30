import { ensureDbReady } from "./db";
import { getRuntimeConfig } from "./env";
import { newBookingReference, newId, newShareToken } from "./ids";
import { cloneData, getMockStore } from "./mock-store";
import { toPublicTrip, type PublicTrip } from "./public-trip";
import {
  bookingSchema,
  shareTokenSchema,
  tripSchema,
  type Booking,
  type BookingRequest,
  type BookingStatus,
  type EmailStatus,
  type Trip,
} from "./schemas";

/**
 * Data access layer. Every function transparently uses either:
 *  - Neon PostgreSQL via `pg` (live mode), or
 *  - the in-memory mock store (mock mode, no keys needed).
 *
 * All trip reads/writes are scoped to the owner uid in code.
 */

export type NewTripData = Omit<
  Trip,
  "id" | "ownerUid" | "createdAt" | "updatedAt" | "shareToken" | "shareCreatedAt"
>;

export type TripPatch = Partial<Omit<Trip, "id" | "ownerUid" | "createdAt">>;

export type ShareInfo = { token: string; createdAt: string };

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export type DbUser = {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  passwordHash: string | null;
  provider: "google" | "password";
};

type TripRow = {
  id: string;
  owner_uid: string;
  title: string;
  source: string;
  summary: string;
  input: unknown;
  days: unknown;
  ai_budget: unknown;
  budget: unknown;
  places: unknown;
  skipped_places: unknown;
  routes: unknown;
  share_token: string | null;
  share_created_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
};

type BookingRow = {
  id: string;
  reference_id: string;
  trip_id: string;
  uid: string;
  name: string;
  phone: string;
  email: string;
  travellers: number;
  preferred_dates: string;
  notes: string;
  consent: boolean;
  status: string;
  email_status: string;
  email_error: string | null;
  created_at: string | Date;
  updated_at: string | Date;
};

function toIsoString(value: unknown, fallback = new Date().toISOString()): string {
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  return fallback;
}

function tripRowToTrip(row: TripRow): Trip | null {
  const parsed = tripSchema.safeParse({
    id: row.id,
    ownerUid: row.owner_uid,
    title: row.title,
    source: row.source,
    summary: row.summary,
    input: row.input,
    days: row.days,
    aiBudget: row.ai_budget,
    budget: row.budget,
    places: row.places,
    skippedPlaces: row.skipped_places,
    routes: row.routes ?? [],
    shareToken: row.share_token,
    shareCreatedAt: row.share_created_at ? toIsoString(row.share_created_at) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  });
  if (!parsed.success) {
    console.warn(`[store] Ignoring malformed trip document (${row.id}):`, parsed.error.issues[0]?.message);
    return null;
  }
  return parsed.data;
}

function bookingRowToBooking(row: BookingRow): Booking | null {
  const parsed = bookingSchema.safeParse({
    id: row.id,
    referenceId: row.reference_id,
    tripId: row.trip_id,
    uid: row.uid,
    name: row.name,
    phone: row.phone,
    email: row.email,
    travellers: row.travellers,
    preferredDates: row.preferred_dates,
    notes: row.notes,
    consent: row.consent,
    status: row.status,
    emailStatus: row.email_status,
    emailError: row.email_error,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  });
  if (!parsed.success) {
    console.warn(`[store] Ignoring malformed booking document (${row.id}):`, parsed.error.issues[0]?.message);
    return null;
  }
  return parsed.data;
}

/* -------------------------------------------------------------------------- */
/*                                   Users                                    */
/* -------------------------------------------------------------------------- */

export async function findUserByEmail(email: string): Promise<DbUser | null> {
  const pool = await ensureDbReady();
  const normalized = email.trim().toLowerCase();
  const { rows } = await pool.query<{
    id: string;
    email: string;
    name: string;
    picture: string | null;
    password_hash: string | null;
    provider: string;
  }>("select id, email, name, picture, password_hash, provider from users where email = $1 limit 1", [normalized]);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    picture: row.picture,
    passwordHash: row.password_hash,
    provider: row.provider === "google" ? "google" : "password",
  };
}

export async function createPasswordUser(params: {
  email: string;
  name: string;
  passwordHash: string;
}): Promise<DbUser> {
  const pool = await ensureDbReady();
  const id = newId();
  const normalized = params.email.trim().toLowerCase();
  const { rows } = await pool.query<{
    id: string;
    email: string;
    name: string;
    picture: string | null;
    password_hash: string | null;
    provider: string;
  }>(
    `insert into users (id, email, name, password_hash, provider)
     values ($1, $2, $3, $4, 'password')
     returning id, email, name, picture, password_hash, provider`,
    [id, normalized, params.name.trim(), params.passwordHash],
  );
  const row = rows[0];
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    picture: row.picture,
    passwordHash: row.password_hash,
    provider: "password",
  };
}

export async function upsertGoogleUser(params: {
  email: string;
  name: string;
  picture: string | null;
}): Promise<DbUser> {
  const pool = await ensureDbReady();
  const id = newId();
  const normalized = params.email.trim().toLowerCase();
  const { rows } = await pool.query<{
    id: string;
    email: string;
    name: string;
    picture: string | null;
    password_hash: string | null;
    provider: string;
  }>(
    `insert into users (id, email, name, picture, provider)
     values ($1, $2, $3, $4, 'google')
     on conflict (email) do update
       set name = excluded.name,
           picture = coalesce(excluded.picture, users.picture),
           updated_at = now()
     returning id, email, name, picture, password_hash, provider`,
    [id, normalized, params.name.trim() || normalized, params.picture],
  );
  const row = rows[0];
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    picture: row.picture,
    passwordHash: row.password_hash,
    provider: "google",
  };
}

/* -------------------------------------------------------------------------- */
/*                                   Trips                                    */
/* -------------------------------------------------------------------------- */

export async function createTrip(ownerUid: string, data: NewTripData): Promise<Trip> {
  const now = new Date().toISOString();
  const trip = tripSchema.parse({
    ...data,
    routes: data.routes ?? [],
    id: newId(),
    ownerUid,
    createdAt: now,
    updatedAt: now,
    shareToken: null,
    shareCreatedAt: null,
  });

  if (getRuntimeConfig().mock) {
    const store = getMockStore();
    store.trips.set(trip.id, cloneData(trip));
    return cloneData(trip);
  }

  const pool = await ensureDbReady();
  const { rows } = await pool.query<TripRow>(
    `insert into trips (
       id, owner_uid, title, source, summary, input, days, ai_budget, budget,
       places, skipped_places, routes, share_token, share_created_at, created_at, updated_at
     ) values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb, $12::jsonb, $13, $14, $15, $16)
     returning *`,
    [
      trip.id,
      trip.ownerUid,
      trip.title,
      trip.source,
      trip.summary,
      JSON.stringify(trip.input),
      JSON.stringify(trip.days),
      JSON.stringify(trip.aiBudget),
      JSON.stringify(trip.budget),
      JSON.stringify(trip.places),
      JSON.stringify(trip.skippedPlaces),
      JSON.stringify(trip.routes),
      trip.shareToken,
      trip.shareCreatedAt,
      trip.createdAt,
      trip.updatedAt,
    ],
  );
  const saved = rows[0] ? tripRowToTrip(rows[0]) : null;
  if (!saved) throw new Error("[store] create trip returned an unreadable row");
  return saved;
}

export async function listTrips(ownerUid: string): Promise<Trip[]> {
  if (getRuntimeConfig().mock) {
    return [...getMockStore().trips.values()]
      .filter((trip) => trip.ownerUid === ownerUid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((trip) => cloneData(trip));
  }

  const pool = await ensureDbReady();
  const { rows } = await pool.query<TripRow>(
    "select * from trips where owner_uid = $1 order by created_at desc",
    [ownerUid],
  );

  const trips: Trip[] = [];
  for (const row of rows) {
    const trip = tripRowToTrip(row);
    if (trip && trip.ownerUid === ownerUid) trips.push(trip);
  }
  return trips.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getTrip(ownerUid: string, tripId: string): Promise<Trip | null> {
  if (!tripId) return null;

  if (getRuntimeConfig().mock) {
    const trip = getMockStore().trips.get(tripId);
    if (!trip || trip.ownerUid !== ownerUid) return null;
    return cloneData(trip);
  }

  const pool = await ensureDbReady();
  const { rows } = await pool.query<TripRow>(
    "select * from trips where id = $1 and owner_uid = $2 limit 1",
    [tripId, ownerUid],
  );
  if (!rows[0]) return null;
  const trip = tripRowToTrip(rows[0]);
  if (!trip || trip.ownerUid !== ownerUid) return null;
  return trip;
}

/** Internal lookup without an owner check. Never expose this directly via an API route. */
export async function getTripById(tripId: string): Promise<Trip | null> {
  if (!tripId) return null;

  if (getRuntimeConfig().mock) {
    const trip = getMockStore().trips.get(tripId);
    return trip ? cloneData(trip) : null;
  }

  const pool = await ensureDbReady();
  const { rows } = await pool.query<TripRow>("select * from trips where id = $1 limit 1", [tripId]);
  if (!rows[0]) return null;
  return tripRowToTrip(rows[0]);
}

export async function updateTrip(ownerUid: string, tripId: string, patch: TripPatch): Promise<Trip | null> {
  const current = await getTrip(ownerUid, tripId);
  if (!current) return null;

  const next = tripSchema.parse({
    ...current,
    ...patch,
    id: current.id,
    ownerUid: current.ownerUid,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString(),
  });

  if (getRuntimeConfig().mock) {
    getMockStore().trips.set(next.id, cloneData(next));
    return cloneData(next);
  }

  const pool = await ensureDbReady();
  const { rows } = await pool.query<TripRow>(
    `update trips set
       title = $1,
       source = $2,
       summary = $3,
       input = $4::jsonb,
       days = $5::jsonb,
       ai_budget = $6::jsonb,
       budget = $7::jsonb,
       places = $8::jsonb,
       skipped_places = $9::jsonb,
       routes = $10::jsonb,
       share_token = $11,
       share_created_at = $12,
       updated_at = $13
     where id = $14 and owner_uid = $15
     returning *`,
    [
      next.title,
      next.source,
      next.summary,
      JSON.stringify(next.input),
      JSON.stringify(next.days),
      JSON.stringify(next.aiBudget),
      JSON.stringify(next.budget),
      JSON.stringify(next.places),
      JSON.stringify(next.skippedPlaces),
      JSON.stringify(next.routes),
      next.shareToken,
      next.shareCreatedAt,
      next.updatedAt,
      next.id,
      ownerUid,
    ],
  );
  if (!rows[0]) return null;
  return tripRowToTrip(rows[0]);
}

export async function deleteTrip(ownerUid: string, tripId: string): Promise<boolean> {
  if (getRuntimeConfig().mock) {
    const store = getMockStore();
    const trip = store.trips.get(tripId);
    if (!trip || trip.ownerUid !== ownerUid) return false;
    if (trip.shareToken) store.shares.delete(trip.shareToken);
    store.trips.delete(tripId);
    return true;
  }

  const pool = await ensureDbReady();
  const { rowCount } = await pool.query("delete from trips where id = $1 and owner_uid = $2", [tripId, ownerUid]);
  return (rowCount ?? 0) > 0;
}

export async function duplicateTrip(ownerUid: string, tripId: string): Promise<Trip | null> {
  const original = await getTrip(ownerUid, tripId);
  if (!original) return null;

  const copyTitleBase = original.title.slice(0, 125).trim();
  return createTrip(ownerUid, {
    title: `${copyTitleBase} (copy)`,
    source: original.source,
    summary: original.summary,
    input: original.input,
    days: original.days,
    aiBudget: original.aiBudget,
    budget: original.budget,
    places: original.places,
    skippedPlaces: original.skippedPlaces,
    routes: original.routes,
  });
}

/* -------------------------------------------------------------------------- */
/*                              Share links                                   */
/* -------------------------------------------------------------------------- */

export async function ensureShare(ownerUid: string, tripId: string): Promise<ShareInfo | null> {
  const trip = await getTrip(ownerUid, tripId);
  if (!trip) return null;

  const config = getRuntimeConfig();

  if (trip.shareToken) {
    if (config.mock) {
      const existing = getMockStore().shares.get(trip.shareToken);
      if (existing && existing.tripId === tripId) {
        return { token: existing.token, createdAt: existing.createdAt };
      }
    } else {
      const pool = await ensureDbReady();
      const { rows } = await pool.query<{ token: string; trip_id: string; created_at: string | Date }>(
        "select token, trip_id, created_at from shares where token = $1 and trip_id = $2 limit 1",
        [trip.shareToken, tripId],
      );
      if (rows[0]) {
        return {
          token: trip.shareToken,
          createdAt: toIsoString(rows[0].created_at, trip.shareCreatedAt ?? new Date().toISOString()),
        };
      }
    }
  }

  const token = newShareToken();
  const createdAt = new Date().toISOString();

  if (config.mock) {
    const store = getMockStore();
    store.shares.set(token, { token, tripId, createdAt });
    const updated: Trip = { ...trip, shareToken: token, shareCreatedAt: createdAt, updatedAt: createdAt };
    store.trips.set(updated.id, cloneData(updated));
    return { token, createdAt };
  }

  const pool = await ensureDbReady();
  await pool.query("insert into shares (token, trip_id, created_at) values ($1, $2, $3)", [token, tripId, createdAt]);
  try {
    await pool.query(
      "update trips set share_token = $1, share_created_at = $2, updated_at = $3 where id = $4 and owner_uid = $5",
      [token, createdAt, createdAt, tripId, ownerUid],
    );
  } catch (error) {
    await pool.query("delete from shares where token = $1", [token]).catch(() => undefined);
    throw error;
  }
  return { token, createdAt };
}

export async function revokeShare(ownerUid: string, tripId: string): Promise<Trip | null> {
  const trip = await getTrip(ownerUid, tripId);
  if (!trip) return null;
  if (!trip.shareToken) return trip;

  const config = getRuntimeConfig();
  const token = trip.shareToken;
  const now = new Date().toISOString();

  if (config.mock) {
    const store = getMockStore();
    store.shares.delete(token);
    const updated: Trip = { ...trip, shareToken: null, shareCreatedAt: null, updatedAt: now };
    store.trips.set(updated.id, cloneData(updated));
    return cloneData(updated);
  }

  const pool = await ensureDbReady();
  await pool.query("delete from shares where token = $1", [token]);
  await pool.query(
    "update trips set share_token = null, share_created_at = null, updated_at = $1 where id = $2 and owner_uid = $3",
    [now, tripId, ownerUid],
  );
  return { ...trip, shareToken: null, shareCreatedAt: null, updatedAt: now };
}

/**
 * Resolve a public share token to a sanitised read-only trip.
 * Returns null for unknown, malformed or revoked tokens.
 */
export async function getSharedTrip(token: string): Promise<PublicTrip | null> {
  if (!shareTokenSchema.safeParse(token).success) return null;

  if (getRuntimeConfig().mock) {
    const store = getMockStore();
    const share = store.shares.get(token);
    if (!share) return null;
    const trip = store.trips.get(share.tripId);
    if (!trip || trip.shareToken !== token) return null;
    return toPublicTrip(trip);
  }

  const pool = await ensureDbReady();
  const { rows: shareRows } = await pool.query<{ trip_id: string }>(
    "select trip_id from shares where token = $1 limit 1",
    [token],
  );
  const tripId = shareRows[0]?.trip_id;
  if (!tripId) return null;

  const { rows: tripRows } = await pool.query<TripRow>("select * from trips where id = $1 limit 1", [tripId]);
  if (!tripRows[0]) return null;
  const trip = tripRowToTrip(tripRows[0]);
  if (!trip || trip.shareToken !== token) return null;
  return toPublicTrip(trip);
}

export async function listShareRecords(ownerUid: string): Promise<ShareInfo[]> {
  if (getRuntimeConfig().mock) {
    const store = getMockStore();
    return [...store.trips.values()]
      .filter((trip) => trip.ownerUid === ownerUid && trip.shareToken)
      .map((trip) => ({ token: trip.shareToken as string, createdAt: trip.shareCreatedAt ?? trip.updatedAt }));
  }
  const trips = await listTrips(ownerUid);
  return trips
    .filter((trip) => trip.shareToken)
    .map((trip) => ({ token: trip.shareToken as string, createdAt: trip.shareCreatedAt ?? trip.updatedAt }));
}

/* -------------------------------------------------------------------------- */
/*                            Booking requests                                */
/* -------------------------------------------------------------------------- */

export async function createBooking(uid: string, trip: Trip, request: BookingRequest): Promise<Booking> {
  const now = new Date().toISOString();
  const booking = bookingSchema.parse({
    id: newId(),
    referenceId: newBookingReference(),
    tripId: trip.id,
    uid,
    name: request.name,
    phone: request.phone,
    email: request.email,
    travellers: request.travellers,
    preferredDates: request.preferredDates,
    notes: request.notes ?? "",
    consent: true,
    status: "new",
    emailStatus: "pending",
    emailError: null,
    createdAt: now,
    updatedAt: now,
  });

  if (getRuntimeConfig().mock) {
    getMockStore().bookings.set(booking.id, cloneData(booking));
    return cloneData(booking);
  }

  const pool = await ensureDbReady();
  await pool.query(
    `insert into bookings (
       id, reference_id, trip_id, uid, name, phone, email, travellers,
       preferred_dates, notes, consent, status, email_status, email_error, created_at, updated_at
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
    [
      booking.id,
      booking.referenceId,
      booking.tripId,
      booking.uid,
      booking.name,
      booking.phone,
      booking.email,
      booking.travellers,
      booking.preferredDates,
      booking.notes,
      booking.consent,
      booking.status,
      booking.emailStatus,
      booking.emailError,
      booking.createdAt,
      booking.updatedAt,
    ],
  );
  return booking;
}

export async function markBookingEmail(
  bookingId: string,
  result: { status: BookingStatus; emailStatus: EmailStatus; emailError: string | null },
): Promise<Booking | null> {
  const now = new Date().toISOString();

  if (getRuntimeConfig().mock) {
    const store = getMockStore();
    const existing = store.bookings.get(bookingId);
    if (!existing) return null;
    const updated: Booking = {
      ...existing,
      status: result.status,
      emailStatus: result.emailStatus,
      emailError: result.emailError,
      updatedAt: now,
    };
    store.bookings.set(bookingId, cloneData(updated));
    return cloneData(updated);
  }

  const pool = await ensureDbReady();
  const { rows } = await pool.query<BookingRow>(
    `update bookings
     set status = $1, email_status = $2, email_error = $3, updated_at = $4
     where id = $5
     returning *`,
    [result.status, result.emailStatus, result.emailError, now, bookingId],
  );
  if (!rows[0]) return null;
  return bookingRowToBooking(rows[0]);
}

/* -------------------------------------------------------------------------- */
/*                      Postgres-backed rate limits                           */
/* -------------------------------------------------------------------------- */

export async function consumeRateLimit(bucketKey: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const now = Date.now();

  if (getRuntimeConfig().mock) {
    const windowStart = Math.floor(now / windowMs) * windowMs;
    const windowEnd = windowStart + windowMs;
    const store = getMockStore();
    const entry = store.rateLimits.get(bucketKey);
    if (!entry || entry.windowStart !== windowStart) {
      store.rateLimits.set(bucketKey, { count: 1, windowStart });
      return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSeconds: 0 };
    }
    if (entry.count >= limit) {
      return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((windowEnd - now) / 1000)) };
    }
    entry.count += 1;
    return { allowed: true, remaining: Math.max(0, limit - entry.count), retryAfterSeconds: 0 };
  }

  const pool = await ensureDbReady();
  const safeWindowMs = Math.max(1, windowMs);
  const windowStart = Math.floor(now / safeWindowMs) * safeWindowMs;
  const windowEnd = windowStart + safeWindowMs;
  const expiresAt = new Date(windowEnd).toISOString();

  const { rows } = await pool.query<{ count: number }>(
    `insert into rate_limits as rl (bucket_key, count, window_start, expires_at)
     values ($1, 1, $2, $3)
     on conflict (bucket_key) do update
       set count = case when rl.window_start = excluded.window_start then rl.count + 1 else 1 end,
           window_start = excluded.window_start,
           expires_at = excluded.expires_at
     returning count`,
    [bucketKey, windowStart, expiresAt],
  );

  const count = Number(rows[0]?.count ?? 1);
  if (count > limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((windowEnd - now) / 1000)),
    };
  }
  return {
    allowed: true,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: 0,
  };
}
