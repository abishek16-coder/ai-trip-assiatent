import { getRuntimeConfig } from "./env";
import { getAdminDb } from "./firebase-admin";
import { newBookingReference, newId, newShareToken } from "./ids";
import { cloneData, getMockStore, type MockShareRecord } from "./mock-store";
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
 *  - Firestore via the Admin SDK (live mode), or
 *  - the in-memory mock store (mock mode, no keys needed).
 *
 * All trip reads/writes are scoped to the owner uid in code; Firestore
 * security rules (firestore.rules) additionally deny direct client access.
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

function tripsCollection() {
  return getAdminDb().collection("trips");
}

function parseTrip(data: unknown, context: string): Trip | null {
  const parsed = tripSchema.safeParse(data);
  if (!parsed.success) {
    console.warn(`[store] Ignoring malformed trip document (${context}):`, parsed.error.issues[0]?.message);
    return null;
  }
  return parsed.data;
}

/* -------------------------------------------------------------------------- */
/*                                   Trips                                    */
/* -------------------------------------------------------------------------- */

export async function createTrip(ownerUid: string, data: NewTripData): Promise<Trip> {
  const now = new Date().toISOString();
  const trip = tripSchema.parse({
    ...data,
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

  await tripsCollection().doc(trip.id).set(trip);
  return trip;
}

export async function listTrips(ownerUid: string): Promise<Trip[]> {
  if (getRuntimeConfig().mock) {
    return [...getMockStore().trips.values()]
      .filter((trip) => trip.ownerUid === ownerUid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((trip) => cloneData(trip));
  }

  // Only an equality filter is used so Firestore needs no composite index;
  // sorting is done here because one user's trip list is small.
  const snapshot = await tripsCollection().where("ownerUid", "==", ownerUid).get();
  const trips: Trip[] = [];
  snapshot.forEach((doc) => {
    const trip = parseTrip(doc.data(), doc.id);
    if (trip && trip.ownerUid === ownerUid) trips.push(trip);
  });
  return trips.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getTrip(ownerUid: string, tripId: string): Promise<Trip | null> {
  if (!tripId) return null;

  if (getRuntimeConfig().mock) {
    const trip = getMockStore().trips.get(tripId);
    if (!trip || trip.ownerUid !== ownerUid) return null;
    return cloneData(trip);
  }

  const doc = await tripsCollection().doc(tripId).get();
  if (!doc.exists) return null;
  const trip = parseTrip(doc.data(), doc.id);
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

  const doc = await tripsCollection().doc(tripId).get();
  if (!doc.exists) return null;
  return parseTrip(doc.data(), doc.id);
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

  await tripsCollection().doc(next.id).set(next);
  return next;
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

  const trip = await getTrip(ownerUid, tripId);
  if (!trip) return false;
  const db = getAdminDb();
  const batch = db.batch();
  if (trip.shareToken) batch.delete(db.collection("shares").doc(trip.shareToken));
  batch.delete(tripsCollection().doc(tripId));
  await batch.commit();
  return true;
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
  });
}

/* -------------------------------------------------------------------------- */
/*                              Share links                                   */
/* -------------------------------------------------------------------------- */

export async function ensureShare(ownerUid: string, tripId: string): Promise<ShareInfo | null> {
  const trip = await getTrip(ownerUid, tripId);
  if (!trip) return null;

  const config = getRuntimeConfig();

  // Reuse the existing link so pressing "create" twice does not break a link
  // that was already sent to someone.
  if (trip.shareToken) {
    if (config.mock) {
      const existing = getMockStore().shares.get(trip.shareToken);
      if (existing && existing.tripId === tripId) {
        return { token: existing.token, createdAt: existing.createdAt };
      }
    } else {
      const existingDoc = await getAdminDb().collection("shares").doc(trip.shareToken).get();
      if (existingDoc.exists && (existingDoc.data() as { tripId?: string }).tripId === tripId) {
        return { token: trip.shareToken, createdAt: trip.shareCreatedAt ?? new Date().toISOString() };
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

  const db = getAdminDb();
  const batch = db.batch();
  batch.set(db.collection("shares").doc(token), { tripId, createdAt });
  batch.update(tripsCollection().doc(tripId), { shareToken: token, shareCreatedAt: createdAt, updatedAt: createdAt });
  await batch.commit();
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

  const db = getAdminDb();
  const batch = db.batch();
  batch.delete(db.collection("shares").doc(token));
  batch.update(tripsCollection().doc(tripId), { shareToken: null, shareCreatedAt: null, updatedAt: now });
  await batch.commit();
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

  const db = getAdminDb();
  const shareDoc = await db.collection("shares").doc(token).get();
  if (!shareDoc.exists) return null;
  const share = shareDoc.data() as Partial<MockShareRecord> | undefined;
  if (!share || typeof share.tripId !== "string") return null;

  const tripDoc = await db.collection("trips").doc(share.tripId).get();
  if (!tripDoc.exists) return null;
  const trip = parseTrip(tripDoc.data(), tripDoc.id);
  if (!trip || trip.shareToken !== token) return null;
  return toPublicTrip(trip);
}

export async function listShareRecords(ownerUid: string): Promise<ShareInfo[]> {
  // Used by tests/diagnostics: share records are not listed to clients directly.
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
    // Saved as a new request first; email delivery updates the status below.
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

  await getAdminDb().collection("bookings").doc(booking.id).set(booking);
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

  const ref = getAdminDb().collection("bookings").doc(bookingId);
  const doc = await ref.get();
  if (!doc.exists) return null;
  await ref.update({
    status: result.status,
    emailStatus: result.emailStatus,
    emailError: result.emailError,
    updatedAt: now,
  });
  const parsed = bookingSchema.safeParse({ ...doc.data(), ...result, updatedAt: now });
  return parsed.success ? parsed.data : null;
}

/* -------------------------------------------------------------------------- */
/*                         Firestore-backed rate limits                       */
/* -------------------------------------------------------------------------- */

/**
 * Fixed-window counter stored in Firestore so limits hold across serverless
 * instances (mock mode uses an in-memory map). Callers should catch errors and
 * decide how to degrade; see lib/rate-limit.ts.
 */
export async function consumeRateLimit(bucketKey: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const windowEnd = windowStart + windowMs;

  if (getRuntimeConfig().mock) {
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

  const db = getAdminDb();
  const ref = db.collection("rateLimits").doc(bucketKey);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.exists ? (snapshot.data() as { count?: unknown; windowStart?: unknown }) : undefined;
    const currentCount = typeof data?.count === "number" ? data.count : 0;

    if (!snapshot.exists || data?.windowStart !== windowStart) {
      transaction.set(ref, {
        count: 1,
        windowStart,
        expiresAt: new Date(windowEnd),
      });
      return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSeconds: 0 };
    }

    if (currentCount >= limit) {
      return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((windowEnd - now) / 1000)) };
    }

    transaction.update(ref, { count: currentCount + 1 });
    return { allowed: true, remaining: Math.max(0, limit - currentCount - 1), retryAfterSeconds: 0 };
  });
}
