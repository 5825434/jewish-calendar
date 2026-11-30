create table public.calendar_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object'
    and coalesce(snapshot->>'version', '') = '1'
    and coalesce(jsonb_typeof(snapshot->'tasks'), '') = 'array'
    and coalesce(jsonb_typeof(snapshot->'events'), '') = 'array'
    and coalesce(jsonb_typeof(snapshot->'preferences'), '') = 'object'
    and octet_length(snapshot::text) <= 2000000
  ),
  revision integer not null default 1 check (revision > 0)
);

alter table public.calendar_accounts enable row level security;
revoke all on public.calendar_accounts from anon, authenticated;
grant select on public.calendar_accounts to authenticated;
create policy "Read own calendar account"
on public.calendar_accounts for select to authenticated using ((select auth.uid()) = user_id);

create function public.save_calendar_account(next_snapshot jsonb, expected_revision integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  result integer;
begin
  if caller is null then
    raise insufficient_privilege;
  end if;
  if expected_revision = 0 then
    insert into public.calendar_accounts (user_id, snapshot)
    values (caller, next_snapshot) on conflict (user_id) do nothing
    returning revision into result;
  else
    update public.calendar_accounts
    set snapshot = next_snapshot, revision = revision + 1
    where user_id = caller and revision = expected_revision
    returning revision into result;
  end if;
  return result;
end;
$$;

revoke all on function public.save_calendar_account(jsonb, integer) from public, anon;
grant execute on function public.save_calendar_account(jsonb, integer) to authenticated;
