// Voice audit and selective regeneration for BOTH ElevenLabs caches.
// Dry run by default: reads the database, storage and public/tutorials, prints
// what exists, what changed and what a regeneration would cost. It never calls
// ElevenLabs and never writes anything unless --apply AND a matching
// --confirm=<characters> are given.
//
//   node --env-file=.env.local scripts/voice-audit.ts                 # full dry-run report
//   node --env-file=.env.local scripts/voice-audit.ts --tutorials --game=ttal --only=missing,changed
//   node --env-file=.env.local scripts/voice-audit.ts --tutorials --game=hol --only=missing --apply --confirm=1234 --max-chars=1500
//   node --env-file=.env.local scripts/voice-audit.ts --rollback=<runId>
//   node --env-file=.env.local scripts/voice-audit.ts --audition --voices=<idA>,<idB> [--apply --confirm=N]
//   add --json=<file> to save the report (counts only, no player text)
//
// Live game speech is never regenerated in bulk: its keys are versioned
// (src/lib/ai/voice.ts), so a new voice/model/settings simply misses the cache
// and new clips are made lazily as lines are spoken. This script reports it.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync as readdir, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { TUTORIALS, tutorialClipUrl, type TutorialHostMode } from "../src/lib/tutorials.ts";

const args = new Map(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, "").split("=");
  return [k, v.length ? v.join("=") : "true"] as const;
}));
const flag = (k: string) => args.has(k);
const MANIFEST = "src/lib/tutorialManifest.json";
const STAGING = ".voice-staging";
const BACKUP = ".voice-backup";
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

// ElevenLabs bills characters of the text sent (audio tags included). Credits
// per character depend on the plan and model, so we report characters and
// leave the price to the owner's plan: verify before approving a spend.
type TtsConfig = { voiceId: string; modelId: string; stability: number; similarity: number; format: string; revision: string };
const n = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);
function tutorialConfig(): TtsConfig {
  const e = process.env;
  return {
    voiceId: e.TUTORIAL_VOICE_ID || e.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb",
    // v3 performs the [audio tags] in the lines; older models read them aloud
    modelId: e.TUTORIAL_MODEL_ID || "eleven_v3",
    stability: n(e.TUTORIAL_STABILITY, 0.5),
    similarity: n(e.TUTORIAL_SIMILARITY, 0.75),
    format: e.TUTORIAL_OUTPUT_FORMAT || "mp3_44100_128",
    revision: e.TUTORIAL_VOICE_REVISION || "",
  };
}
const configHash = (c: TtsConfig) => sha(JSON.stringify([c.voiceId, c.modelId, c.stability, c.similarity, c.format, c.revision])).slice(0, 16);
const mask = (id: string) => (id.length > 8 ? `${id.slice(0, 4)}…${id.slice(-2)}` : id);

type ManifestEntry = { textHash: string; chars: number; configHash: string; voiceId: string; modelId: string; revision: string; sha256: string; bytes: number; generatedAt: string; runId: string };
type Manifest = { version: 1; clips: Record<string, ManifestEntry> };
const readManifest = (): Manifest => (existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : { version: 1, clips: {} });

type Clip = { key: string; game: string; mode: TutorialHostMode; id: string; line: string; path: string; status: "missing" | "changed" | "matching" | "unknown"; why?: string };

function tutorialInventory(cfg: TtsConfig): Clip[] {
  const manifest = readManifest();
  const clips: Clip[] = [];
  for (const [game, modes] of Object.entries(TUTORIALS)) {
    for (const [mode, steps] of Object.entries(modes) as [TutorialHostMode, typeof modes.virtual][]) {
      for (const step of steps) {
        const key = `${game}/${mode}/${step.id}`;
        const path = join("public", tutorialClipUrl(game, mode, step.id));
        const entry = manifest.clips[key];
        let status: Clip["status"];
        let why: string | undefined;
        if (!existsSync(path)) status = "missing";
        else if (!entry) status = "unknown"; // no provenance: which voice/script made it is not known
        else if (sha(readFileSync(path)) !== entry.sha256) [status, why] = ["changed", "file replaced outside this tool"];
        else if (entry.textHash !== sha(step.line)) [status, why] = ["changed", "script line edited"];
        else if (entry.configHash !== configHash(cfg)) [status, why] = ["changed", "voice/model/settings changed"];
        else status = "matching";
        clips.push({ key, game, mode, id: step.id, line: step.line, path, status, why });
      }
    }
  }
  return clips;
}

