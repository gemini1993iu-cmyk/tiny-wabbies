-- One shared screening. Only the active device for a member may operate its seat.
create table public.theatre_room (
  singleton boolean primary key default true check(singleton),
  screening uuid not null default gen_random_uuid(),
  rev bigint not null default 0,
  source jsonb, owner_id uuid,
  seats jsonb not null default '{}',
  ready uuid[] not null default '{}',
  stalled uuid[] not null default '{}',
  playing boolean not null default false,
  seconds double precision not null default 0,
  anchor timestamptz not null default now(),
  starts timestamptz,
  ratings jsonb not null default '{}'
);
insert into public.theatre_room default values;
create table public.theatre_chat (
  id uuid primary key default gen_random_uuid(),
  screening uuid not null, sender uuid default auth.uid() not null,
  sent timestamptz not null default now(),
  at_sec integer not null check(at_sec>=0),
  kind text not null check(kind in ('message','reaction','request')),
  body text not null check(length(body) between 1 and 1500),
  reply uuid
);
create index theatre_chat_screening on public.theatre_chat(screening,sent desc);
alter table public.theatre_room enable row level security;
alter table public.theatre_chat enable row level security;
revoke all on public.theatre_room,public.theatre_chat from public, anon, authenticated;
grant select on public.theatre_room,public.theatre_chat to authenticated;
grant insert(screening,at_sec,kind,body,reply) on public.theatre_chat to authenticated;
create policy theatre_read on public.theatre_room for select to authenticated using ((select public.is_wabbie()));
create policy theatre_chat_read on public.theatre_chat for select to authenticated using ((select public.is_wabbie()));
create policy theatre_speak on public.theatre_chat for insert to authenticated with check (
 sender=(select auth.uid()) and screening=(select r.screening from public.theatre_room r));
alter publication supabase_realtime add table public.theatre_room,public.theatre_chat;
create policy theatre_receive on realtime.messages for select to authenticated using (
 (select public.is_wabbie()) and (select realtime.topic())='theatre-v1' and extension='broadcast');
create policy theatre_signal on realtime.messages for insert to authenticated with check (
 (select public.is_wabbie()) and (select realtime.topic())='theatre-v1' and extension='broadcast');

-- Serialize transitions, including simultaneous ready clicks and stale-device rejection.
create schema theatre_internal;
revoke all on schema theatre_internal from public,anon;
grant usage on schema theatre_internal to authenticated;
create function theatre_internal.command(op text, device uuid, screen_id uuid, arg jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); r public.theatre_room; t timestamptz; v float8;
begin
 if u is null or not public.is_wabbie() or device is null then raise exception 'Members only'; end if;
 select * into strict r from public.theatre_room for update;
 t:=clock_timestamp();
 if op='read' then return jsonb_build_object('room',r,'clock',t); end if;
 if op='join' then
   r.seats:=r.seats||jsonb_build_object(u::text,device);
   r.ready:=array_remove(r.ready,u);
   r.stalled:=array_remove(r.stalled,u);
 else
   if r.seats->>u::text is distinct from device::text then raise exception 'Moved to another device'; end if;
   if screen_id is distinct from r.screening then raise exception 'The screening changed'; end if;
 end if;
 if r.playing and cardinality(r.stalled)=0 then r.seconds:=r.seconds+extract(epoch from t-r.anchor); end if;
 r.anchor:=t;
 case op
 when 'join','away' then
   r.playing:=false; r.ready:=array_remove(r.ready,u); r.stalled:='{}';
 when 'load','clear' then
   if op='load' and (arg is null or length(arg::text)>5000 or
     coalesce(arg->>'type','') not in ('file','url','youtube') or
     length(coalesce(arg->>'name','')) not between 1 and 255 or
     (arg->>'type'='url' and coalesce(arg->>'url','') !~ '^https://') or
     (arg->>'type'='youtube' and coalesce(arg->>'id','') !~ '^[a-zA-Z0-9_-]{11}$'))
     then raise exception 'Invalid video'; end if;
   r.source:=case when op='load' then arg end;
   r.owner_id:=case when op='load' then u end;
   r.screening:=gen_random_uuid(); r.playing:=false; r.ready:='{}'; r.stalled:='{}'; r.seconds:=0; r.ratings:='{}';
   if op='clear' then r.starts:=null; end if;
 when 'schedule' then
   r.starts:=(arg->>'starts')::timestamptz;
   if r.starts<=t then raise exception 'Choose a future time'; end if;
   if r.starts is not null then r.playing:=false; r.ready:='{}'; r.stalled:='{}'; end if;
 when 'ready' then
   if r.source is null then raise exception 'Choose a video first'; end if;
   r.ready:=array_remove(r.ready,u);
   if arg='true'::jsonb then r.ready:=array_append(r.ready,u);
   else r.playing:=false; r.stalled:='{}'; end if;
 when 'play' then
   if cardinality(r.ready)<>2 or r.starts>t or r.source is null then raise exception 'Wait for both viewers and showtime'; end if;
   r.starts:=null; r.playing:=true;
 when 'pause' then r.playing:=false; r.stalled:='{}';
 when 'seek' then
   v:=(arg#>>'{}')::float8;
   if v is null or v not between 0 and 604800 then raise exception 'Invalid position'; end if;
   r.seconds:=v;
 when 'buffer' then
   r.stalled:=array_remove(r.stalled,u);
   if r.playing and arg='true'::jsonb then r.stalled:=array_append(r.stalled,u); end if;
 when 'rate' then
   if r.source is null or arg is null or arg::text !~ '^[1-5]$' then raise exception 'Choose 1–5 stars'; end if;
   r.ratings:=r.ratings||jsonb_build_object(u::text,arg);
 else raise exception 'Unknown action';
 end case;
 update public.theatre_room set screening=r.screening, rev=r.rev+1,source=r.source,owner_id=r.owner_id,seats=r.seats,
 ready=r.ready,stalled=r.stalled,playing=r.playing,seconds=r.seconds,anchor=t,starts=r.starts,ratings=r.ratings
 where singleton returning * into r;
 return jsonb_build_object('room',r,'clock',t);
end $$;
create function public.theatre_command(op text,device uuid,screen_id uuid default null,arg jsonb default null)
returns jsonb language sql security invoker set search_path='' as $$
 select theatre_internal.command(op,device,screen_id,arg)
$$;
revoke all on function theatre_internal.command(text,uuid,uuid,jsonb),public.theatre_command(text,uuid,uuid,jsonb) from public,anon;
grant execute on function theatre_internal.command(text,uuid,uuid,jsonb),public.theatre_command(text,uuid,uuid,jsonb) to authenticated;
