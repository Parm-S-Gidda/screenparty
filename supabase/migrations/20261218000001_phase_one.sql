-- Only the API may read game rows. Realtime carries opaque invalidations.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke update on public.profiles from public, anon, authenticated;
grant update(display_name) on public.profiles to authenticated;
revoke all on public.rooms, public.room_players, public.game_sessions,
  public.buzzes, public.answers, public.scores from public, anon, authenticated;
alter publication supabase_realtime drop table public.rooms, public.room_players,
  public.game_sessions, public.buzzes, public.scores;

create table public.room_signals (
  room_id uuid primary key references public.rooms on delete cascade,
  revision uuid not null default gen_random_uuid()
);
alter table public.room_signals enable row level security;
revoke all on public.room_signals from public, anon, authenticated;
grant select on public.room_signals to anon, authenticated;
grant all on public.room_signals to service_role;
create policy "opaque room changes" on public.room_signals for select using (true);
alter publication supabase_realtime add table public.room_signals;

create function public.signal_room() returns trigger language plpgsql
set search_path = public, pg_temp as $$
declare rid uuid;
begin
  if tg_table_name = 'rooms' then rid := new.id;
  elsif tg_table_name in ('buzzes','scores') then
    select room_id into rid from game_sessions where id = new.session_id;
  else rid := coalesce(new.room_id,old.room_id);
  end if;
  insert into room_signals (room_id) select id from rooms where id = rid
    on conflict (room_id) do update set revision = gen_random_uuid();
  return null;
end $$;
create trigger signal_status after update of status on public.rooms for each row execute function public.signal_room();
create trigger signal_roster after insert or update or delete on public.room_players for each row execute function public.signal_room();
create trigger signal_game after insert or update of updated_at on public.game_sessions for each row execute function public.signal_room();
create trigger signal_buzz after insert or update on public.buzzes for each row execute function public.signal_room();
create trigger signal_score after update of score on public.scores for each row execute function public.signal_room();

-- A phase survives vote counts, speech and polling, but changes on each turn.
alter table public.game_sessions add column phase_id uuid not null default gen_random_uuid(),
  add column action_token uuid, add column busy_until timestamptz;
create function public.rotate_phase() returns trigger language plpgsql as $$
begin
  if (new.current_state,new.current_question_index,new.current_player_id,
      new.public_payload #> '{buzz,answerOpen}',new.public_payload #> '{numGuessing,index}',
      new.public_payload #> '{numGuessing,shown}')
    is distinct from
     (old.current_state,old.current_question_index,old.current_player_id,
      old.public_payload #> '{buzz,answerOpen}',old.public_payload #> '{numGuessing,index}',
      old.public_payload #> '{numGuessing,shown}') then
    new.phase_id := gen_random_uuid();
  end if;
  return new;
end $$;
create trigger rotate_phase before update on public.game_sessions for each row execute function public.rotate_phase();

-- Serialize admission against other joins and the host's start claim.
create function public.join_lobby(sid uuid, nickname text, avatar text)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  s game_sessions%rowtype;
  n int;
  reds int;
  taken boolean;
  pid uuid;
  token uuid;
  side text;
begin
  select * into strict s from game_sessions where id = sid for update;
  if s.current_state <> 'LOBBY' or s.busy_until > now() or not exists
    (select 1 from rooms where id = s.room_id and status = 'lobby' and expires_at > now()) then
    return jsonb_build_object('error','Lobby unavailable');
  end if;
  select count(*), count(*) filter(where team='red'), bool_or(lower(username)=lower(nickname))
    into n, reds, taken from room_players where room_id=s.room_id and not is_kicked;
  if n >= coalesce((s.settings->>'maxPlayers')::int,5) then
    return jsonb_build_object('error','This room is full');
  end if;
  if taken then return jsonb_build_object('error','That name is taken in this room'); end if;
  if (s.settings->>'teamsEnabled')::boolean then
    side := case when reds*2 <= n then 'red' else 'blue' end;
  end if;
  insert into room_players(room_id,username,avatar_id,team) values(s.room_id,nickname,avatar,side) returning id into pid;
  insert into player_secrets(player_id) values(pid) returning session_token into token;
  return jsonb_build_object('playerId',pid,'token',token);
end $$;
revoke execute on function public.join_lobby(uuid,text,text) from public, anon, authenticated;
grant execute on function public.join_lobby(uuid,text,text) to service_role;