function select(clips: Clip[]): Clip[] {
  const only = (args.get("only") ?? "missing").split(",");
  return clips.filter(
    (c) =>
      (!args.has("game") || c.game === args.get("game")) &&
      (!args.has("mode") || c.mode === args.get("mode")) &&
      (!args.has("step") || c.id === args.get("step")) &&
      (only.includes("all") || only.includes(c.status))
  );
}

function tutorialReport(cfg: TtsConfig) {
  const clips = tutorialInventory(cfg);
  const byGame: Record<string, Record<string, number>> = {};
  for (const c of clips) {
    const g = (byGame[`${c.game}/${c.mode}`] ??= { expected: 0, missing: 0, changed: 0, matching: 0, unknown: 0, chars: 0, missingChars: 0 });
    g.expected++;
    g[c.status]++;
    g.chars += c.line.length;
    if (c.status === "missing") g.missingChars += c.line.length;
  }
  const chosen = select(clips);
  const unique = new Map(chosen.map((c) => [c.line, c]));
  const planned = [...unique.keys()].reduce((s, l) => s + l.length, 0);
  const distinct = new Set(clips.map((c) => c.line)).size;
  console.log(`\n== Tutorial clips (public/tutorials) ==`);
  console.log(`config: voice ${mask(cfg.voiceId)} · model ${cfg.modelId} · stability ${cfg.stability} · similarity ${cfg.similarity} · ${cfg.format}${cfg.revision ? ` · revision ${cfg.revision}` : ""}`);
  console.table(byGame);
  const totals = clips.reduce((t, c) => ({ ...t, [c.status]: (t[c.status] ?? 0) + 1 }), {} as Record<string, number>);
  console.log(`total ${clips.length} expected paths:`, totals, `· ${distinct} distinct lines · ${clips.reduce((s, c) => s + c.line.length, 0)} characters in full scripts`);
  for (const c of clips.filter((c) => c.status === "changed")) console.log(`  changed ${c.key}: ${c.why}`);
  console.log(`\nselection (--only=${args.get("only") ?? "missing"}${args.has("game") ? ` --game=${args.get("game")}` : ""}): ${chosen.length} clips, ${unique.size} unique lines`);
  console.log(`  estimated characters to send: ${planned} (identical lines are generated once and copied)`);
  for (const c of chosen) console.log(`  ${c.status.padEnd(8)} ${c.path} (${c.line.length} chars)`);
  if (chosen.length)
    console.log(`\n  to generate exactly this set, add: --apply --confirm=${planned} --max-chars=${planned}`);
  console.log(`  every apply stages into ${STAGING}/<runId>, backs up replaced files to ${BACKUP}/<runId>, and prints its rollback command.`);
  return { byGame, totals, distinct, selection: chosen.map((c) => ({ path: c.path, status: c.status, chars: c.line.length })), plannedChars: planned, chosen, unique };
}

