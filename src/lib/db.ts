import { Pool } from "pg";
import { getRuntimeConfig } from "./env";

/**
 * Server-only Neon Postgres connection pool + idempotent schema bootstrap.
 * Automatically creates tables on first query if they don't exist yet.
 */

type DbGlobals = typeof globalThis & {
  __roamwisePgPool?: { url: string; pool: Pool };
  __roamwiseSchemaReady?: Promise<void>;
};

const SCHEMA_SQL = `
create table if not exists users (
  id text primary key,
  email text not null unique,
  name text not null,
  picture text,
  password_hash text,
  provider text not null default 'password',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists trips (
  id text primary key,
  owner_uid text not null references users (id) on delete cascade,
  title text not null,
  source text not null,
  summary text not null,
  input jsonb not null,
  days jsonb not null,
  ai_budget jsonb not null,
  budget jsonb not null,
  places jsonb not null default '[]'::jsonb,
  skipped_places jsonb not null default '[]'::jsonb,
  routes jsonb not null default '[]'::jsonb,
  share_token text unique,
  share_created_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trips_owner_created_idx on trips (owner_uid, created_at desc);

create table if not exists shares (
  token text primary key,
  trip_id text not null references trips (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists shares_trip_idx on shares (trip_id);

create table if not exists bookings (
  id text primary key,
  reference_id text not null unique,
  trip_id text not null references trips (id) on delete cascade,
  uid text not null references users (id) on delete cascade,
  name text not null,
  phone text not null,
  email text not null,
  travellers integer not null check (travellers between 1 and 20),
  preferred_dates text not null,
  notes text not null default '',
  consent boolean not null default true,
  status text not null default 'new',
  email_status text not null default 'pending',
  email_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bookings_trip_idx on bookings (trip_id);
create index if not exists bookings_uid_created_idx on bookings (uid, created_at desc);

create table if not exists rate_limits (
  bucket_key text primary key,
  count integer not null default 0,
  window_start bigint not null,
  expires_at timestamptz not null
);
`;

export function getPool(): Pool {
  const config = getRuntimeConfig();
  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is not configured.");
  }
  const g = globalThis as DbGlobals;
  if (g.__roamwisePgPool && g.__roamwisePgPool.url === config.databaseUrl) {
    return g.__roamwisePgPool.pool;
  }
  if (g.__roamwisePgPool) {
    void g.__roamwisePgPool.pool.end().catch(() => undefined);
    g.__roamwiseSchemaReady = undefined;
  }
  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  g.__roamwisePgPool = { url: config.databaseUrl, pool };
  return pool;
}

export async function ensureDbReady(): Promise<Pool> {
  const pool = getPool();
  const g = globalThis as DbGlobals;
  if (!g.__roamwiseSchemaReady) {
    g.__roamwiseSchemaReady = pool
      .query(SCHEMA_SQL)
      .then(() => undefined)
      .catch((error) => {
        g.__roamwiseSchemaReady = undefined;
        throw error;
      });
  }
  await g.__roamwiseSchemaReady;
  return pool;
}
