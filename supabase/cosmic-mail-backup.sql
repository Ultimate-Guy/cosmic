-- Cosmic Mail backup export v1. Run once in the Supabase SQL Editor.
-- This is a sensitive, server-only archive, NOT a public mailbox API.
-- It includes mailbox secret hashes, addresses, message bodies and attachments.
begin;

create table if not exists public.cosmic_mail_backup_runs (
  id uuid primary key,
  state text not null check (state in ('scanning', 'scan_complete')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create table if not exists public.cosmic_mail_backup_rows (
  backup_id uuid not null references public.cosmic_mail_backup_runs(id),
  kind text not null check (kind in ('account', 'message')),
  source_rowid bigint not null check (source_rowid > 0),
  payload jsonb not null,
  primary key (backup_id, kind, source_rowid)
);

alter table public.cosmic_mail_backup_runs enable row level security;
alter table public.cosmic_mail_backup_rows enable row level security;
revoke all on table public.cosmic_mail_backup_runs from public, anon, authenticated;
revoke all on table public.cosmic_mail_backup_rows from public, anon, authenticated;
grant select, insert, update on table public.cosmic_mail_backup_runs to service_role;
grant select, insert on table public.cosmic_mail_backup_rows to service_role;

commit;
