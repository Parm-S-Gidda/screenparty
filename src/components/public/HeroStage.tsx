import { PixelBackdrop } from "@/components/pixel/backdrops/PixelBackdrop";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconArrowDown, IconArrowUp } from "@/components/pixel/icons";
import { AVATAR_ANIMATIONS } from "@/lib/pixel/avatarSprites";

// Hero focal moment, built from real pixel pieces: a CRT switches on (stepped,
// line -> picture) into a live Higher or Lower round in its mountain world,
// then a phone controller steps up and its player spawns in to vote.
// All motion is CSS (src/styles/pixel/site.css); reduced motion shows the end state.

const VOTERS = [
  { id: "viking", up: true },
  { id: "queen", up: false },
  { id: "robot", up: true },
  { id: "cool", up: true },
];

// the phone's player poofs in once the phone has landed
const SPAWN_AT = 1.1;
const spawnDur = AVATAR_ANIMATIONS.spawn.frames / AVATAR_ANIMATIONS.spawn.fps;

export function HeroStage() {
  return (
    <div className="site-stage" aria-hidden>
      <div className="site-tv">
        <div className="site-tv-screen">
          <div className="site-tv-on">
            <PixelBackdrop scene="hol" contained />
            <div className="site-hol">
              <div className="site-hol-cards">
                <div className="panel site-hol-card">
                  <span className="font-display site-hol-name">Mount Everest</span>
                  <span className="px-frame font-score site-hol-value">8,849 m</span>
                </div>
                <span className="px-badge font-score site-hol-vs">VS</span>
                <div className="panel site-hol-card">
                  <span className="font-display site-hol-name">K2</span>
                  <span className="px-frame px-dark font-score site-hol-value site-hol-value--q">?</span>
                </div>
              </div>
              <div className="px-bar site-hol-bar">
                {Array.from({ length: 10 }, (_, i) => (
                  <span key={i} className="px-bar-seg" data-on={i < 6 ? "" : undefined} />
                ))}
              </div>
              <div className="site-hol-voters">
                {VOTERS.map((v) => (
                  <span key={v.id} className="site-hol-voter">
                    <span className="site-hol-pick" data-up={v.up ? "" : undefined}>
                      {v.up ? <IconArrowUp size={16} /> : <IconArrowDown size={16} />}
                    </span>
                    <PixelSprite avatarId={v.id} size={32} className="px-s2" />
                  </span>
                ))}
              </div>
            </div>
          </div>
          <i className="site-tv-glass" />
        </div>
        <div className="site-tv-controls">
          {/* knobs left: the phone overlaps the right end of the set */}
          <span className="site-tv-knobs">
            <b className="site-tv-led" />
            <i />
            <i />
          </span>
          <span className="site-tv-grille" />
        </div>
      </div>

      <div className="site-phone">
        <div className="site-phone-screen">
          <PixelSprite
            avatarId="party"
            animation="spawn"
            then="idle"
            size={32}
            className="px-s2"
            style={{ animationDelay: `${SPAWN_AT}s, ${SPAWN_AT + spawnDur}s` }}
          />
          <span className="font-score site-phone-label">Your vote</span>
          <span className="px-btn site-phone-btn" data-tone="teal">
            <IconArrowUp size={16} /> Higher
          </span>
          <span className="px-btn site-phone-btn" data-tone="coral">
            <IconArrowDown size={16} /> Lower
          </span>
        </div>
      </div>
    </div>
  );
}
