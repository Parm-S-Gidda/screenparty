-- Serialize votes, the timer and manual reveals on the same round. A reader
-- can see either the open ballot or the complete reveal with updated scores.
create function public.wyr_round_action(
  sid uuid, expected_phase uuid, voter uuid default null,
  pick text default null, guess text default null, close_now boolean default false
) returns text language plpgsql set search_path = public, pg_temp as $$
declare
  s game_sessions%rowtype;
  roster uuid[];
  ballots wyr_answers[];
  votes_a int;
  votes_b int;
  majority text;
  team_picks jsonb;
  winners uuid[];
  points int;
begin
  select * into s from game_sessions where id = sid for update;
  if not found or s.game_type <> 'wyr' or s.current_state <> 'WYR_CHOOSING'
    or s.phase_id is distinct from expected_phase then return 'stale'; end if;

  select array_agg(id) into roster from room_players where room_id = s.room_id and not is_kicked;
  if voter is not null then
    if not coalesce(voter = any(roster), false) then return 'inactive'; end if;
    insert into wyr_answers(session_id, question_index, player_id, choice, prediction)
      values(sid, s.current_question_index, voter, pick, guess)
      on conflict (session_id, question_index, player_id) do nothing;
    if not found then return 'duplicate'; end if;
  end if;

  select array_agg(a order by a.created_at, a.player_id),
         count(*) filter (where choice = 'a'), count(*) filter (where choice = 'b')
    into ballots, votes_a, votes_b from wyr_answers a
    where session_id = sid and question_index = s.current_question_index and player_id = any(roster);
  if not close_now and (roster is null or votes_a + votes_b < cardinality(roster)) then
    if voter is not null then update game_sessions set updated_at = now() where id = sid; end if;
    return 'waiting';
  end if;

  majority := case when votes_a > votes_b then 'a' when votes_b > votes_a then 'b' else 'tie' end;
  points := coalesce((s.public_payload #>> '{wyrRound,points}')::int, 100);
  if coalesce((s.settings->>'teamsEnabled')::boolean, false) then
    select jsonb_object_agg(team, case when balance > 0 then 'a' when balance < 0 then 'b' else 'tie' end)
    into team_picks from (
      select t.team, sum(case a.choice when 'a' then 1 when 'b' then -1 else 0 end) as balance
      from (values ('red'), ('blue')) t(team)
      left join room_players p on p.id = any(roster) and p.team = t.team
      left join unnest(ballots) a on a.player_id = p.id group by t.team
    ) tally;
  end if;

  select coalesce(array_agg(a.player_id), '{}'::uuid[]) into winners
    from unnest(ballots) a join room_players p on p.id = a.player_id
    where a.prediction = case when team_picks is null then majority
      when p.team = 'red' then team_picks->>'blue' when p.team = 'blue' then team_picks->>'red' end;

  update scores set score = score + points, updated_at = now()
    where session_id = sid and player_id = any(winners);
  update game_sessions set current_state = 'REVEAL', updated_at = now(),
    public_payload = s.public_payload || jsonb_build_object('wyrReveal', jsonb_strip_nulls(jsonb_build_object(
      'countA', votes_a, 'countB', votes_b, 'majority', majority,
      'choices', coalesce((select jsonb_agg(jsonb_build_object('playerId', a.player_id, 'choice', a.choice))
        from unnest(ballots) a), '[]'::jsonb),
      'correctPredictorIds', winners, 'predictorPoints', points, 'teamMajorities', team_picks,
      'timedOut', votes_a + votes_b = 0
    ))) where id = sid;
  return 'revealed';
end $$;

revoke all on function public.wyr_round_action from public, anon, authenticated;
grant execute on function public.wyr_round_action to service_role;

-- If the final outstanding voter leaves, the others should not have to
-- wait for a timer or a host. Check before the roster notification trigger.
create function public.check_wyr_departure() returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  perform wyr_round_action(id, phase_id) from game_sessions
    where room_id = new.room_id and game_type = 'wyr' and current_state = 'WYR_CHOOSING';
  return null;
end $$;
revoke all on function public.check_wyr_departure from public, anon, authenticated;
grant execute on function public.check_wyr_departure to service_role;
create trigger check_wyr_departure after update of is_kicked on public.room_players
  for each row when (new.is_kicked and not old.is_kicked) execute function public.check_wyr_departure();
