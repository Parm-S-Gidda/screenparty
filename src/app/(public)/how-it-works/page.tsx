import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME, LIMITS } from "@/lib/constants";
import { AVAILABLE_GAMES } from "@/lib/games";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconCheck, PixelIcon } from "@/components/pixel/icons";
import { PublicFAQ } from "@/components/public/PublicFAQ";
import { RevealItem, RevealList } from "@/components/public/Reveal";
import { ClosingCta, PageHeader, SectionHeading, TextLink } from "@/components/public/PageParts";

export const metadata: Metadata = {
  title: { absolute: `How ScreenParty Works | Phone-Controlled Party Games` },
  description:
    "One screen, everyone's phone, no app. Learn how to set up ScreenParty, create a room, and have your friends playing in minutes.",
  openGraph: {
    title: `How ScreenParty Works | Phone-Controlled Party Games`,
    description:
      "One screen, everyone's phone, no app. Learn how to set up ScreenParty on a TV, laptop, or projector.",
  },
};

const HOW_FAQS = [
  {
    q: "What browsers are supported?",
    a: "ScreenParty works in any modern browser, Chrome, Firefox, Safari, and Edge on both desktop and mobile. No browser extensions required.",
  },
  {
    q: "Does ScreenParty work on iPhone and Android?",
    a: "Yes. Players join from any smartphone browser. iPhones use Safari or Chrome, Android phones use Chrome or any installed browser.",
  },
  {
    q: "Can I use a smart TV?",
    a: "If the smart TV has a built-in browser you can navigate to the room URL. Alternatively, connect a laptop, a tablet, or a streaming stick with a browser to use the TV as a display.",
  },
  {
    q: "How do players join without an account?",
    a: "Players go to screenparty.gg/join, type the room code from the big screen, pick a mascot, and they're in. No email, no password, no download.",
  },
  {
    q: "What happens when a room expires?",
    a: `Rooms expire after ${LIMITS.free.roomTtlHours} hours on the free plan, ${LIMITS.party_plus.roomTtlHours} hours with Party+, and ${LIMITS.pro_host.roomTtlHours} hours with Pro Host. Expired rooms are no longer joinable. Scores are shown at the end of each game regardless of the room session.`,
  },
  {
    q: "Can I switch games without making everyone rejoin?",
    a: "Yes. From your dashboard, you can start a new game session in the same room. Players who are already in the lobby stay connected.",
  },
  {
    q: "Can ScreenParty be played remotely over video call?",
    a: "Yes. Share the main game screen as a window in your video call and everyone joins the game from their phone wherever they are. The Virtual Host handles all pacing so you can focus on the call.",
  },
  {
    q: "Does the host need to stay on the game screen?",
    a: "In manual mode, the host advances rounds from the main screen. With the Virtual Host on, everything is automated and the host can play on their phone like everyone else.",
  },
];

