create table public.google_calendar_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null
);
create table public.google_calendar_oauth_states (
  state uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  return_url text not null,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table public.google_calendar_connections enable row level security;
alter table public.google_calendar_oauth_states enable row level security;
revoke all on public.google_calendar_connections, public.google_calendar_oauth_states from anon, authenticated;
grant select, insert, update, delete on public.google_calendar_connections, public.google_calendar_oauth_states to service_role;
