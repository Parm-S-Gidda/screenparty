// Who stands in each game's world. Same cast as PublicGameCard's pixel thumbs
// (keep the two in step).
export const GAME_HOST_SPRITE: Record<string, string> = {
  buzz_trivia: "nerd",
  ttal: "detective",
  wyr: "cowboy",
  mlt: "party",
  hol: "viking",
  gtp: "chef",
  tank: "pirate",
  charades: "artist",
  num: "robot",
};

export const gameHostSprite = (gameType: string) => GAME_HOST_SPRITE[gameType] ?? "party";
