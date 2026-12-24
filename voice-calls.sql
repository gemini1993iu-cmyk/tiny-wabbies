begin;
create table if not exists public.wabbie_calls (
 id uuid primary key default gen_random_uuid(),
 caller uuid not null references public.members(id),
 callee uuid not null references public.members(id),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '45 seconds',
 state text not null default 'ringing' check(state in ('ringing','accepted','declined','ended','missed')),
 offer jsonb not null, answer jsonb,
 check(caller<>callee)
);
alter table public.wabbie_calls enable row level security;
revoke all on public.wabbie_calls from anon,authenticated;
grant select,insert on public.wabbie_calls to authenticated;
grant update(state,answer) on public.wabbie_calls to authenticated;
drop policy if exists call_read on public.wabbie_calls;
create policy call_read on public.wabbie_calls for select to authenticated using (public.is_wabbie() and auth.uid() in (caller,callee));
drop policy if exists call_insert on public.wabbie_calls;
create policy call_insert on public.wabbie_calls for insert to authenticated with check(public.is_wabbie() and caller=auth.uid() and state='ringing' and answer is null);
drop policy if exists call_update on public.wabbie_calls;
create policy call_update on public.wabbie_calls for update to authenticated using(public.is_wabbie() and auth.uid() in(caller,callee)) with check(public.is_wabbie() and auth.uid() in(caller,callee));
create or replace function public.wabbie_call_transition() returns trigger language plpgsql set search_path=public as $$
begin
 if old.state='ringing' and new.state='accepted' and auth.uid()=old.callee and old.expires_at>now() and new.answer is not null then return new; end if;
 if old.state='ringing' and new.state='declined' and auth.uid()=old.callee and new.answer is null then return new; end if;
 if old.state='ringing' and new.state='missed' and old.expires_at<=now() and new.answer is null then return new; end if;
 if old.state in ('ringing','accepted') and new.state='ended' and new.answer is not distinct from old.answer then return new; end if;
 raise exception 'Invalid call transition';
end $$;
drop trigger if exists wabbie_call_transition on public.wabbie_calls;
create trigger wabbie_call_transition before update on public.wabbie_calls for each row execute function public.wabbie_call_transition();
create index if not exists wabbie_calls_callee on public.wabbie_calls(callee,created_at desc);
commit;