async function tts(cfg: TtsConfig, text: string): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY missing (pass --env-file=.env.local)");
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${cfg.voiceId}?output_format=${cfg.format}`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: cfg.modelId, voice_settings: { stability: cfg.stability, similarity_boost: cfg.similarity } }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const detail = await res.json().then((j) => j?.detail?.status ?? j?.detail?.code ?? "", () => "");
    throw new Error(`ElevenLabs ${res.status} ${detail}`.trim());
  }
  const audio = Buffer.from(await res.arrayBuffer());
  // a real MP3: an ID3 tag or an MPEG frame sync, and more than a blip
  const isMp3 = audio.subarray(0, 3).toString() === "ID3" || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0);
  if (!isMp3 || audio.length < 2048) throw new Error(`not playable audio (${audio.length} bytes)`);
  return audio;
}

function guardSpend(planned: number) {
  const confirm = Number(args.get("confirm"));
  const max = Number(args.get("max-chars") ?? args.get("confirm"));
  if (!flag("apply")) return false;
  if (!planned) {
    console.log("\nnothing selected, nothing to generate");
    return false;
  }
  if (confirm !== planned) throw new Error(`--confirm=${args.get("confirm") ?? "?"} does not match the planned ${planned} characters. Re-read the dry run.`);
  if (planned > max) throw new Error(`planned ${planned} characters exceeds --max-chars=${max}`);
  return true;
}

async function applyTutorials(cfg: TtsConfig, chosen: Clip[], unique: Map<string, Clip>, planned: number) {
  if (!guardSpend(planned)) return;
  const runId = new Date().toISOString().replace(/[:.]/g, "-");
  const stage = join(STAGING, runId);
  mkdirSync(stage, { recursive: true });
  console.log(`\napplying run ${runId}: ${unique.size} requests, ${planned} characters`);
  // 1. stage: generate each unique line once, validate it
  const audioByLine = new Map<string, Buffer>();
  for (const line of unique.keys()) {
    try {
      const audio = await tts(cfg, line);
      audioByLine.set(line, audio);
      writeFileSync(join(stage, `${sha(line).slice(0, 16)}.mp3`), audio);
      console.log(`  staged ${unique.get(line)!.key} (${audio.length} bytes)`);
    } catch (e) {
      // stop at the first failure (quota, auth, network) but keep what was already paid for
      console.log(`  stopped at ${unique.get(line)!.key}: ${(e as Error).message}`);
      break;
    }
  }
  const skipped = chosen.filter((c) => !audioByLine.has(c.line));
  chosen = chosen.filter((c) => audioByLine.has(c.line));
  if (skipped.length) console.log(`  ${skipped.length} clips not generated; re-run the dry run to pick them up`);
  if (!chosen.length) return;
  // 2. back up what will be replaced (and remember what is new), then swap
  const backup = join(BACKUP, runId);
  mkdirSync(backup, { recursive: true });
  if (existsSync(MANIFEST)) copyFileSync(MANIFEST, join(backup, "manifest.json"));
  const created: string[] = [];
  const manifest = readManifest();
  for (const c of chosen) {
    if (existsSync(c.path)) {
      mkdirSync(dirname(join(backup, c.path)), { recursive: true });
      copyFileSync(c.path, join(backup, c.path));
    } else created.push(c.path);
    const audio = audioByLine.get(c.line)!;
    mkdirSync(dirname(c.path), { recursive: true });
    writeFileSync(c.path, audio);
    manifest.clips[c.key] = {
      textHash: sha(c.line), chars: c.line.length, configHash: configHash(cfg), voiceId: cfg.voiceId, modelId: cfg.modelId,
      revision: cfg.revision, sha256: sha(audio), bytes: audio.length, generatedAt: new Date().toISOString(), runId,
    };
  }
  writeFileSync(join(backup, "created.json"), JSON.stringify(created, null, 2));
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  rmSync(stage, { recursive: true, force: true });
  console.log(`\ndone: ${chosen.length} clips written, manifest updated (players get new ?v= URLs, no stale cache).`);
  console.log(`rollback: node scripts/voice-audit.ts --rollback=${runId}`);
}

function rollback(runId: string) {
  const backup = join(BACKUP, runId);
  if (!existsSync(backup)) throw new Error(`no backup at ${backup}`);
  const created: string[] = JSON.parse(readFileSync(join(backup, "created.json"), "utf8"));
  for (const p of created) rmSync(p, { force: true });
  const restore = (dir: string) => {
    const walk = (rel: string) => {
      for (const name of readdir(join(backup, rel))) {
        const r = join(rel, name);
        if (isDir(join(backup, r))) walk(r);
        else if (r.endsWith(".mp3")) {
          mkdirSync(dirname(r), { recursive: true });
          copyFileSync(join(backup, r), r);
        }
      }
    };
    walk(dir);
  };
  if (existsSync(join(backup, "public"))) restore("public");
  if (existsSync(join(backup, "manifest.json"))) copyFileSync(join(backup, "manifest.json"), MANIFEST);
  else writeFileSync(MANIFEST, JSON.stringify({ version: 1, clips: {} }, null, 2) + "\n");
  console.log(`rolled back ${runId}: restored replaced clips and manifest, removed ${created.length} new clips`);
}
const isDir = (p: string) => statSync(p).isDirectory();

async function liveReport() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.log("\n== Live cache: skipped (no Supabase env) ==");
    return null;
  }
  const admin = createClient(url, key);
  const { data: clips, error } = await admin
    .from("voice_clips")
    .select("cache_key, key_version, scope, bucket, storage_path, voice_id, model_id, settings_hash, voice_revision, characters, text, session_id, expires_at");
  if (error) throw new Error(error.message);
  const objects = new Map<string, Set<string>>();
  for (const bucket of ["voice", "voice-private"]) {
    const names = new Set<string>();
    const walk = async (prefix: string) => {
      for (let offset = 0; ; offset += 1000) {
        const { data } = await admin.storage.from(bucket).list(prefix, { limit: 1000, offset });
        if (!data?.length) break;
        for (const o of data) {
          const path = prefix ? `${prefix}/${o.name}` : o.name;
          if (o.id) names.add(path);
          else await walk(path);
        }
        if (data.length < 1000) break;
      }
    };
    await walk("");
    objects.set(bucket, names);
  }
  // names that ever played: used to flag legacy public clips that may say a name
  const { data: players } = await admin.from("room_players").select("username");
  const names = [...new Set((players ?? []).map((p) => p.username.toLowerCase()))].filter((n) => n.length > 2);
  const mentions = (text: string) => {
    const t = ` ${text.toLowerCase()} `;
    return names.some((nm) => new RegExp(`[^\\p{L}]${nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^\\p{L}]`, "u").test(t));
  };

  const groups: Record<string, { rows: number; chars: number; missingObject: number; possiblyPersonal: number }> = {};
  for (const c of clips ?? []) {
    const g = (groups[`v${c.key_version} ${c.scope} voice ${mask(c.voice_id ?? "?")} ${c.model_id ?? "(legacy turbo)"}${c.voice_revision ? ` rev ${c.voice_revision}` : ""}`] ??= { rows: 0, chars: 0, missingObject: 0, possiblyPersonal: 0 });
    g.rows++;
    g.chars += c.characters ?? c.text.length;
    if (!objects.get(c.bucket)?.has(c.storage_path ?? "")) g.missingObject++;
    if (c.scope === "legacy_public" && (mentions(c.text) || c.text.includes('"'))) g.possiblyPersonal++;
  }
  const rowPaths = new Map<string, Set<string>>();
  for (const c of clips ?? []) (rowPaths.get(c.bucket) ?? rowPaths.set(c.bucket, new Set()).get(c.bucket)!).add(c.storage_path ?? "");
  const orphans = Object.fromEntries([...objects].map(([b, s]) => [b, [...s].filter((p) => !rowPaths.get(b)?.has(p)).length]));
  const expired = (clips ?? []).filter((c) => c.expires_at && Date.parse(c.expires_at) < Date.now()).length;
  const { count: unredacted } = await admin.from("ai_events").select("id", { count: "exact", head: true }).is("redacted_at", null);
  const { count: legacyPayload } = await admin.from("ai_events").select("id", { count: "exact", head: true }).is("redacted_at", null).is("request_key", null).not("input_payload", "is", null);

  const e = process.env;
  const live = { voiceId: mask(e.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb"), modelId: e.ELEVENLABS_MODEL_ID || "eleven_turbo_v2_5", stability: n(e.ELEVENLABS_STABILITY, 0.7), similarity: n(e.ELEVENLABS_SIMILARITY, 0.75), format: e.ELEVENLABS_OUTPUT_FORMAT || "mp3_44100_128", revision: e.ELEVENLABS_VOICE_REVISION || "", speed: e.ELEVENLABS_SPEED || "default" };
  const legacyReuse = live.modelId === "eleven_turbo_v2_5" && live.stability === 0.7 && live.similarity === 0.75 && live.format === "mp3_44100_128" && !live.revision && !e.ELEVENLABS_SPEED;
  console.log(`\n== Live game speech (voice_clips + storage) ==`);
  console.log(`current live config:`, live, legacyReuse ? "· generic legacy clips of this voice are still reused" : "· legacy clips are NOT reused (different model/settings/revision)");
  console.table(groups);
  console.log(`storage objects: voice ${objects.get("voice")?.size ?? 0}, voice-private ${objects.get("voice-private")?.size ?? 0} · objects with no row:`, orphans, `· expired personal clips awaiting cleanup: ${expired}`);
  console.log(`ai_events not yet redacted: ${unredacted ?? 0} (legacy rows with raw context: ${legacyPayload ?? 0}); room creation runs the retention cleanup.`);
  console.log(`legacy public clips that may contain a player name or quoted text are counted above ("possiblyPersonal").`);
  console.log(`  They stay public until an approved cleanup: review counts, then remove their objects and rows together.`);
  console.log(`regeneration: none needed. Versioned keys make the next spoken line under a new config a cache miss;`);
  console.log(`  switching ELEVENLABS_VOICE_ID back reuses that voice's existing v2 clips. Never prewarm personal content.`);
  return { live, legacyReuse, groups, orphans, expired, unredacted, legacyPayload };
}

