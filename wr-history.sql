-- Private AI history deletion; shared chat and usage telemetry remain untouched.
create or replace function public.wr_clear_private() returns void language sql security invoker set search_path='' as $$ delete from public.wr_turns where uid=auth.uid() and scope='private'; $$;
create or replace function public.wr_delete_private(turn_id uuid) returns void language sql security invoker set search_path='' as $$ delete from public.wr_turns where id=turn_id and uid=auth.uid() and scope='private'; $$;
drop policy if exists "wr delete own private" on public.wr_turns;
create policy "wr delete own private" on public.wr_turns for delete to authenticated using(uid=auth.uid() and scope='private');
grant delete on public.wr_turns to authenticated;
revoke all on function public.wr_clear_private() from public,anon;
revoke all on function public.wr_delete_private(uuid) from public,anon;
grant execute on function public.wr_clear_private() to authenticated;
grant execute on function public.wr_delete_private(uuid) to authenticated;
