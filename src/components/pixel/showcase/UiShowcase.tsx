"use client";

// Ui section of /dev/pixel (owned by the Ui work stream): every .pixel UI
// primitive from src/styles/pixel/ui.css on one page.

import { useState } from "react";
import { Panel, RoundBanner, TapedLabel } from "@/components/cartoon/Panel";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { Stamp } from "@/components/cartoon/Stamp";
import { TimerBar } from "@/components/cartoon/TimerBar";
import { PlayerStand } from "@/components/cartoon/PlayerStand";
import { DoneCheck } from "@/components/cartoon/DoneCheck";
import { Burst, DoodleStar, ScribbleUnderline } from "@/components/cartoon/Doodles";
import { Podium } from "@/components/game/Podium";
import { Scoreboard } from "@/components/game/Scoreboard";
import { TeamTotalsBar } from "@/components/game/TeamTotals";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PIXEL_ICON_NAMES, PixelIcon } from "@/components/pixel/icons";
import type { RoomStatePlayer } from "@/lib/game/types";

const RAMPS = ["ink", "cream", "mustard", "tomato", "teal", "coral", "grape", "leaf", "sky"];

const PLAYERS: RoomStatePlayer[] = [
  { id: "a", username: "Pixel Pete", avatarId: "a1", isHost: false, team: "red" },
  { id: "b", username: "Bitsy", avatarId: "a2", isHost: false, team: "blue" },
  { id: "c", username: "Chiptune", avatarId: "a3", isHost: false, team: "red" },
  { id: "d", username: "Dither Dan", avatarId: "a4", isHost: false, team: "blue" },
  { id: "e", username: "Eight Bit", avatarId: "a5", isHost: false, team: null },
];
const SCORES = [
  { playerId: "a", score: 1450 },
  { playerId: "b", score: 1200 },
  { playerId: "c", score: 980 },
  { playerId: "d", score: 980 },
  { playerId: "e", score: 300 },
];

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="font-score mb-4 text-xs uppercase" style={{ color: "var(--p-mustard-2)" }}>{children}</h3>;
}

