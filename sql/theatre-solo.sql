-- Apply once after theatre-audio.sql. Only the existing room command can
-- update presence. A saved device ID alone does not imply a live viewer.
create table theatre_internal.seat_presence (
 member_id uuid primary key,
 last_seen timestamptz not null
);
alter table theatre_internal.seat_presence enable row level security;
revoke all on theatre_internal.seat_presence from public,anon,authenticated;

CREATE OR REPLACE FUNCTION theatre_internal.command(op text, device uuid, screen_id uuid, arg jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 -- A late leave must never affect a replacement device. Joins and pulses
 -- serialize with play under the same room lock, without room update spam.
 if op='leave' then
   delete from theatre_internal.seat_presence where member_id=u;
   r.seats:=r.seats-u::text;
 elsif op in ('join','pulse','play_solo') then
   insert into theatre_internal.seat_presence(member_id,last_seen) values (u,t)
     on conflict(member_id) do update set last_seen=excluded.last_seen;
   if op='pulse' then
     if r.playing and cardinality(r.ready)=1 and r.ready[1]<>u then
       op:='away';
     else
       return jsonb_build_object('room',r,'clock',t);
     end if;
   end if;
 end if;
 if r.playing and cardinality(r.stalled)=0 then r.seconds:=r.seconds+extract(epoch from t-r.anchor); end if;
 r.anchor:=t;
 case op
 when 'join','away','leave' then
   if r.playing and cardinality(r.ready)=1 then r.ready:='{}'; end if;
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
   r.audio_settings:=null;
 when 'audio' then
   if r.audio_controller is distinct from u then raise exception 'Only Brown Wabby controls shared audio'; end if;
   if r.source is null or arg is null or jsonb_typeof(arg) <> 'object' or length(arg::text)>512 then
     raise exception 'Invalid audio settings';
   end if;
   if not (arg ?& array['mode','intensity','bass','detail','speed','room','dialogueLock'])
      or (arg - array['mode','intensity','bass','detail','speed','room','dialogueLock']) <> '{}'::jsonb
      or coalesce(arg->>'mode','') not in ('orbit','cinema','stereo')
      or jsonb_typeof(arg->'dialogueLock') <> 'boolean'
      or exists(select 1 from jsonb_each(arg) e where e.key in ('intensity','bass','detail','room','speed')
          and (jsonb_typeof(e.value)<>'number' or case when e.key='speed' then e.value not between '0.4'::jsonb and '1.7'::jsonb
              else e.value not between '0'::jsonb and '1'::jsonb end))
      then raise exception 'Invalid audio settings'; end if;
   r.audio_settings:=arg;
 when 'schedule' then
   r.starts:=(arg->>'starts')::timestamptz;
   if r.starts<=t then raise exception 'Choose a future time'; end if;
   if r.starts is not null then r.playing:=false; r.ready:='{}'; r.stalled:='{}'; end if;
 when 'ready' then
   if r.source is null then raise exception 'Choose a video first'; end if;
   r.ready:=array_remove(r.ready,u);
   if arg='true'::jsonb then r.ready:=array_append(r.ready,u);
   else r.playing:=false; r.stalled:='{}'; end if;
 when 'play_solo' then
   if r.starts>t or r.source is null then raise exception 'Wait for the film and showtime'; end if;
   if r.source->>'type'='file' and r.owner_id is distinct from u then
     raise exception 'Only the host has this file';
   end if;
   if exists(select 1 from theatre_internal.seat_presence
             where member_id<>u and last_seen>t-interval '12 seconds') then
     raise exception 'Another seat is active. Both viewers must be ready.';
   end if;
   r.ready:=array[u]; r.stalled:='{}'; r.starts:=null; r.playing:=true;
 when 'play' then
   if cardinality(r.ready)<>2 or r.starts>t or r.source is null then raise exception 'Wait for both viewers and showtime'; end if;
   r.starts:=null; r.playing:=true;
 when 'pause' then
   if r.playing and cardinality(r.ready)=1 then r.ready:='{}'; end if;
   r.playing:=false; r.stalled:='{}';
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
 ready=r.ready,stalled=r.stalled,playing=r.playing,seconds=r.seconds,anchor=t,starts=r.starts,ratings=r.ratings,audio_settings=r.audio_settings
 where singleton returning * into r;
 return jsonb_build_object('room',r,'clock',t);
end $function$;
