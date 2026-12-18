// Generates every sound effect and music loop in public/audio from scratch:
// a tiny additive/chiptune synth, no samples, no downloaded audio. Everything
// it writes is original to this project. Re-run after editing:
//   node scripts/audio/gen-sounds.mjs
import { writeFileSync, mkdirSync } from "node:fs";

const OUT = new URL("../../public/audio/", import.meta.url);
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- synth core

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// "C5", "Bb4", "F#3" -> Hz
function hz(name) {
  const m = /^([A-G])([b#]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const semi = NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  const midi = (Number(m[3]) + 1) * 12 + semi;
  return 440 * 2 ** ((midi - 69) / 12);
}

function polyblep(t, dt) {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

// deterministic noise so re-runs produce identical files
let seed = 12345;
const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;

function makeBuf(sr, seconds, loop = false) {
  return { sr, data: new Float32Array(Math.ceil(sr * seconds)), loop };
}

/**
 * Add one note. wave: sine | triangle | square | saw | noise.
 * Envelope: attack a, decay d to sustain s, held to dur, release r.
 */
function note(buf, o) {
  const { sr, data, loop } = buf;
  const {
    t = 0, dur, freq = 440, freqEnd, wave = "square", vol = 0.3,
    a = 0.005, d = 0.08, s = 0.6, r = 0.08,
    duty = 0.5, vib = 0, vibRate = 5.5, vibDelay = 0.1, lp, noiseHold = 1,
  } = o;
  const start = Math.round(t * sr);
  const total = Math.round((dur + r) * sr);
  const kLp = lp ? 1 - Math.exp((-2 * Math.PI * lp) / sr) : 1;
  let ph = 0, y = 0, held = 0;
  for (let i = 0; i < total; i++) {
    const time = i / sr;
    const p = Math.min(time / dur, 1);
    let f = freqEnd ? freq * (freqEnd / freq) ** p : freq;
    if (vib && time > vibDelay) f *= 1 + vib * Math.sin(2 * Math.PI * vibRate * (time - vibDelay));
    const dt = f / sr;
    let v;
    switch (wave) {
      case "sine": v = Math.sin(2 * Math.PI * ph); break;
      case "triangle": v = 4 * Math.abs(ph - 0.5) - 1; break;
      case "saw": v = 2 * ph - 1 - polyblep(ph, dt); break;
      case "noise":
        if (i % noiseHold === 0) held = rand();
        v = held;
        break;
      default:
        v = (ph < duty ? 1 : -1) + polyblep(ph, dt) - polyblep((ph + 1 - duty) % 1, dt);
    }
    ph = (ph + dt) % 1;
    let env;
    if (time < a) env = time / a;
    else if (time < a + d) env = 1 - (1 - s) * ((time - a) / d);
    else env = s;
    if (time > dur) env *= Math.exp((-5 * (time - dur)) / r);
    y += kLp * (v - y);
    let idx = start + i;
    if (idx >= data.length) {
      if (!loop) break;
      idx %= data.length; // tails wrap so loops are seamless
    }
    data[idx] += y * env * vol;
  }
}

// feedback echo; circular for loops
function echo(buf, time, fb, mix) {
  const { data, sr, loop } = buf;
  const lag = Math.round(time * sr);
  const wet = new Float32Array(data.length);
  const passes = loop ? 2 : 1;
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < data.length; i++) {
      const j = i - lag;
      const prev = j >= 0 ? wet[j] : loop ? wet[j + data.length] : 0;
      const src = j >= 0 ? data[j] : loop ? data[j + data.length] : 0;
      wet[i] = (src + prev) * fb;
    }
  }
  for (let i = 0; i < data.length; i++) data[i] += wet[i] * mix;
}

function writeWav(buf, file, peak = 0.85) {
  const { data, sr } = buf;
  let max = 0;
  for (const v of data) max = Math.max(max, Math.abs(Math.tanh(v)));
  const gain = max ? peak / max : 1;
  const pcm = Buffer.alloc(44 + data.length * 2);
  pcm.write("RIFF", 0);
  pcm.writeUInt32LE(36 + data.length * 2, 4);
  pcm.write("WAVEfmt ", 8);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20); // PCM
  pcm.writeUInt16LE(1, 22); // mono
  pcm.writeUInt32LE(sr, 24);
  pcm.writeUInt32LE(sr * 2, 28);
  pcm.writeUInt16LE(2, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write("data", 36);
  pcm.writeUInt32LE(data.length * 2, 40);
  data.forEach((v, i) => {
    const s = Math.max(-1, Math.min(1, Math.tanh(v) * gain));
    pcm.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  });
  writeFileSync(new URL(file, OUT), pcm);
  console.log(`${file}  ${(data.length / sr).toFixed(2)}s  ${(pcm.length / 1024).toFixed(0)}K`);
}

// bell: sine plus inharmonic partials
function bell(buf, t, freq, vol = 0.3, dur = 0.5) {
  note(buf, { t, dur: 0.01, r: dur, freq, wave: "sine", vol, a: 0.002, d: 0.01, s: 1 });
  note(buf, { t, dur: 0.01, r: dur * 0.6, freq: freq * 2.76, wave: "sine", vol: vol * 0.35, a: 0.002, d: 0.01, s: 1 });
  note(buf, { t, dur: 0.01, r: dur * 0.3, freq: freq * 5.4, wave: "sine", vol: vol * 0.15, a: 0.001, d: 0.01, s: 1 });
}

// ------------------------------------------------------------- sound effects

const SR = 44100;

// a player buzzes in: short electric buzz, then a bright "you're up" ding
{
  const b = makeBuf(SR, 0.8);
  note(b, { dur: 0.16, r: 0.04, freq: 155, wave: "saw", vol: 0.35, lp: 2600, s: 1 });
  note(b, { dur: 0.16, r: 0.04, freq: 233, wave: "square", duty: 0.3, vol: 0.2, lp: 2600, s: 1 });
  bell(b, 0.15, hz("A6"), 0.4, 0.55);
  bell(b, 0.15, hz("E6"), 0.2, 0.45);
  writeWav(b, "buzz.wav");
}

// right answer: quick rising arpeggio landing on a held, sparkling top note
{
  const b = makeBuf(SR, 1.2);
  ["C6", "E6", "G6"].forEach((n, i) =>
    note(b, { t: i * 0.07, dur: 0.07, r: 0.05, freq: hz(n), duty: 0.25, vol: 0.22, s: 0.8 })
  );
  note(b, { t: 0.21, dur: 0.35, r: 0.3, freq: hz("C7"), duty: 0.25, vol: 0.22, vib: 0.008, vibDelay: 0.08, s: 0.7 });
  note(b, { t: 0.21, dur: 0.35, r: 0.3, freq: hz("C4"), wave: "triangle", vol: 0.35, s: 0.8 });
  bell(b, 0.21, hz("G7"), 0.08, 0.5);
  echo(b, 0.11, 0.35, 0.5);
  writeWav(b, "correct.wav");
}

// wrong answer: two sagging "wah-wahh" tones
{
  const b = makeBuf(SR, 1.1);
  for (const [w, det, vol] of [["saw", 1, 0.3], ["square", 1.006, 0.15]]) {
    note(b, { dur: 0.24, r: 0.05, freq: 247 * det, wave: w, vol, lp: 1300, s: 0.9 });
    note(b, { t: 0.3, dur: 0.6, r: 0.15, freq: 233 * det, freqEnd: 175 * det, wave: w, vol, lp: 1300, s: 0.9, vib: 0.025, vibRate: 7, vibDelay: 0.15 });
  }
  writeWav(b, "incorrect.wav", 0.5);
}

// countdown: one woodblock tick (the game replays it on its own clock)
{
  const b = makeBuf(SR, 0.12);
  note(b, { dur: 0.004, r: 0.035, freq: 1750, wave: "sine", vol: 0.5, a: 0.0005, d: 0.004, s: 1 });
  note(b, { dur: 0.004, r: 0.02, freq: 3400, wave: "sine", vol: 0.15, a: 0.0005, d: 0.004, s: 1 });
  note(b, { dur: 0.002, r: 0.006, wave: "noise", vol: 0.2, a: 0.0005, d: 0.002, s: 1 });
  writeWav(b, "timer-tick.wav", 0.7);
}

// new question: rising whoosh into a two-note chime
{
  const b = makeBuf(SR, 1.0);
  note(b, { dur: 0.3, r: 0.05, wave: "noise", vol: 0.25, a: 0.25, d: 0.01, s: 1, lp: 1800, noiseHold: 2 });
  note(b, { dur: 0.28, r: 0.04, freq: 300, freqEnd: 1200, wave: "sine", vol: 0.12, a: 0.2, s: 1 });
  bell(b, 0.28, hz("G5"), 0.32, 0.4);
  bell(b, 0.4, hz("D6"), 0.32, 0.55);
  note(b, { t: 0.4, dur: 0.15, r: 0.25, freq: hz("D5"), wave: "triangle", vol: 0.2, s: 0.7 });
  echo(b, 0.09, 0.3, 0.4);
  writeWav(b, "question-revealed.wav");
}

// UI hover: tiny soft blip
{
  const b = makeBuf(SR, 0.06);
  note(b, { dur: 0.025, r: 0.02, freq: 1480, wave: "triangle", vol: 0.3, a: 0.002, d: 0.02, s: 0.6 });
  writeWav(b, "hover.wav", 0.45);
}

// UI click: round pop
{
  const b = makeBuf(SR, 0.09);
  note(b, { dur: 0.04, r: 0.03, freq: 950, freqEnd: 320, wave: "sine", vol: 0.5, a: 0.001, d: 0.03, s: 0.7 });
  note(b, { dur: 0.003, r: 0.004, wave: "noise", vol: 0.15, a: 0.0005, d: 0.002, s: 1 });
  writeWav(b, "click.wav", 0.6);
}

// a guesser cashes in: two-note coin ping
{
  const b = makeBuf(SR, 0.45);
  note(b, { dur: 0.06, r: 0.01, freq: hz("C7"), duty: 0.5, vol: 0.2, s: 1 });
  note(b, { t: 0.06, dur: 0.05, r: 0.28, freq: hz("G7"), duty: 0.5, vol: 0.2, s: 1, lp: 7000 });
  writeWav(b, "coin.wav", 0.6);
}

// the subject rakes in fooling points: cascade of coins
{
  const b = makeBuf(SR, 0.85);
  ["C6", "E6", "G6", "C7", "E7", "G7"].forEach((n, i) =>
    note(b, { t: i * 0.06, dur: 0.04, r: 0.18, freq: hz(n), duty: 0.5, vol: 0.16, s: 1, lp: 7000 })
  );
  bell(b, 0.36, hz("C8"), 0.1, 0.4);
  echo(b, 0.07, 0.3, 0.4);
  writeWav(b, "coin-collect.wav", 0.75);
}

// a statement is unveiled as false: low "eh-eh" double buzz
{
  const b = makeBuf(SR, 0.5);
  for (const t of [0, 0.17]) {
    note(b, { t, dur: 0.11, r: 0.03, freq: 140, wave: "square", duty: 0.3, vol: 0.3, lp: 1500, s: 1 });
    note(b, { t, dur: 0.11, r: 0.03, freq: 147, wave: "saw", vol: 0.2, lp: 1500, s: 1 });
  }
  writeWav(b, "error.wav", 0.6);
}

// --------------------------------------------------------------------- music

const MSR = 32000;

// melody bars: 8 eighth-notes each, "-" holds the previous note, "." rests
function melody(buf, bars, beatSec, opts) {
  const eighth = beatSec / 2;
  bars.forEach((bar, bi) => {
    const steps = bar.trim().split(/\s+/);
    steps.forEach((tok, si) => {
      if (tok === "-" || tok === ".") return;
      let len = 1;
      while (steps[si + len] === "-") len++;
      note(buf, { ...opts, t: (bi * 8 + si) * eighth, dur: len * eighth * 0.92, freq: hz(tok) });
    });
  });
}

function drums(buf, bars, beatSec, { kick = [0, 2], snare = [1, 3], hatVol = 0.06, kickVol = 0.5, snareVol = 0.18 }) {
  for (let bar = 0; bar < bars; bar++) {
    for (let beat = 0; beat < 4; beat++) {
      const t = (bar * 4 + beat) * beatSec;
      if (kick.includes(beat))
        note(buf, { t, dur: 0.05, r: 0.08, freq: 150, freqEnd: 45, wave: "sine", vol: kickVol, a: 0.001, d: 0.05, s: 0.8 });
      if (snare.includes(beat))
        note(buf, { t, dur: 0.04, r: 0.08, wave: "noise", vol: snareVol, a: 0.001, d: 0.04, s: 0.6, lp: 5000, noiseHold: 2 });
      note(buf, { t: t + beatSec / 2, dur: 0.01, r: 0.02, wave: "noise", vol: hatVol, a: 0.001, d: 0.01, s: 1 });
    }
  }
}

// bass: root on the beat, octave up on the off-beat
function bass(buf, roots, beatSec, vol) {
  roots.forEach((root, bar) => {
    for (let e = 0; e < 8; e++) {
      const t = (bar * 8 + e) * (beatSec / 2);
      note(buf, { t, dur: beatSec / 2 * 0.7, r: 0.04, freq: hz(root) * (e % 2 ? 2 : 1), wave: "triangle", vol, s: 0.8 });
    }
  });
}

// arpeggio: chord tones in 16ths, soft
function arp(buf, chords, beatSec, vol, duty = 0.25) {
  chords.forEach((tones, bar) => {
    const pattern = [0, 1, 2, 1];
    for (let x = 0; x < 16; x++) {
      const t = (bar * 16 + x) * (beatSec / 4);
      note(buf, { t, dur: beatSec / 4 * 0.6, r: 0.03, freq: hz(tones[pattern[x % 4]]), duty, vol, s: 0.5, lp: 3200 });
    }
  });
}

// lobby: easy-going bounce in F major, 100bpm, 16 bars, loops seamlessly
{
  const beat = 60 / 100;
  const b = makeBuf(MSR, 16 * 4 * beat, true);
  const ch = {
    F: ["F4", "A4", "C5"], Dm: ["D4", "F4", "A4"], Bb: ["Bb3", "D4", "F4"],
    C: ["C4", "E4", "G4"], Gm: ["G3", "Bb3", "D4"], Am: ["A3", "C4", "E4"],
  };
  const prog = ["F", "Dm", "Bb", "C", "F", "Dm", "Bb", "C", "Gm", "Am", "Bb", "F", "Gm", "Am", "Bb", "C"];
  const roots = { F: "F2", Dm: "D2", Bb: "Bb1", C: "C2", Gm: "G1", Am: "A1" };
  bass(b, prog.map((c) => roots[c]), beat, 0.3);
  arp(b, prog.map((c) => ch[c]), beat, 0.045);
  melody(b, [
    "C5 - A4 C5 F5 - E5 C5", "D5 - - A4 D5 F5 E5 D5", "D5 - Bb4 D5 F5 - G5 F5", "E5 - D5 C5 G4 - . .",
    "C5 - A4 C5 F5 - A5 G5", "F5 - - D5 A4 - D5 E5", "F5 - D5 F5 Bb5 - A5 G5", "G5 - - - E5 - . .",
    "D5 - Bb4 D5 G5 - F5 D5", "E5 - C5 E5 A5 - G5 E5", "F5 - D5 F5 Bb5 - A5 F5", "A5 - - G5 F5 - C5 .",
    "Bb4 - D5 G5 F5 - D5 Bb4", "C5 - E5 A5 G5 - E5 C5", "D5 - F5 Bb5 A5 - F5 D5", "E5 - - - G5 - - .",
  ], beat, { duty: 0.25, vol: 0.13, lp: 3000, vib: 0.006, vibDelay: 0.15, s: 0.6, r: 0.1 });
  drums(b, 16, beat, { kickVol: 0.4, snareVol: 0.12, hatVol: 0.035 });
  echo(b, beat * 0.75, 0.25, 0.3);
  writeWav(b, "lobby.wav", 0.8);
}

// end screen: bright victory lap in C major, 132bpm, 8 bars, loops seamlessly
{
  const beat = 60 / 132;
  const b = makeBuf(MSR, 8 * 4 * beat, true);
  const prog = [
    ["C4", "E4", "G4"], ["F4", "A4", "C5"], ["G4", "B4", "D5"], ["C4", "E4", "G4"],
    ["A3", "C4", "E4"], ["F4", "A4", "C5"], ["G4", "B4", "F5"], ["C4", "E4", "G4"],
  ];
  bass(b, ["C2", "F2", "G2", "C2", "A1", "F2", "G2", "C2"], beat, 0.32);
  arp(b, prog, beat, 0.05, 0.125);
  const lead = [
    "G5 - E5 G5 C6 - - G5", "A5 - F5 A5 C6 - A5 F5", "D6 - B5 G5 D6 - B5 G5", "C6 - - - E6 - - .",
    "E6 - C6 A5 E6 - C6 A5", "F6 - C6 A5 F6 - E6 D6", "D6 - B5 G5 B5 D6 F6 E6", "C6 - - - - - . .",
  ];
  melody(b, lead, beat, { duty: 0.5, vol: 0.11, lp: 4200, vib: 0.007, vibDelay: 0.12, s: 0.7, r: 0.08 });
  // the lead doubled an octave down on triangle for body
  melody(b, lead.map((bar) => bar.replace(/([A-G]b?)(\d)/g, (_, n, o) => n + (Number(o) - 1))), beat, {
    wave: "triangle", vol: 0.12, s: 0.6, r: 0.08,
  });
  drums(b, 8, beat, { kick: [0, 1, 2, 3], kickVol: 0.45, snareVol: 0.18, hatVol: 0.05 });
  echo(b, beat * 0.5, 0.2, 0.25);
  writeWav(b, "end-screen.wav", 0.8);
}

// ---------------------------------------------- start-game boot (after the music so its noise seed stays put)

// "Start game": the cartridge scrapes down into the slot and seats with a chunky plastic clack
{
  const b = makeBuf(SR, 0.75);
  note(b, { dur: 0.4, r: 0.03, wave: "noise", vol: 0.12, a: 0.05, s: 1, lp: 900, noiseHold: 3 });
  note(b, { dur: 0.4, r: 0.03, freq: 90, freqEnd: 70, wave: "saw", vol: 0.06, lp: 500, a: 0.05, s: 1 });
  note(b, { t: 0.45, dur: 0.012, r: 0.05, wave: "noise", vol: 0.5, a: 0.0005, d: 0.01, s: 1, lp: 3500 });
  note(b, { t: 0.45, dur: 0.02, r: 0.12, freq: 160, freqEnd: 60, wave: "sine", vol: 0.7, a: 0.001, s: 1 });
  note(b, { t: 0.5, dur: 0.008, r: 0.03, wave: "noise", vol: 0.25, a: 0.0005, d: 0.006, s: 1, lp: 2500 });
  writeWav(b, "cart-insert.wav", 0.8);
}

// the CRT powers on: a thump, then the flyback whine rising into a hum
{
  const b = makeBuf(SR, 0.9);
  note(b, { dur: 0.03, r: 0.15, freq: 70, freqEnd: 40, wave: "sine", vol: 0.6, a: 0.002, s: 1 });
  note(b, { dur: 0.01, r: 0.04, wave: "noise", vol: 0.3, a: 0.001, d: 0.008, s: 1, lp: 2000 });
  note(b, { t: 0.05, dur: 0.6, r: 0.2, freq: 4000, freqEnd: 9000, wave: "sine", vol: 0.05, a: 0.2, s: 1 });
  note(b, { t: 0.05, dur: 0.6, r: 0.2, freq: 60, wave: "triangle", vol: 0.15, a: 0.15, s: 1 });
  writeWav(b, "power-on.wav", 0.6);
}

// zoomed into the set: a burst of TV static that cuts out
{
  const b = makeBuf(SR, 0.7);
  note(b, { dur: 0.55, r: 0.05, wave: "noise", vol: 0.35, a: 0.01, s: 1, lp: 6000 });
  note(b, { dur: 0.55, r: 0.05, freq: 59.94, wave: "square", duty: 0.1, vol: 0.05, lp: 800, a: 0.01, s: 1 });
  writeWav(b, "static.wav", 0.55);
}

// out of the static and into the lobby: a short console start-up jingle
{
  const b = makeBuf(SR, 1.1);
  ["G5", "C6", "E6"].forEach((n, i) => note(b, { t: i * 0.08, dur: 0.07, r: 0.04, freq: hz(n), duty: 0.25, vol: 0.2, s: 0.8 }));
  note(b, { t: 0.24, dur: 0.4, r: 0.3, freq: hz("G6"), duty: 0.5, vol: 0.18, vib: 0.006, vibDelay: 0.1, s: 0.7 });
  note(b, { t: 0.24, dur: 0.4, r: 0.3, freq: hz("C4"), wave: "triangle", vol: 0.35, s: 0.8 });
  bell(b, 0.24, hz("C7"), 0.1, 0.6);
  echo(b, 0.1, 0.3, 0.4);
  writeWav(b, "boot-chime.wav", 0.75);
}
