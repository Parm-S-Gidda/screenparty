-- Serialize writing and voting against the host's clock and player departures.
-- A reveal and its score changes must be visible together.
create function public.ttal_turn(
  sid uuid, expected_phase uuid, participant uuid default null,
  lines text[] default null, ballot uuid default null, close_now boolean default false
) returns text language plpgsql set search_path = public, pg_temp as $$
declare
  s game_sessions%rowtype;
  roster uuid[];
  seats jsonb;
  seat_count int;
  cycle int;
  turn_idx int;
  subject uuid;
  cards jsonb;
  target uuid;
  votes jsonb;
  correct uuid[];
  fooled uuid[];
  reward int;
  bonus int;
  departed boolean;
begin
  select * into s from game_sessions where id = sid for update;
  if not found or s.game_type <> 'ttal' or s.phase_id is distinct from expected_phase
    or s.current_state not in ('COLLECTING','SCOREBOARD','VOTING') then return 'stale'; end if;

  seats := s.settings->'subjectOrder';
  seat_count := jsonb_array_length(seats);
  cycle := s.current_question_index / seat_count;
  select coalesce(array_agg(id),'{}') into roster from room_players
    where room_id = s.room_id and not is_kicked;
  if participant is not null and not (participant = any(roster)) then return 'inactive'; end if;

  if s.current_state = 'COLLECTING' then
    if participant is not null then
      if now() >= (s.public_payload->>'collectingOpenedAt')::timestamptz
        + make_interval(secs => (s.settings->>'collectingSeconds')::int) then return 'late'; end if;
      if cardinality(lines) is distinct from 3 then return 'invalid'; end if;
      insert into ttal_statements(session_id,player_id,round_number,statement_index,text,is_odd)
        select sid, participant, cycle, i-1, lines[i],
          i = case when s.settings->>'variation' = 'two_lies' then 1 else 3 end
        from generate_series(1,3) i on conflict do nothing;
      if not found then return 'duplicate'; end if;
    end if;
    if not close_now and (cardinality(roster) = 0 or exists (
      select 1 from unnest(roster) p where not exists (
        select 1 from ttal_statements t where t.session_id = sid and t.round_number = cycle and t.player_id = p
      )
    )) then
      update game_sessions set updated_at = now() where id = sid;
      return 'waiting';
    end if;
  end if;

  if s.current_state in ('COLLECTING','SCOREBOARD') then
    -- Find the next active writer in the original shuffled order. A round
    -- always occupies a full block of seats, including the ones we skip.
    select i, (seats->>(i % seat_count))::uuid into turn_idx, subject
      from generate_series(s.current_question_index + case when s.current_state='SCOREBOARD' then 1 else 0 end,
                           (cycle+1)*seat_count-1) i
      where (seats->>(i % seat_count))::uuid = any(roster)
        and exists (select 1 from ttal_statements t where t.session_id = sid and t.round_number = cycle
                    and t.player_id = (seats->>(i % seat_count))::uuid)
      order by i limit 1;
    if subject is null then
      if (cycle+1)*seat_count >= s.question_count then return 'finished'; end if;
      update game_sessions set current_state='COLLECTING', current_question_index=(cycle+1)*seat_count,
        current_player_id=null, updated_at=now(), public_payload=jsonb_build_object('collectingOpenedAt',now())
        where id=sid;
      return 'writing';
    end if;
    select jsonb_agg(jsonb_build_object('id',id,'text',text) order by random()) into cards
      from ttal_statements where session_id=sid and player_id=subject and round_number=cycle;
    update game_sessions set current_state='VOTING', current_question_index=turn_idx,
      current_player_id=subject, updated_at=now(),
      public_payload=jsonb_build_object('ttalRound',jsonb_build_object('subjectId',subject,
        'statements',cards,'votingOpenedAt',now())) where id=sid;
    return 'voting';
  end if;

  subject := s.current_player_id;
  departed := not (subject = any(roster));
  if participant is not null then
    if participant=subject or not exists (select 1 from ttal_statements where session_id=sid
      and round_number=cycle and player_id=subject and id=ballot) then return 'invalid'; end if;
    if s.host_mode='virtual' and now() >= (s.public_payload #>> '{ttalRound,votingOpenedAt}')::timestamptz
      + make_interval(secs => (s.settings->>'autoSkipSeconds')::int) then return 'late'; end if;
    insert into ttal_votes(session_id,subject_player_id,voter_player_id,statement_id,round_number)
      values(sid,subject,participant,ballot,cycle) on conflict do nothing;
    if not found then return 'duplicate'; end if;
  end if;

  select id into strict target from ttal_statements
    where session_id=sid and player_id=subject and round_number=cycle and is_odd;
  select coalesce(jsonb_agg(jsonb_build_object('voterId',voter_player_id,'statementId',statement_id)),'[]'),
    coalesce(array_agg(voter_player_id) filter (where statement_id=target),'{}'),
    coalesce(array_agg(voter_player_id) filter (where statement_id<>target),'{}')
    into votes, correct, fooled from ttal_votes where session_id=sid and subject_player_id=subject
      and round_number=cycle and voter_player_id=any(roster) and not departed;

  -- Virtual mode waits for the statement readings or the deadline.
  if not close_now and not departed and
    (s.host_mode='virtual' or jsonb_array_length(votes)<cardinality(roster)-1) then
    update game_sessions set updated_at=now() where id=sid;
    return 'waiting';
  end if;

  reward := coalesce((s.settings #>> '{ttalPoints,correctGuess}')::int,100);
  bonus := cardinality(fooled) * coalesce((s.settings #>> '{ttalPoints,perFooled}')::int,50);
  update scores set score=score + case when player_id=subject then bonus else reward end, updated_at=now()
    where session_id=sid and (player_id=subject or player_id=any(correct));
  update game_sessions set current_state='REVEAL', updated_at=now(),
    public_payload = s.public_payload || jsonb_build_object('skipped',departed,'ttalReveal',jsonb_build_object(
      'openedAt',now(),'oddStatementId',case when not departed then target end,'votes',votes,
      'correctVoterIds',correct,'fooledVoterIds',fooled,'subjectPoints',bonus,'guesserPoints',reward))
    where id=sid;
  return 'revealed';
end $$;
revoke all on function public.ttal_turn from public, anon, authenticated;
grant execute on function public.ttal_turn to service_role;

create function public.check_ttal_departure() returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  perform ttal_turn(id,phase_id) from game_sessions where room_id=new.room_id and game_type='ttal'
    and current_state in ('COLLECTING','VOTING');
  return null;
end $$;
revoke all on function public.check_ttal_departure from public, anon, authenticated;
grant execute on function public.check_ttal_departure to service_role;
create trigger check_ttal_departure after update of is_kicked on public.room_players
  for each row when (new.is_kicked and not old.is_kicked) execute function public.check_ttal_departure();
