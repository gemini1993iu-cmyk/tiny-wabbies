-- View-once v334. Run as postgres in the Supabase SQL editor; safe to rerun.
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

-- Captions never appear in the public message row, Realtime payload, search or push.
create table if not exists public.wabbie_once_captions (
  message_id uuid primary key references public.messages(id) on delete cascade deferrable initially deferred,
  caption text not null
);
alter table public.wabbie_once_captions enable row level security;
revoke all on public.wabbie_once_captions from public,anon,authenticated;
grant select,insert,update,delete on public.wabbie_once_captions to service_role;

-- Migrate old captions, but do not retain captions of opened/deleted/expired media.
insert into public.wabbie_once_captions(message_id,caption)
select id,content from public.messages where view_once_path is not null and content is not null
and view_once_opened_at is null and deleted_at is null and created_at>now()-interval '7 days'
on conflict(message_id) do nothing;
update public.messages set content=null where view_once_path is not null and content is not null;

create or replace function public.tw_guard_once_message() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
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
      or new.checklist is not null
      or not exists(select 1 from storage.objects where bucket_id='wabbie-once' and name=new.view_once_path) then
      raise exception 'Invalid view-once message';
    end if;
    new.created_at:=now();
    if new.content is not null then
      insert into public.wabbie_once_captions(message_id,caption) values(new.id,new.content);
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
    new.content:=null;
    delete from public.wabbie_once_captions where message_id=old.id;
  end if;
  if new.view_once_path is distinct from old.view_once_path
    or new.sender_id is distinct from old.sender_id or new.id is distinct from old.id
    or new.created_at is distinct from old.created_at or new.media_path is not null
    or new.content is not null or (old.deleted_at is not null and new.deleted_at is null)
    or (old.view_once_opened_at is not null and new.view_once_opened_at is distinct from old.view_once_opened_at)
    or (new.view_once_opened_at is distinct from old.view_once_opened_at and coalesce(auth.role(),'') <> 'service_role') then
    raise exception 'View-once state is immutable';
  end if;
  return new;
end;
$$;
revoke all on function public.tw_guard_once_message() from public,anon,authenticated;
drop trigger if exists tw_guard_once_message on public.messages;
create trigger tw_guard_once_message before insert or update on public.messages
for each row execute function public.tw_guard_once_message();

-- One atomic claim across devices; authorization is repeated inside the write.
create or replace function public.claim_wabbie_once_v2(mid uuid, recipient uuid)
returns table(path text,caption text) language plpgsql security definer set search_path=public,pg_temp as $$
declare claimed text; private_caption text;
begin
  update public.messages m set view_once_opened_at=now()
  where m.id=mid and m.sender_id<>recipient
    and exists(select 1 from public.members where id=recipient)
    and exists(select 1 from public.members where id=m.sender_id)
    and m.view_once_path=m.sender_id::text||'/'||m.id::text
    and m.view_once_opened_at is null and m.deleted_at is null
    and m.created_at>now()-interval '7 days'
  returning m.view_once_path into claimed;
  if claimed is null then return; end if;
  delete from public.wabbie_once_captions c where c.message_id=mid returning c.caption into private_caption;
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
language sql stable security definer set search_path=public,pg_temp as $$ select 2; $$;
revoke all on function public.tw_once_protocol() from public,anon,authenticated;
grant execute on function public.tw_once_protocol() to service_role;

-- Service-only cleanup candidates. Remove actual objects via Storage API, not SQL.
create or replace function public.tw_once_cleanup_candidates()
returns table(path text) language plpgsql security definer set search_path=public,pg_temp as $$
begin
  delete from public.wabbie_once_captions c using public.messages m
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
revoke all on function public.tw_once_cleanup_candidates() from public,anon,authenticated;
grant execute on function public.tw_once_cleanup_candidates() to service_role;
commit;