export function UiShowcase() {
  // timers re-open every visit so all three states are visible at once
  const [openedAt] = useState(() => ({
    full: new Date(Date.now()).toISOString(),
    low: new Date(Date.now() - 22_000).toISOString(),
    last: new Date(Date.now() - 56_000).toISOString(),
  }));
  const [on, setOn] = useState(true);

  return (
    <section className="space-y-12">
      <h2 className="font-display text-4xl md:text-6xl">UI skin</h2>

      <div>
        <H>Type scale</H>
        <div className="space-y-3">
          <p className="font-display text-6xl leading-none">Fact Frenzy</p>
          <p className="font-display text-4xl leading-none">Round 3 of 5</p>
          <p className="font-hand text-2xl">Which planet has the most moons? Pixelify Sans 500 for questions.</p>
          <p className="font-hand text-lg">Body copy, short and readable from the couch.</p>
          <p className="font-score text-5xl">1450</p>
          <p className="font-score text-2xl">ROOM ABCD</p>
          <p className="font-score text-xs uppercase">Short label</p>
        </div>
      </div>

      <div>
        <H>Palette</H>
        <div className="grid gap-2">
          {RAMPS.map((r) => (
            <div key={r} className="flex items-center gap-2">
              <span className="font-score w-20 text-[10px] uppercase">{r}</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className="h-8 w-12 md:w-16" style={{ background: `var(--p-${r}-${n})` }} title={`--p-${r}-${n}`} />
              ))}
            </div>
          ))}
          <div className="flex items-center gap-2">
            <span className="font-score w-20 text-[10px] uppercase">night</span>
            {[0, 1, 2].map((n) => (
              <span key={n} className="h-8 w-12 md:w-16" style={{ background: `var(--p-night-${n})`, outline: "var(--px) solid var(--p-ink-2)" }} />
            ))}
          </div>
        </div>
      </div>

      <div>
        <H>Panels</H>
        <div className="flex flex-wrap items-start gap-8">
          <Panel tape className="max-w-sm p-6">
            <p className="font-display text-2xl">Panel + tape</p>
            <p className="font-hand text-lg">Cream fill, notched ink frame, bevel, hard drop.</p>
          </Panel>
          <div className="panel-paper max-w-xs p-5">
            <p className="font-display text-xl">panel-paper</p>
            <p className="font-hand">Smaller drop for rows and chips of paper.</p>
          </div>
          <TapedLabel>
            <span className="font-hand text-lg">Taped label</span>
          </TapedLabel>
          <RoundBanner title="Fact Frenzy" subtitle="Round 3" />
          <Card className="w-64">
            <CardHeader>
              <CardTitle>shadcn Card</CardTitle>
            </CardHeader>
            <CardContent className="font-hand">data-slot=card</CardContent>
          </Card>
        </div>
        <div className="band-curtain mt-8 px-6 py-6">
          <p className="font-display text-2xl">band-curtain</p>
        </div>
      </div>

      <div>
        <H>Buttons</H>
        <div className="flex flex-wrap items-center gap-6">
          <RoughButton>Start game</RoughButton>
          <RoughButton color="var(--teal)" textColor="var(--p-ink-4)">Teal</RoughButton>
          <RoughButton color="var(--tomato)" textColor="var(--p-cream-1)">Tomato</RoughButton>
          <RoughButton color="var(--p-ink-3)" textColor="var(--p-cream-2)">Ink</RoughButton>
          <RoughButton disabled>Disabled</RoughButton>
          <button className="btn-rough px-6 py-3 text-xl ring-0" autoFocus>
            Focused
          </button>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-6">
          <Button>Default</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="destructive">Destructive</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="link">Link</Button>
          <Button disabled>Disabled</Button>
        </div>
      </div>

      <div>
        <H>Inputs, chips, badges</H>
        <div className="flex flex-wrap items-center gap-6">
          <Input className="w-64" placeholder="Type your answer" />
          <Input className="w-40 font-score text-center text-xl uppercase" defaultValue="ABCD" />
          <label className="flex items-center gap-3">
            <Switch checked={on} onCheckedChange={setOn} />
            <span className="font-hand text-lg">Teams</span>
          </label>
          <span className="chip">Trivia</span>
          <span className="chip">8 players</span>
          <Badge>Badge</Badge>
          <Badge variant="secondary">Secondary</Badge>
          <Badge variant="destructive">Hot</Badge>
          <div className="relative flex h-16 w-16 items-center justify-center bg-[var(--p-night-2)]">
            <DoneCheck />
          </div>
        </div>
      </div>

      <div>
        <H>Stamps</H>
        <div className="flex flex-wrap items-center gap-10">
          <Stamp color="green">Correct!</Stamp>
          <Stamp color="red">Nope!</Stamp>
          <Stamp color="mustard" size="md">Time&apos;s up</Stamp>
          <Stamp color="ink" size="md">Locked</Stamp>
        </div>
      </div>

      <div>
        <H>Timer bar states</H>
        <div className="max-w-3xl space-y-6">
          <TimerBar openedAt={openedAt.full} seconds={60} />
          <TimerBar openedAt={openedAt.low} seconds={30} />
          <TimerBar openedAt={openedAt.last} seconds={60} />
        </div>
      </div>

      <div>
        <H>Doodles</H>
        <div className="flex flex-wrap items-center gap-16 py-10">
          <Burst>
            <span className="font-display text-3xl" style={{ color: "var(--p-ink-4)", textShadow: "none" }}>
              BUZZ!
            </span>
          </Burst>
          <DoodleStar size={48} />
          <DoodleStar size={32} color="var(--p-coral-3)" />
          <div className="w-48">
            <p className="font-display text-2xl">Underline</p>
            <ScribbleUnderline />
          </div>
        </div>
      </div>

      <div>
        <H>Contestants</H>
        <div className="flex flex-wrap items-end gap-8">
          <PlayerStand avatarId="a1" name="Pixel Pete" score={1450} />
          <PlayerStand avatarId="a2" name="Bitsy" score={1200} team="blue" />
          <PlayerStand avatarId="a3" name="Chiptune" score={980} team="red" highlight />
        </div>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <H>Scoreboard</H>
          <Scoreboard players={PLAYERS} scores={SCORES} highlightPlayerId="b" />
          <div className="mt-6">
            <TeamTotalsBar players={PLAYERS} scores={SCORES} />
          </div>
          <div className="mt-6 max-w-sm">
            <Scoreboard players={PLAYERS.slice(0, 3)} scores={SCORES} compact />
          </div>
        </div>
        <div>
          <H>Podium</H>
          <Podium
            players={PLAYERS}
            podium={[
              { place: 1, playerIds: ["a"], score: 1450 },
              { place: 2, playerIds: ["b"], score: 1200 },
              { place: 3, playerIds: ["c", "d"], score: 980 },
            ]}
          />
        </div>
      </div>

      <div>
        <H>Icons (16 x 16, shown 2x and 3x)</H>
        <div className="flex flex-wrap gap-6">
          {PIXEL_ICON_NAMES.map((n) => (
            <div key={n} className="flex flex-col items-center gap-2">
              <PixelIcon name={n} size={48} style={{ color: "var(--p-cream-2)" }} />
              <PixelIcon name={n} size={32} outline="var(--p-ink-5)" style={{ color: "var(--p-mustard-3)" }} />
              <span className="font-score text-[8px] uppercase">{n}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
