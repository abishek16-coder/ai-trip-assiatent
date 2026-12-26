import { neon } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL;

export const sql = databaseUrl ? neon(databaseUrl) : null;

export function requireSql() {
  if (!sql) {
    throw new Error(
      "Neon is not configured. Set DATABASE_URL in .env.local and restart the development server."
    );
  }
  return sql;
}

export async function ensureDatabase() {
  const db = requireSql();
  await db`CREATE TABLE IF NOT EXISTS trips (
    id text PRIMARY KEY,
    user_id text NOT NULL,
    form_data jsonb NOT NULL,
    trip_data jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE IF NOT EXISTS bookings (
    id text PRIMARY KEY,
    user_id text NOT NULL,
    trip_id text NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    destination text NOT NULL,
    full_name text NOT NULL,
    email text NOT NULL,
    phone text NOT NULL,
    travel_date date NOT NULL,
    travelers integer NOT NULL,
    preferred_hotel text NOT NULL,
    special_requests text,
    status text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE IF NOT EXISTS generation_limits (
    user_id text NOT NULL,
    day date NOT NULL,
    count integer NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day)
  )`;
}
