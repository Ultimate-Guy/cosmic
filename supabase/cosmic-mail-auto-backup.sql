-- Cosmic Mail automatic backup v1. Run separately after reviewing the setup guide.
-- This stores sensitive mailbox authentication hashes, contents and attachments.
-- It is a one-way replica, NOT a live failover or a verified restore.
begin;

create table if not exists public.cosmic_mail_backup_current (
  source_id uuid not null,
  kind text not null check (kind in ('account', 'message')),
  record_key text not null check (length(record_key) between 1 and 512),
  sequence bigint not null check (sequence > 0),
  deleted boolean not null,
  payload jsonb,
  updated_at timestamptz not null default now(),
  primary key (source_id, kind, record_key),
  check ((deleted and payload is null) or (not deleted and payload is not null and jsonb_typeof(payload) = 'object'))
);
alter table public.cosmic_mail_backup_current enable row level security;
revoke all on table public.cosmic_mail_backup_current from public, anon, authenticated;
grant select, insert, update on table public.cosmic_mail_backup_current to service_role;

create or replace function public.cosmic_mail_backup_apply(p_source uuid, p_events jsonb)
returns void language plpgsql security invoker set search_path = pg_catalog, public as $$
declare event jsonb;
begin
  if p_source is null or jsonb_typeof(p_events) is distinct from 'array' then
    raise exception 'invalid backup batch';
  end if;
  if jsonb_array_length(p_events) > 25 then
    raise exception 'invalid backup batch';
  end if;
  for event in select value from jsonb_array_elements(p_events) loop
    if jsonb_typeof(event) is distinct from 'object' or coalesce(event->>'kind','') not in ('account','message') or
       jsonb_typeof(event->'seq') is distinct from 'number' or jsonb_typeof(event->'record_key') is distinct from 'string' or
       jsonb_typeof(event->'deleted') is distinct from 'boolean' or
       (event->>'deleted' = 'false' and jsonb_typeof(event->'payload') is distinct from 'object') or
       (event->>'deleted' = 'true' and event->'payload' is distinct from 'null'::jsonb) then
      raise exception 'invalid backup event';
    end if;
    insert into public.cosmic_mail_backup_current(source_id, kind, record_key, sequence, deleted, payload)
    values (p_source, event->>'kind', event->>'record_key', (event->>'seq')::bigint,
            (event->>'deleted')::boolean, nullif(event->'payload','null'::jsonb))
    on conflict (source_id, kind, record_key) do update
      set sequence=excluded.sequence, deleted=excluded.deleted, payload=excluded.payload, updated_at=now()
      where cosmic_mail_backup_current.sequence < excluded.sequence;
  end loop;
end;
$$;
revoke all on function public.cosmic_mail_backup_apply(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.cosmic_mail_backup_apply(uuid, jsonb) to service_role;

commit;
