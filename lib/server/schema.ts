export const SCHEMA = `
create table if not exists users (
  id uuid primary key, email text not null unique, name text not null, phone text, password_hash text not null,
  role text not null default 'member', locale text not null default 'fr', disabled boolean not null default false,
  created_at timestamptz not null default now());
create table if not exists sessions (
  token_hash text primary key, user_id uuid not null references users(id) on delete cascade, kind text not null,
  expires_at timestamptz not null, created_at timestamptz not null default now());
create index if not exists sessions_user on sessions(user_id);
create table if not exists password_resets (
  token_hash text primary key, user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null, used_at timestamptz);
create table if not exists collections (
  id text primary key, title text not null, category text not null, cover text not null, sort int not null default 0,
  description text, hidden boolean not null default false);
create table if not exists media (
  id text primary key, kind text not null, title text not null, collection_id text not null references collections(id),
  category text not null, sort int not null default 0, duration int not null default 0, bytes bigint not null default 0,
  mime text not null, ext text not null, cover text not null, status text not null, added_at date not null default current_date,
  featured boolean not null default false, description text, source jsonb not null, missing boolean not null default false);
create index if not exists media_collection on media(collection_id);
create table if not exists favorites (
  user_id uuid references users(id) on delete cascade, media_id text references media(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, media_id));
create table if not exists progress (
  user_id uuid references users(id) on delete cascade, media_id text references media(id) on delete cascade,
  position int not null default 0, updated_at timestamptz not null default now(), primary key (user_id, media_id));
create table if not exists plays (
  id bigint generated always as identity primary key, media_id text not null references media(id) on delete cascade,
  user_id uuid references users(id) on delete set null, played_at timestamptz not null default now());
create index if not exists plays_media on plays(media_id, played_at);
create table if not exists playlists (
  id uuid primary key, user_id uuid references users(id) on delete cascade, title text not null, cover text,
  published boolean not null default false, updated_at timestamptz not null default now());
create table if not exists playlist_items (
  playlist_id uuid references playlists(id) on delete cascade, media_id text references media(id) on delete cascade,
  sort int not null, primary key (playlist_id, media_id));
create table if not exists payments (
  id uuid primary key, user_id uuid not null references users(id) on delete cascade, method text not null, amount int not null,
  currency text not null default 'XOF', status text not null default 'pending', reference text, wave_session text unique,
  note text, created_at timestamptz not null default now(), verified_at timestamptz, verified_by uuid);
create unique index if not exists payments_reference on payments(reference) where reference is not null and status <> 'rejected';
create table if not exists subscriptions (
  id uuid primary key, user_id uuid not null references users(id) on delete cascade, payment_id uuid unique references payments(id),
  starts_at timestamptz not null, ends_at timestamptz not null, cancelled boolean not null default false);
create index if not exists subscriptions_user on subscriptions(user_id, ends_at);
create table if not exists documents (
  id uuid primary key, kind text not null, title text not null, author text, summary text, body text, file_url text, cover text,
  published boolean not null default false, created_at timestamptz not null default now());
create table if not exists files (
  id uuid primary key, name text not null, mime text not null, data bytea not null, created_at timestamptz not null default now());
create table if not exists notifications (
  id uuid primary key, user_id uuid references users(id) on delete cascade, title text not null, body text not null,
  link text, created_at timestamptz not null default now());
create table if not exists notification_reads (
  user_id uuid references users(id) on delete cascade, notification_id uuid references notifications(id) on delete cascade,
  primary key (user_id, notification_id));
create table if not exists settings (key text primary key, value text not null);
create table if not exists sync_runs (
  id bigint generated always as identity primary key, started_at timestamptz not null default now(), finished_at timestamptz,
  added int, updated int, missing int, remaining int, error text);
alter table media add column if not exists part text not null default '';
create table if not exists rate_limits (key text primary key, hits int not null, reset_at timestamptz not null);
alter table users alter column email drop not null;
alter table users add column if not exists first_name text;
alter table users add column if not exists last_name text;
alter table users add column if not exists country text;
update users set phone=n.tel,country='SN' from (select distinct on (tel) id,tel from (select id,created_at,'+221' || right(regexp_replace(phone,'[^0-9]','','g'),9) as tel from users
  where country is null and regexp_replace(phone,'[^0-9]','','g') ~ '^(00221|221)?7[05678][0-9]{7}$') x where not exists (select 1 from users o where o.phone=x.tel and o.id<>x.id) order by tel,created_at) n where users.id=n.id;
create unique index if not exists users_phone on users(phone) where phone like '+%';
alter table collections add column if not exists premium boolean not null default false;
alter table users add column if not exists full_access boolean not null default false;
create index if not exists plays_user on plays(user_id, played_at);
`;
