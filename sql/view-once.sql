alter table public.messages add column if not exists view_once_path text, add column if not exists view_once_opened_at timestamptz;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('wabbie-once','wabbie-once',false,10485760,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']) on conflict(id) do nothing;
create policy "once upload own" on storage.objects for insert to authenticated with check (bucket_id='wabbie-once' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "once deny client read" on storage.objects as restrictive for select to authenticated,anon using (bucket_id<>'wabbie-once');
create policy "once deny client update" on storage.objects as restrictive for update to authenticated,anon using (bucket_id<>'wabbie-once') with check (bucket_id<>'wabbie-once');
create or replace function public.claim_wabbie_once(mid uuid, recipient uuid) returns text language sql security definer set search_path=public as $$
 update public.messages set view_once_opened_at=now() where id=mid and sender_id<>recipient and view_once_path is not null and view_once_opened_at is null and deleted_at is null and created_at>now()-interval '7 days' and view_once_path=sender_id::text||'/'||id::text returning view_once_path;
$$;
revoke all on function public.claim_wabbie_once(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_wabbie_once(uuid,uuid) to service_role;
