-- Core Cosmic Cloud replica v1. This is sensitive server-only data.
-- It includes password hashes/salts and user profile data, not raw account tokens.
-- It is not live failover, a complete database backup, or a tested restore.
begin;

create table if not exists public.cosmic_cloud_backup_current (
  source_id uuid not null,
  table_name text not null,
  record_key text not null check (length(record_key) between 1 and 2048),
  sequence bigint not null check (sequence > 0),
  deleted boolean not null,
  payload jsonb,
  updated_at timestamptz not null default now(),
  primary key (source_id, table_name, record_key),
  check ((deleted and payload is null) or (not deleted and payload is not null and jsonb_typeof(payload) = 'object'))
);
alter table public.cosmic_cloud_backup_current enable row level security;
revoke all on table public.cosmic_cloud_backup_current from public, anon, authenticated;
grant select, insert, update on table public.cosmic_cloud_backup_current to service_role;

create or replace function public.cosmic_cloud_backup_apply(p_source uuid, p_events jsonb)
returns void language plpgsql security invoker set search_path = pg_catalog, public as $$
declare event jsonb;
begin
  if p_source is null or jsonb_typeof(p_events) is distinct from 'array' then
    raise exception 'invalid backup batch';
  end if;
  if jsonb_array_length(p_events) > 25 then raise exception 'invalid backup batch'; end if;
  for event in select value from jsonb_array_elements(p_events) loop
    if jsonb_typeof(event) is distinct from 'object' or
       coalesce(event->>'table_name','') not in (
         'usernames', 'accounts', 'profiles', 'activity',
         'cosmic_private_identity', 'cosmic_account_requests', 'cosmic_user_counters', 'cosmic_user_achievements',
         'cosmic_custom_achievements', 'cosmic_custom_achievement_progress', 'cosmic_profile_public', 'cosmic_feature_favorites',
         'cosmic_spaces_workspaces', 'cosmic_accessibility_profiles', 'cosmic_sync_preferences', 'cosmic_quiz_packs',
         'cosmic_quiz_attempts', 'cosmic_game_guides', 'cosmic_support_tickets', 'cosmic_youtube_playlists',
         'cosmic_youtube_items', 'cosmic_youtube_comments', 'cosmic_youtube_comment_reports', 'cosmic_youtube_comment_reactions',
         'cosmic_social_preferences', 'cosmic_social_activity', 'cosmic_social_hidden_items', 'cosmic_notifications',
         'cosmic_chat_messages', 'cosmic_chat_profiles', 'cosmic_chat_roles', 'cosmic_chat_groups',
         'cosmic_chat_group_members', 'cosmic_chat_communities', 'cosmic_chat_community_members', 'cosmic_chat_community_channels',
         'cosmic_chat_community_invites', 'cosmic_chat_community_join_requests', 'cosmic_chat_community_qa', 'cosmic_chat_community_qa_answers',
         'cosmic_chat_community_qa_votes', 'cosmic_community_events', 'cosmic_community_event_rsvps', 'cosmic_community_polls',
         'cosmic_community_poll_votes', 'cosmic_chat_bookmarks', 'cosmic_chat_nicknames', 'cosmic_chat_friends',
         'cosmic_chat_friend_requests', 'cosmic_chat_profile_likes', 'cosmic_chat_mention_reads', 'cosmic_chat_badges',
         'cosmic_chat_reactions', 'cosmic_chat_blocks', 'cosmic_chat_warnings', 'cosmic_chat_bans',
         'cosmic_chat_site_bans', 'cosmic_chat_mutes', 'cosmic_chat_role_suspensions', 'cosmic_chat_mod_log',
         'cosmic_chat_reports', 'cosmic_chat_settings', 'cosmic_player_showcase', 'cosmic_learning_paths',
         'cosmic_learning_path_steps', 'cosmic_learning_enrollments', 'cosmic_learning_progress', 'cosmic_learning_groups',
         'cosmic_learning_group_members', 'cosmic_quest_board', 'cosmic_quest_progress', 'cosmic_game_guide_revisions',
         'cosmic_game_guide_reports', 'cosmic_game_guide_collaborators', 'cosmic_quiz_challenges', 'cosmic_push_preferences',
         'cosmic_feature_flags', 'cosmic_feature_visits', 'cosmic_spaces_workspace_shares', 'cosmic_chat_xp_adjustments',
         'cosmic_chat_ip_bans', 'cosmic_chat_device_bans', 'community_submissions', 'community_reviews',
         'source_lockfiles'
       ) or jsonb_typeof(event->'seq') is distinct from 'number' or
       jsonb_typeof(event->'record_key') is distinct from 'string' or
       jsonb_typeof(event->'deleted') is distinct from 'boolean' or
       (event->>'deleted' = 'false' and jsonb_typeof(event->'payload') is distinct from 'object') or
       (event->>'deleted' = 'true' and event->'payload' is distinct from 'null'::jsonb) or
       (event->>'table_name' = 'accounts' and (event->'payload') ? 'account_token') then
      raise exception 'invalid backup event';
    end if;
    insert into public.cosmic_cloud_backup_current(source_id,table_name,record_key,sequence,deleted,payload)
    values (p_source,event->>'table_name',event->>'record_key',(event->>'seq')::bigint,
            (event->>'deleted')::boolean,nullif(event->'payload','null'::jsonb))
    on conflict (source_id,table_name,record_key) do update
      set sequence=excluded.sequence,deleted=excluded.deleted,payload=excluded.payload,updated_at=now()
      where cosmic_cloud_backup_current.sequence < excluded.sequence;
  end loop;
end;
$$;
revoke all on function public.cosmic_cloud_backup_apply(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.cosmic_cloud_backup_apply(uuid,jsonb) to service_role;

commit;
