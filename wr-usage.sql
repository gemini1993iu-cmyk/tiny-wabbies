create table if not exists public.wr_usage (id bigint generated always as identity primary key, uid uuid not null, model text not null, scope text not null, input_tokens bigint, output_tokens bigint, thinking_tokens bigint, total_tokens bigint, created_at timestamptz not null default now());
alter table public.wr_usage enable row level security;
revoke all on public.wr_usage from anon,authenticated;
create or replace function public.wr_owner_usage() returns jsonb language plpgsql security definer set search_path='' as $$
begin
if not exists(select 1 from auth.users where id=auth.uid() and lower(email)='lesterwnyoni@gmail.com' and email_confirmed_at is not null) then raise exception 'Not authorized' using errcode='42501'; end if;
return jsonb_build_object('database_bytes',pg_database_size(current_database()),'storage_bytes',(select coalesce(sum(case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end),0) from storage.objects),'storage_objects',(select count(*) from storage.objects),'days',(select coalesce(jsonb_agg(to_jsonb(t) order by t.day),'[]'::jsonb) from (select (created_at at time zone 'UTC')::date as day,count(*) as requests,sum(total_tokens) as tokens from public.wr_usage where created_at>=now()-interval '30 days' group by 1)t),'models',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select model,count(*) as requests,sum(input_tokens) as input_tokens,sum(output_tokens) as output_tokens,sum(thinking_tokens) as thinking_tokens,sum(total_tokens) as total_tokens from public.wr_usage where created_at>=now()-interval '30 days' group by model)t));
end;$$;
revoke all on function public.wr_owner_usage() from public,anon;
grant execute on function public.wr_owner_usage() to authenticated;