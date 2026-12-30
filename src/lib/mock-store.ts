import type { Booking, Trip } from "./schemas";

/**
 * In-memory fallback used when the database is not configured (mock mode).
 * Data lives on globalThis so it survives Next.js dev hot reloads, but it is
 * wiped whenever the server process restarts. Never used in live mode.
 */

export type MockShareRecord = { token: string; tripId: string; createdAt: string };
export type MockRateEntry = { count: number; windowStart: number };

export type MockStore = {
  trips: Map<string, Trip>;
  shares: Map<string, MockShareRecord>;
  bookings: Map<string, Booking>;
  rateLimits: Map<string, MockRateEntry>;
};

type GlobalWithStore = typeof globalThis & { __roamwiseMockStore?: MockStore };

export function getMockStore(): MockStore {
  const globalStore = globalThis as GlobalWithStore;
  if (!globalStore.__roamwiseMockStore) {
    globalStore.__roamwiseMockStore = {
      trips: new Map<string, Trip>(),
      shares: new Map<string, MockShareRecord>(),
      bookings: new Map<string, Booking>(),
      rateLimits: new Map<string, MockRateEntry>(),
    };
  }
  return globalStore.__roamwiseMockStore;
}

/** Deep copy so callers cannot mutate stored data by reference. */
export function cloneData<T>(value: T): T {
  return structuredClone(value);
}
