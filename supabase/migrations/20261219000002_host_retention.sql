-- Host memory and log retention. Memory (line text, highlights, topics,
-- addressed players) only lives while its game does: redacted at game end
-- (sid given, keeping the closing line's own row) and for any session whose
-- room ended or expired. Redacted metric rows are deleted after 90 days.
create function public.redact_host_memory(sid uuid default null, keep_key text default null)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  update ai_events e
    set output_text = null, highlight = null, topic = null, target_ids = '{}',
        input_payload = null, redacted_at = now()
  where e.redacted_at is null
    and (
      (sid is not null and e.session_id = sid and e.request_key is distinct from keep_key)
      or (sid is null and (
        e.session_id is null
        or e.created_at < now() - interval '1 day'
        or e.session_id in (
          select s.id from game_sessions s join rooms r on r.id = s.room_id
          where r.status in ('ended', 'expired') or r.expires_at < now()
        )
      ))
    );
  get diagnostics n = row_count;
  if sid is null then
    delete from ai_events where redacted_at < now() - interval '90 days';
  end if;
  return n;
end $$;
revoke all on function public.redact_host_memory(uuid, text) from public, anon, authenticated;
grant execute on function public.redact_host_memory(uuid, text) to service_role;
