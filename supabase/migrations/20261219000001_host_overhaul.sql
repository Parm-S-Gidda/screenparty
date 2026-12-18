-- Phase 3 Virtual Host overhaul. Additive only: no existing row or object is
-- deleted here. Legacy public voice clips keep working and are reported by
-- scripts/voice-audit.ts for a separate, approved cleanup.

-- Room controls. host_style is the owner's commentary level (changeable mid
-- game); tease_opt_out is a player's private opt-out from targeted teasing.
-- Both are service-role only like the rest of these tables.
alter table public.game_sessions
  add column host_style text not null default 'friendly'
    check (host_style in ('friendly', 'teasing', 'off'));
alter table public.room_players
  add column tease_opt_out boolean not null default false;

-- ai_events doubles as the request ledger (one row per session + request key,
-- so a reload or second tab never pays twice), the room-only memory
-- (highlight / topic / target_ids, redacted at game end or expiry) and
-- redacted metrics. input_payload is no longer written with raw context.
alter table public.ai_events
  add column request_key text,
  add column phase_id uuid,
  add column status text not null default 'done'
    check (status in ('pending', 'done', 'skipped', 'failed')),
  add column source text,
  add column highlight jsonb,
  add column topic text,
  add column target_ids uuid[] not null default '{}',
  add column delivered_at timestamptz,
  add column audio_bucket text,
  add column audio_path text,
  add column latency_ms integer,
  add column llm_ms integer,
  add column tts_ms integer,
  add column characters integer not null default 0,
  add column cache_hit boolean,
  add column fallback_reason text,
  add column redacted_at timestamptz,
  add constraint ai_events_request unique (session_id, request_key);
create index ai_events_session_created on public.ai_events (session_id, created_at desc);

-- Voice provenance. Old rows are key_version 1 (voice id + text only) in the
-- public bucket; new rows record the full configuration behind the key and a
-- privacy scope. Personal clips live in a private bucket with an expiry.
alter table public.voice_clips
  add column key_version integer not null default 1,
  add column model_id text,
  add column settings_hash text,
  add column voice_revision text,
  add column scope text not null default 'legacy_public'
    check (scope in ('legacy_public', 'generic', 'personal')),
  add column bucket text not null default 'voice',
  add column storage_path text,
  add column session_id uuid references public.game_sessions (id) on delete set null,
  add column characters integer,
  add column expires_at timestamptz;
alter table public.voice_clips
  alter column key_version set default 2,
  alter column scope drop default;
update public.voice_clips set storage_path = cache_key || '.mp3' where storage_path is null;
create index voice_clips_expiry on public.voice_clips (expires_at) where expires_at is not null;

insert into storage.buckets (id, name, public)
values ('voice-private', 'voice-private', false)
on conflict (id) do nothing;

-- Atomic usage metering: one statement checks the cap and adds, so concurrent
-- rooms can't both pass a read-then-write check. A negative amount releases a
-- reservation (never below zero). Returns false when the cap would be passed.
create function public.increment_usage(uid uuid, metric_name text, amount integer, cap integer default null)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare
  period date := date_trunc('month', now() at time zone 'utc')::date;
  ok boolean;
begin
  if amount = 0 then return true; end if;
  insert into usage_limits (user_id, metric, period_start, used)
    values (uid, metric_name, period, 0)
    on conflict (user_id, metric, period_start) do nothing;
  if amount < 0 then
    update usage_limits set used = greatest(used + amount, 0)
      where user_id = uid and metric = metric_name and period_start = period;
    return true;
  end if;
  update usage_limits set used = used + amount
    where user_id = uid and metric = metric_name and period_start = period
      and (cap is null or used + amount <= cap)
    returning true into ok;
  return coalesce(ok, false);
end $$;
revoke all on function public.increment_usage(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.increment_usage(uuid, text, integer, integer) to service_role;