export default function HowItWorksPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: `How to use ${BRAND_NAME}`,
    description: "Set up a browser party game on a TV or laptop and have friends join from their phones.",
    step: [
      {
        "@type": "HowToStep",
        name: "Create a free account",
        text: "Sign up at ScreenParty in under a minute. No credit card required.",
      },
      {
        "@type": "HowToStep",
        name: "Choose a game and create a room",
        text: "Pick from nine party games and create a room. A four-letter room code is generated.",
      },
      {
        "@type": "HowToStep",
        name: "Put the big screen on the room URL",
        text: "Open the room on your TV, laptop, monitor, or projector. The room code is displayed on screen.",
      },
      {
        "@type": "HowToStep",
        name: "Players join from their phones",
        text: "Everyone types the room code at screenparty.gg/join, picks a mascot, and they appear in the lobby.",
      },
      {
        "@type": "HowToStep",
        name: "Start the game",
        text: "Press start. Run the game yourself or turn on the Virtual Host to automate everything.",
      },
    ],
  };

  const steps = [
    {
      title: "Make a free host account",
      body: "Sign up in under a minute. No credit card. Players never need an account.",
      link: { label: "Sign up free", href: "/signup" },
    },
    {
      title: "Pick a game and open a room",
      body: `Choose from ${AVAILABLE_GAMES.length} games, set the rounds, and pick who hosts: you or the Virtual Host. You get a four-letter room code.`,
      link: { label: "Browse games", href: "/games" },
    },
    {
      title: "Put the room on the big screen",
      body: "Open it on a TV, laptop, monitor or projector. The room code goes up in lights for everyone to see.",
    },
    {
      title: "Everyone joins from their phone",
      body: "Players go to screenparty.gg/join, type the code and pick a character. They pop into the lobby on the big screen.",
      link: { label: "See the join page", href: "/join" },
    },
    {
      title: "Press start",
      body: "Run each round yourself, or let the Virtual Host read the questions, call the results and keep the pace while you play too.",
    },
  ];

  const modes = [
    {
      name: "You host",
      plan: "Every plan",
      points: [
        "You advance each round with a button",
        "Questions appear on screen in silence",
        "Add your own commentary and jokes",
        "Full control of the pace",
      ],
    },
    {
      name: "Virtual Host",
      plan: `Free in beta · ${LIMITS.free.aiHostGamesPerMonth} games a month on Free`,
      points: [
        "Reads every question and prompt out loud",
        "Reacts to buzzes, answers and results",
        "Moves to the next round on its own",
        "You play on your phone like everyone else",
      ],
      link: { label: "Meet the Virtual Host", href: "/virtual-host" },
    },
  ];

  const devices = [
    {
      label: "The big screen",
      items: ["Any laptop or desktop browser", "A smart TV browser", "A laptop plugged into a TV", "A projector on any computer", "An iPad on a stand"],
    },
    {
      label: "The controllers",
      items: ["iPhone with Safari or Chrome", "Android with Chrome or Firefox", "Any tablet", "Anything with a modern browser", "Nothing to install"],
    },
  ];

  return (
    <div className="pixel site-page relative">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <PageHeader
        crumbs={[
          { label: BRAND_NAME, href: "/" },
          { label: "How It Works", href: "/how-it-works" },
        ]}
        title={
          <>
            One screen, <span style={{ color: "var(--p-mustard-2)" }}>everyone&apos;s phone</span>
          </>
        }
        sub="The game goes on the TV. Phones become the controllers. No app, no console, no accounts for players."
        actions={
          <>
            <Link href="/signup" className="px-btn site-btn">
              Host a free game
            </Link>
            <TextLink href="/games">Browse games</TextLink>
          </>
        }
        aside={
          // the whole idea in one picture: the room code on the TV, a phone typing it
          <div aria-hidden className="site-howset">
            <div className="site-tv">
              <div className="site-tv-screen">
                <div className="site-howset-code">
                  <span className="font-score site-howset-label">Room code</span>
                  <span className="font-score site-howset-value">H4YU</span>
                  <span className="site-howset-cast">
                    {["pirate", "alien", "artist", "ghost"].map((id) => (
                      <PixelSprite key={id} avatarId={id} size={32} paused className="px-fixed-size" />
                    ))}
                  </span>
                </div>
                <i className="site-tv-glass" />
              </div>
              <div className="site-tv-controls">
                <span className="site-tv-grille" />
                <span className="site-tv-knobs">
                  <i />
                  <b className="site-tv-led" />
                </span>
              </div>
            </div>
            <div className="site-phone">
              <div className="site-phone-screen">
                <span className="site-mini-boxes">
                  {"H4YU".split("").map((ch) => (
                    <span key={ch} className="px-input font-score site-mini-box">
                      {ch}
                    </span>
                  ))}
                </span>
                <span className="px-btn site-phone-btn" data-tone="mustard">
                  Join
                </span>
              </div>
            </div>
          </div>
        }
      />

      {/* the sequence matters here, so the numbers stay */}
      <section aria-labelledby="steps-heading" className="site-night px-6 py-16 md:py-24">
        <div className="mx-auto w-full max-w-3xl">
          <SectionHeading id="steps-heading" sub="From “what should we play?” to the first question in about two minutes.">
            Getting started
          </SectionHeading>
          <RevealList as="ol" className="site-steps relative flex flex-col gap-5">
            {steps.map((step, i) => (
              <RevealItem as="li" key={step.title} className="panel-paper site-step flex gap-5 p-5 md:p-6">
                <span aria-hidden className="px-badge font-score site-num shrink-0" data-hot={i === 0 ? "" : undefined}>
                  {i + 1}
                </span>
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-display text-xl leading-tight" style={{ color: "var(--p-ink-4)" }}>
                    {step.title}
                  </h3>
                  <p className="font-hand max-w-[56ch] text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                    {step.body}
                  </p>
                  {step.link && (
                    <span className="-mb-2">
                      <TextLink href={step.link.href} onPaper arrow>
                        {step.link.label}
                      </TextLink>
                    </span>
                  )}
                </div>
              </RevealItem>
            ))}
          </RevealList>
        </div>
      </section>

      {/* the host's wallpaper band: who runs the show */}
      <section aria-labelledby="modes-heading" className="site-band site-band--host px-6 py-16 md:py-24">
        <div className="mx-auto w-full max-w-5xl">
          <SectionHeading id="modes-heading" sub="Every game works both ways.">
            Who runs the show?
          </SectionHeading>
          <div className="panel site-story grid md:grid-cols-2">
            {modes.map((mode, i) => (
              <div key={mode.name} className="site-story-step relative flex flex-col gap-4 p-6 md:p-8">
                <div className="flex items-center gap-4">
                  <PixelSprite avatarId={i === 0 ? "party" : "wizard"} size={64} paused className="px-fixed-size shrink-0" />
                  <div>
                    <h3 className="font-display text-2xl" style={{ color: "var(--p-ink-4)" }}>
                      {mode.name}
                    </h3>
                    <p className="font-hand mt-1 text-lg leading-snug" style={{ color: "var(--p-cream-5)" }}>
                      {mode.plan}
                    </p>
                  </div>
                </div>
                <ul className="flex flex-col gap-2">
                  {mode.points.map((pt) => (
                    <li key={pt} className="font-hand flex items-start gap-3 text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                      <IconCheck size={16} className="site-tick" style={{ color: "var(--p-teal-4)" }} />
                      {pt}
                    </li>
                  ))}
                </ul>
                {mode.link && (
                  <span className="mt-auto">
                    <TextLink href={mode.link.href} onPaper arrow>
                      {mode.link.label}
                    </TextLink>
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="devices-heading" className="site-night px-6 py-16 md:py-24">
        <div className="mx-auto w-full max-w-5xl">
          <SectionHeading id="devices-heading">Works on what you already have</SectionHeading>
          <div className="grid gap-6 md:grid-cols-3">
            {devices.map((d, i) => (
              <div key={d.label} className="px-frame site-tile flex flex-col gap-3 p-5">
                <span aria-hidden className="px-frame site-tile-icon" data-tone={i === 0 ? "mustard" : "teal"}>
                  <PixelIcon name={i === 0 ? "play" : "users"} size={32} />
                </span>
                <h3 className="font-display text-xl" style={{ color: "var(--p-cream-1)" }}>
                  {d.label}
                </h3>
                <ul className="font-hand flex flex-col gap-1.5 text-lg" style={{ color: "var(--p-cream-3)" }}>
                  {d.items.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <IconCheck size={16} className="site-tick" style={{ color: "var(--p-mustard-2)" }} />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="px-frame site-tile flex flex-col gap-3 p-5">
              <span aria-hidden className="px-frame site-tile-icon" data-tone="coral">
                <PixelIcon name="volume" size={32} />
              </span>
              <h3 className="font-display text-xl" style={{ color: "var(--p-cream-1)" }}>
                Playing remotely
              </h3>
              <p className="font-hand text-lg leading-snug" style={{ color: "var(--p-cream-3)" }}>
                Share the big screen on Zoom, Meet, FaceTime or Discord. Everyone joins from their own phone, wherever they are.
              </p>
              <p className="font-hand text-lg leading-snug" style={{ color: "var(--p-cream-3)" }}>
                <span style={{ color: "var(--p-mustard-2)" }}>Tip:</span> mute yourself on the call during Fact Frenzy and Virtual Host games so the game audio comes through clearly.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="faq-heading" className="site-night px-6 pb-16 md:pb-24">
        <div className="mx-auto w-full max-w-3xl">
          <SectionHeading id="faq-heading">Common questions</SectionHeading>
          <PublicFAQ items={HOW_FAQS} />
        </div>
      </section>

      <div className="site-night">
        <ClosingCta
          title="Ready to run your first game?"
          body="Set up a room in under a minute. Your friends just need their phones."
          cta={{ href: "/signup", label: "Host a free game" }}
          link={{ href: "/games", label: "Browse games" }}
        />
      </div>
    </div>
  );
}