// A small approved audition: synthetic names, numbers, a clue, a joke and a
// tagged tutorial line, per candidate voice, written to .voice-audition/.
const AUDITION = [
  { id: "names", text: "Priya buzzes first! Jules, Bea and Mateo, you're next in line." },
  { id: "numbers", text: "That's 75 points, and the population is 8.3 million. Question 12 of 25!" },
  { id: "clue", text: "Which planet has a day longer than its year?" },
  { id: "joke", text: "Cam chose the jet and still knew you'd all take the island." },
  { id: "tagged", text: "[excited] Welcome to Fact Frenzy! [chuckles] Warm up those thumbs." },
];
async function audition() {
  const voices = (args.get("voices") ?? "").split(",").filter(Boolean);
  const live = { modelId: process.env.ELEVENLABS_MODEL_ID || "eleven_turbo_v2_5", stability: n(process.env.ELEVENLABS_STABILITY, 0.7) };
  const tut = tutorialConfig();
  const plan = voices.flatMap((v) => AUDITION.map((l) => ({ voice: v, ...l, model: l.id === "tagged" ? tut.modelId : live.modelId, stability: l.id === "tagged" ? tut.stability : live.stability })));
  const planned = plan.reduce((s, p) => s + p.text.length, 0);
  console.log(`\n== Audition: ${voices.length} voices × ${AUDITION.length} lines = ${planned} characters ==`);
  for (const p of plan) console.log(`  ${mask(p.voice)} ${p.id.padEnd(8)} ${p.model} (${p.text.length} chars)`);
  if (!voices.length) console.log("  pass --voices=<idA>,<idB>");
  else console.log(`  to record: add --apply --confirm=${planned}`);
  if (!guardSpend(planned)) return;
  for (const p of plan) {
    const audio = await tts({ ...tut, voiceId: p.voice, modelId: p.model, stability: p.stability }, p.text);
    const out = join(".voice-audition", p.voice, `${p.id}.mp3`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, audio);
    console.log(`  ✓ ${out}`);
  }
}

try {
  if (args.has("rollback")) rollback(args.get("rollback")!);
  else if (flag("audition")) await audition();
  else {
    const both = !flag("tutorials") && !flag("live");
    const cfg = tutorialConfig();
    const report: Record<string, unknown> = { at: new Date().toISOString() };
    if (both || flag("live")) report.live = await liveReport();
    if (both || flag("tutorials")) {
      const t = tutorialReport(cfg);
      report.tutorials = { byGame: t.byGame, totals: t.totals, distinct: t.distinct, selection: t.selection, plannedChars: t.plannedChars };
      if (flag("apply")) {
        if (flag("live") || both && !flag("tutorials")) throw new Error("--apply needs --tutorials (live speech is never bulk-regenerated)");
        await applyTutorials(cfg, t.chosen, t.unique, t.plannedChars);
      }
    }
    if (args.has("json")) writeFileSync(args.get("json")!, JSON.stringify(report, null, 2));
  }
} catch (err) {
  console.error(`✗ ${(err as Error).message}`);
  process.exit(1);
}
