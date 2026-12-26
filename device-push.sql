-- Tiny Wabbies device-wide Web Push. Run as postgres in Supabase SQL Editor.
begin;
create extension if not exists pg_net;
create extension if not exists pg_cron;
create schema if not exists vault;
create extension if not exists supabase_vault with schema vault;

create table if not exists public.tw_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.members(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists tw_push_devices_user on public.tw_push_devices(user_id);
create table if not exists public.tw_push_jobs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.tw_push_devices(id) on delete cascade,
  recipient uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('message','status','call','ai')),
  source_id uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  next_attempt timestamptz not null default now(),
  attempts integer not null default 0,
  lease uuid,
  unique(device_id,kind,source_id)
);
create index if not exists tw_push_jobs_due on public.tw_push_jobs(next_attempt);
alter table public.tw_push_devices enable row level security;
alter table public.tw_push_jobs enable row level security;
revoke all on public.tw_push_devices,public.tw_push_jobs from public,anon,authenticated;
grant select,insert,update,delete on public.tw_push_devices,public.tw_push_jobs to service_role;

-- Vault keeps the VAPID private key and dispatch secret out of the frontend/repository.
do $$
begin
  if not exists(select 1 from vault.secrets where name='tw_push_dispatch') then
    perform vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text,'tw_push_dispatch');
  end if;
end $$;
create or replace function public.tw_push_authorize(p_token text)
returns boolean language sql security definer set search_path='' as $$
  select coalesce((select decrypted_secret=p_token from vault.decrypted_secrets
    where name='tw_push_dispatch' limit 1),false);
$$;
create or replace function public.tw_push_vapid(p_public text,p_private text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pair jsonb;
begin
  perform pg_advisory_xact_lock(304012);
  select decrypted_secret::jsonb into pair from vault.decrypted_secrets where name='tw_push_vapid';
  if pair is null then
    pair := jsonb_build_object('publicKey',p_public,'privateKey',p_private);
    perform vault.create_secret(pair::text,'tw_push_vapid');
  end if;
  return pair;
end $$;

-- Only the trusted Edge Function may claim work. Leases make simultaneous requests safe.
create or replace function public.tw_push_claim()
returns table(job_id uuid,lease_id uuid,device_id uuid,recipient uuid,kind text,source_id uuid,
  expires_at timestamptz,attempts integer,subscription jsonb)
language sql security definer set search_path='' as $$
  with due as (
    select j.id from public.tw_push_jobs j join public.tw_push_devices d
      on d.id=j.device_id and d.user_id=j.recipient
    where j.next_attempt<=now() and j.expires_at>now() and j.attempts<8
    order by (j.kind='call') desc,j.created_at limit 20
    for update of j skip locked
  ), claimed as (
    update public.tw_push_jobs j set lease=gen_random_uuid(),next_attempt=now()+interval '90 seconds',
      attempts=j.attempts+1 from due where j.id=due.id returning j.*
  )
  select c.id,c.lease,c.device_id,c.recipient,c.kind,c.source_id,c.expires_at,c.attempts,d.subscription
  from claimed c join public.tw_push_devices d on d.id=c.device_id and d.user_id=c.recipient;
$$;
create or replace function public.tw_push_wake()
returns void language plpgsql security definer set search_path='' as $$
declare token text;
begin
  if not exists(select 1 from public.tw_push_jobs where next_attempt<=now() and expires_at>now() and attempts<8) then return; end if;
  select decrypted_secret into token from vault.decrypted_secrets where name='tw_push_dispatch';
  if token is null then return; end if;
  perform net.http_post(
    url:='https://daepmmggoltendjwujti.supabase.co/functions/v1/wabbie-push',
    headers:=jsonb_build_object('Content-Type','application/json','X-Wabbie-Dispatch',token),
    body:='{"action":"dispatch"}'::jsonb, timeout_milliseconds:=25000);
end $$;

-- Insert-only events; notification failures must never block chat, status or call creation.
create or replace function public.tw_push_enqueue()
returns trigger language plpgsql security definer set search_path='' as $$
declare row_data jsonb:=to_jsonb(new); event_kind text:=tg_argv[0];
  actor uuid; target uuid; expiry timestamptz:=now()+interval '24 hours'; item uuid;
begin
  item := (row_data->>'id')::uuid;
  case event_kind
    when 'message' then
      actor:=(row_data->>'sender_id')::uuid;
      if row_data->>'deleted_at' is not null then return new; end if;
    when 'status' then
      actor:=(row_data->>'user_id')::uuid;
      expiry:=least(expiry,(row_data->>'expires_at')::timestamptz);
    when 'call' then
      if row_data->>'state'<>'ringing' then return new; end if;
      target:=(row_data->>'callee')::uuid;
      expiry:=(row_data->>'expires_at')::timestamptz;
    when 'ai' then
      if row_data->>'scope' is distinct from 'shared' then return new; end if;
      -- Shared Wr Wabby answers are visible to both members.
    else return new;
  end case;
  if expiry<=now() then return new; end if;
  insert into public.tw_push_jobs(device_id,recipient,kind,source_id,expires_at)
    select d.id,d.user_id,event_kind,item,expiry from public.tw_push_devices d
    where (target is null or d.user_id=target) and (actor is null or d.user_id<>actor)
    on conflict(device_id,kind,source_id) do nothing;
  begin
    perform public.tw_push_wake();
  exception when others then
    raise warning 'Tiny Wabbies push wake failed: %',sqlstate;
  end;
  return new;
exception when others then
  raise warning 'Tiny Wabbies push enqueue failed: %',sqlstate;
  return new;
end $$;
revoke all on function public.tw_push_authorize(text),public.tw_push_vapid(text,text),
  public.tw_push_claim(),public.tw_push_wake(),public.tw_push_enqueue() from public,anon,authenticated;
grant execute on function public.tw_push_authorize(text),public.tw_push_vapid(text,text),public.tw_push_claim() to service_role;

-- Optional features are attached only if their existing migrations have been applied.
do $$
declare item record;
begin
  for item in select * from (values ('messages','message'),('wabbie_status','status'),
    ('wabbie_calls','call'),('wr_turns','ai')) as x(table_name,event_kind)
  loop
    if to_regclass('public.'||item.table_name) is not null then
      execute format('drop trigger if exists tw_device_push_insert on public.%I',item.table_name);
      execute format('create trigger tw_device_push_insert after insert on public.%I for each row execute function public.tw_push_enqueue(%L)',item.table_name,item.event_kind);
    end if;
  end loop;
end $$;
-- Instant wake on insert, with a once-per-minute retry sweep only when there is work.
select cron.schedule('tw-device-push-retry','* * * * *',$job$
  delete from public.tw_push_jobs where expires_at<=now() or (attempts>=8 and next_attempt<=now());
  select public.tw_push_wake();
$job$);
commit;
