-- Kicks and leaves are updates. A cascading account deletion must not attempt
-- to recreate a signal for a deleted room under the auth service's role.
drop trigger signal_roster on public.room_players;
create trigger signal_roster after insert or update on public.room_players
  for each row execute function public.signal_room();
