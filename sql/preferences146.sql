-- Run once in Supabase SQL editor.
alter table public.members add column if not exists ui_preferences jsonb not null default '{}'::jsonb;
grant update(ui_preferences) on public.members to authenticated;
