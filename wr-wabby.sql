create table if not exists public.wr_consent (uid uuid primary key references public.members(id), enabled boolean not null default false);
create table if not exists public.wr_turns (id uuid primary key default gen_random_uuid(), uid uuid not null references public.members(id), scope text not null check(scope in ('private','shared','notes')), prompt text not null, answer text not null, created_at timestamptz not null default now());
alter table public.wr_consent enable row level security;
alter table public.wr_turns enable row level security;
create policy "wr own consent" on public.wr_consent for all to authenticated using(uid=auth.uid()) with check(uid=auth.uid());
create policy "wr read turns" on public.wr_turns for select to authenticated using(uid=auth.uid() or (scope='shared' and exists(select 1 from public.members where id=auth.uid())));
grant select,insert,update on public.wr_consent to authenticated;
grant select on public.wr_turns to authenticated;
revoke insert,update,delete on public.wr_turns from authenticated,anon;
