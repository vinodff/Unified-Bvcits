// CampusBridge schema. Plain PostgreSQL, idempotent (IF NOT EXISTS), so the
// same DDL runs against the docker-compose Postgres and the embedded PGlite
// used for local dev and tests.
//
// Sensitive columns (password_hash, phone, roll_no, telegram_chat_id) live on
// cb_users and are NEVER selected by the public mappers — see users.ts.

export const SCHEMA_SQL = `
create table if not exists cb_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  full_name text not null,
  role text not null check (role in ('student','staff','hod','admin')),
  department text,
  study_year int,
  phone text,
  roll_no text,
  skills text[] not null default '{}',
  interests text[] not null default '{}',
  preferred_lang text not null default 'en',
  telegram_chat_id text,
  created_at timestamptz not null default now()
);

create table if not exists cb_circulars (
  id uuid primary key default gen_random_uuid(),
  ref_no text unique,
  title text not null,
  subject text not null,
  body text not null,
  department text not null,
  audience text not null,
  category text not null,
  status text not null,
  version int not null default 1,
  request jsonb not null,
  draft_source text not null,
  draft_ms int not null,
  requested_by uuid not null references cb_users(id),
  approved_by uuid references cb_users(id),
  approved_at timestamptz,
  rejected_by uuid references cb_users(id),
  rejected_reason text,
  publish_at timestamptz,
  published_at timestamptz,
  channels text[] not null default '{portal,telegram}',
  channel_results jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cb_circulars_status_idx on cb_circulars (status, publish_at);

create table if not exists cb_circular_events (
  id bigserial primary key,
  circular_id uuid not null references cb_circulars(id) on delete cascade,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  from_status text,
  to_status text,
  version int,
  changes jsonb,
  note text
);
create index if not exists cb_circular_events_idx on cb_circular_events (circular_id, at);

create table if not exists cb_counters (
  key text primary key,
  value int not null
);

create table if not exists cb_audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  actor_role text,
  action text not null,
  target_type text,
  target_id text,
  outcome text not null default 'success',
  details jsonb,
  ip_hash text
);
create index if not exists cb_audit_at_idx on cb_audit_log (at desc);

create table if not exists cb_opportunities (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  external_id text not null,
  title text not null,
  organization text not null,
  kind text not null,
  description text not null default '',
  skills text[] not null default '{}',
  location text,
  mode text,
  eligibility text,
  years int[] not null default '{}',
  branches text[] not null default '{}',
  deadline date,
  apply_url text not null,
  is_sample boolean not null default false,
  fetched_at timestamptz not null default now(),
  unique (source, external_id)
);

create table if not exists cb_feed_runs (
  id bigserial primary key,
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null,
  fetched int not null default 0,
  upserted int not null default 0,
  error text
);

create table if not exists cb_saved_opportunities (
  user_id uuid not null references cb_users(id) on delete cascade,
  opportunity_id uuid not null references cb_opportunities(id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);

create table if not exists cb_reminders (
  id bigserial primary key,
  user_id uuid not null references cb_users(id) on delete cascade,
  opportunity_id uuid not null references cb_opportunities(id) on delete cascade,
  kind text not null,
  sent_at timestamptz not null default now(),
  channels jsonb not null default '{}'::jsonb,
  unique (user_id, opportunity_id, kind)
);

create table if not exists cb_notifications (
  id bigserial primary key,
  user_id uuid not null references cb_users(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,
  title text not null,
  body text not null,
  link text,
  read_at timestamptz
);

create table if not exists cb_outbox (
  id bigserial primary key,
  at timestamptz not null default now(),
  channel text not null,
  target text not null,
  text text not null,
  mode text not null,
  status text not null,
  error text,
  ref_type text,
  ref_id text
);

create table if not exists cb_telegram_links (
  code text primary key,
  user_id uuid not null references cb_users(id) on delete cascade,
  expires_at timestamptz not null
);
`;
