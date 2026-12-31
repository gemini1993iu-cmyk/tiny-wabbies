-- View-once v335. Run as postgres in the Supabase SQL editor; safe to rerun.
begin;
alter table public.messages add column if not exists view_once_path text,
  add column if not exists view_once_opened_at timestamptz;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('wabbie-once','wabbie-once',false,10485760,array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "once upload own" on storage.objects;
create policy "once upload own" on storage.objects for insert to authenticated
with check (bucket_id='wabbie-once' and public.is_wabbie() and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "once restrict upload" on storage.objects;
create policy "once restrict upload" on storage.objects as restrictive for insert to authenticated,anon
with check (bucket_id<>'wabbie-once' or (public.is_wabbie() and (storage.foldername(name))[1]=auth.uid()::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'));
drop policy if exists "once deny client read" on storage.objects;
create policy "once deny client read" on storage.objects as restrictive for select to authenticated,anon using (bucket_id<>'wabbie-once');
drop policy if exists "once deny client update" on storage.objects;
create policy "once deny client update" on storage.objects as restrictive for update to authenticated,anon
using (bucket_id<>'wabbie-once') with check (bucket_id<>'wabbie-once');
drop policy if exists "once deny client delete" on storage.objects;
create policy "once deny client delete" on storage.objects as restrictive for delete to authenticated,anon using (bucket_id<>'wabbie-once');

-- Older installations require text or an ordinary attachment. View-once has its own path.
alter table public.messages drop constraint if exists messages_content_or_media;
alter table public.messages add constraint messages_content_or_media check (
  coalesce(length(trim(content)),0)>0 or media_path is not null or media_expired
  or view_once_path is not null
);

create schema if not exists tw_once_private;
revoke all on schema tw_once_private from public, anon, authenticated;
grant usage on schema tw_once_private to service_role;

-- Captions never appear in the public message row, Realtime payload, search or push.
create table if not exists tw_once_private.captions (
  message_id uuid primary key references public.messages(id) on delete cascade deferrable initially deferred,
  caption text not null
);
alter table tw_once_private.captions enable row level security;
revoke all on tw_once_private.captions from public,anon,authenticated;
grant select,insert,update,delete on tw_once_private.captions to service_role;

-- Migrate old captions, but do not retain captions of opened/deleted/expired media.
insert into tw_once_private.captions(message_id,caption)
select id,content from public.messages where view_once_path is not null and content is not null
and view_once_opened_at is null and deleted_at is null and created_at>now()-interval '7 days'
on conflict(message_id) do nothing;
update public.messages set content=null where view_once_path is not null and content is not null;

create or replace function tw_once_private.guard_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if TG_OP='INSERT' then
    if new.view_once_path is null then
      if new.view_once_opened_at is not null then raise exception 'Invalid view-once state'; end if;
      return new;
    end if;
    if auth.uid() is distinct from new.sender_id or not public.is_wabbie()
      or new.view_once_path is distinct from new.sender_id::text||'/'||new.id::text
      or new.media_path is not null or new.media_type is null or new.media_type not in ('image','video')
      or new.view_once_opened_at is not null or new.deleted_at is not null or new.album_id is not null
      or new.checklist is not null or length(new.content)>4000
      or not exists(select 1 from storage.objects where bucket_id='wabbie-once' and name=new.view_once_path and created_at>now()-interval '7 days') then
      raise exception 'Invalid view-once message';
    end if;
    new.created_at:=now();
    new.media_expires_at:=null;
    if new.content is not null then
      insert into tw_once_private.captions(message_id,caption) values(new.id,new.content);
    end if;
    new.content:=null;
    return new;
  end if;
  if old.view_once_path is null then
    if new.view_once_path is not null or new.view_once_opened_at is not null then
      raise exception 'Cannot convert a message to view once';
    end if;
    return new;
  end if;
  -- Preserve the tombstone even if the existing delete RPC clears attachment columns.
  if new.deleted_at is not null then
    new.view_once_path:=old.view_once_path;
    new.media_type:=old.media_type;
    new.content:=null;
    delete from tw_once_private.captions where message_id=old.id;
  end if;
  if new.view_once_path is distinct from old.view_once_path
    or new.media_type is distinct from old.media_type or new.sender_id is distinct from old.sender_id or new.id is distinct from old.id
    or new.created_at is distinct from old.created_at or new.media_path is not null
    or new.content is not null or (old.deleted_at is not null and new.deleted_at is null)
    or (old.view_once_opened_at is not null and new.view_once_opened_at is distinct from old.view_once_opened_at)
    or (new.view_once_opened_at is distinct from old.view_once_opened_at and current_setting('role',true) is distinct from 'service_role') then
    raise exception 'View-once state is immutable';
  end if;
  return new;
end;
$$;
revoke all on function tw_once_private.guard_message() from public,anon,authenticated;
drop trigger if exists tw_guard_once_message on public.messages;
create trigger tw_guard_once_message before insert or update on public.messages
for each row execute function tw_once_private.guard_message();

-- One atomic claim across devices; authorization is repeated inside the write.
create or replace function public.claim_wabbie_once_v2(mid uuid, recipient uuid)
returns table(path text,caption text) language plpgsql security invoker set search_path='' as $$
declare claimed text; private_caption text;
begin
  update public.messages m set view_once_opened_at=now()
  where m.id=mid and m.sender_id<>recipient
    and exists(select 1 from public.members where id=recipient)
    and exists(select 1 from public.members where id=m.sender_id)
    and not exists(select 1 from public.wabbie_hidden_messages h where h.user_id=recipient and h.message_id=m.id)
    and not exists(select 1 from public.wabbie_chat_clear c where c.user_id=recipient and c.cleared_at>=m.created_at)
    and m.view_once_path=m.sender_id::text||'/'||m.id::text
    and m.view_once_opened_at is null and m.deleted_at is null
    and m.created_at>now()-interval '7 days'
  returning m.view_once_path into claimed;
  if claimed is null then return; end if;
  delete from tw_once_private.captions c where c.message_id=mid returning c.caption into private_caption;
  return query select claimed,private_caption;
end;
$$;
revoke all on function public.claim_wabbie_once_v2(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_wabbie_once_v2(uuid,uuid) to service_role;
-- Old deployed Edge Functions must not consume a caption without returning it.
do $$ begin
  if to_regprocedure('public.claim_wabbie_once(uuid,uuid)') is not null then
    execute 'revoke all on function public.claim_wabbie_once(uuid,uuid) from public,anon,authenticated,service_role';
  end if;
end $$;

create or replace function public.tw_once_protocol() returns integer
language sql stable security invoker set search_path='' as $$ select 2; $$;
revoke all on function public.tw_once_protocol() from public,anon,authenticated;
grant execute on function public.tw_once_protocol() to service_role;

-- The scheduler issues a short-lived, single-use credential scoped to cleanup.
-- The service role key never travels through the scheduler or its logs.
create table if not exists tw_once_private.cleanup_runs (
  ticket uuid primary key default gen_random_uuid(),
  expires_at timestamptz not null default now()+interval '2 minutes'
);
alter table tw_once_private.cleanup_runs enable row level security;
revoke all on tw_once_private.cleanup_runs from public, anon, authenticated;
grant select,delete on tw_once_private.cleanup_runs to service_role;

-- Service-only cleanup candidates. Remove actual objects via Storage API, not SQL.
create or replace function public.tw_once_cleanup_candidates(ticket_id uuid)
returns table(path text) language plpgsql security invoker set search_path='' as $$
begin
  delete from tw_once_private.cleanup_runs where ticket=ticket_id and expires_at>now();
  if not found then raise exception 'Invalid cleanup ticket' using errcode='42501'; end if;
  delete from tw_once_private.captions c using public.messages m
    where c.message_id=m.id and (m.view_once_opened_at is not null or m.deleted_at is not null
      or m.created_at<=now()-interval '7 days');
  return query select o.name from storage.objects o
    left join public.messages m on m.view_once_path=o.name
    where o.bucket_id='wabbie-once' and
      ((m.id is not null and (m.view_once_opened_at is not null or m.deleted_at is not null
        or m.created_at<=now()-interval '7 days'))
       or (m.id is null and o.created_at<=now()-interval '7 days'))
    order by o.created_at limit 200;
end;
$$;
revoke all on function public.tw_once_cleanup_candidates(uuid) from public,anon,authenticated;
grant execute on function public.tw_once_cleanup_candidates(uuid) to service_role;
create or replace function tw_once_private.enqueue_cleanup() returns bigint
language plpgsql security invoker set search_path='' as $$
declare token uuid;
begin
  delete from tw_once_private.cleanup_runs where expires_at<=now();
  insert into tw_once_private.cleanup_runs default values returning ticket into token;
  return net.http_post(
    url:='https://daepmmggoltendjwujti.supabase.co/functions/v1/wabbie-once',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token::text),
    body:='{"action":"cleanup"}'::jsonb, timeout_milliseconds:=30000
  );
end;
$$;
revoke all on function tw_once_private.enqueue_cleanup() from public,anon,authenticated,service_role;
select cron.schedule('tw-once-cleanup','*/15 * * * *','select tw_once_private.enqueue_cleanup()');
notify pgrst, 'reload schema';
commit;
