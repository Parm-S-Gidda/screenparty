// ElevenLabs voice for the live Virtual Host (PRD §13), with a versioned cache.
//
// The cache key covers everything that changes the audio: provider, voice,
// model, voice settings, output format, text normalization version, an
// explicit revision for edits made to a voice under the same ID, the privacy
// scope and the normalized speech. Changing any of them misses the cache
// instead of replaying stale audio.
//
// Generic lines (no player names or player text) are shared across rooms in
// the public "voice" bucket. Personal lines are stored per session in the
// private "voice-private" bucket, delivered by short-lived signed URL and
// deleted after HOST_PERSONAL_CLIP_HOURS (cleanupHostData). Rows store the
// durable object key, never an expiring URL.
//
// Tutorials are prerecorded separately (scripts/gen-tutorial-voice.ts) with
// their own model; see scripts/voice-audit.ts for both caches.

import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { providerMock } from "./openai";

const DEFAULT_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb"; // ElevenLabs premade "George"
export const PUBLIC_BUCKET = "voice";
export const PRIVATE_BUCKET = "voice-private";
const NORMALIZATION_VERSION = 2;
const SIGNED_URL_SECONDS = 600;
export const PERSONAL_CLIP_HOURS = Number(process.env.HOST_PERSONAL_CLIP_HOURS ?? 24);

// Defaults the pre-versioning cache was generated with (key_version 1).
const LEGACY = { modelId: "eleven_turbo_v2_5", stability: 0.7, similarity: 0.75, format: "mp3_44100_128" };

export type VoiceConfig = {
  provider: "elevenlabs";
  voiceId: string;
  modelId: string;
  stability: number;
  similarity: number;
  /** speaking rate, 0.7-1.2 (1 = provider default); unset sends none */
  speed?: number;
  format: string;
  revision: string;
};

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);

/** Live host voice. Each field is independently configurable. */
export function liveVoiceConfig(env: Record<string, string | undefined> = process.env): VoiceConfig {
  return {
    provider: "elevenlabs",
    voiceId: env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID,
    modelId: env.ELEVENLABS_MODEL_ID || LEGACY.modelId,
    // higher stability keeps short game-show lines from wandering into
    // hallucinated extra syllables
    stability: num(env.ELEVENLABS_STABILITY, LEGACY.stability),
    similarity: num(env.ELEVENLABS_SIMILARITY, LEGACY.similarity),
    // some voices (made for eleven_v3) read too fast on the live model
    speed: env.ELEVENLABS_SPEED ? Math.min(1.2, Math.max(0.7, num(env.ELEVENLABS_SPEED, 1))) : undefined,
    format: env.ELEVENLABS_OUTPUT_FORMAT || LEGACY.format,
    // mock audio gets its own keys (and no legacy reuse) so a test run can
    // never leave a fake clip where a real game would pick it up
    revision: [providerMock() && "mock", env.ELEVENLABS_VOICE_REVISION].filter(Boolean).join(":"),
  };
}

export function voiceDisabled(): boolean {
  return process.env.HOST_VOICE_DISABLED === "true" || (!process.env.ELEVENLABS_API_KEY && !providerMock());
}

/** @deprecated kept for callers that only need the id */
export function hostVoiceId(): string {
  return liveVoiceConfig().voiceId;
}

export function elevenLabsConfigured(): boolean {
  return Boolean(process.env.ELEVENLABS_API_KEY);
}

// Expand unit abbreviations ElevenLabs mispronounces.
function expandUnits(text: string): string {
  return text
    .replace(/\bkm\/h\b/gi, "kilometers per hour")
    .replace(/\bkm\b/g, "kilometers")
    .replace(/\bkg\b/g, "kilograms")
    .replace(/\bUSD\b/g, "dollars")
    .replace(/\bm\/s\b/gi, "meters per second");
}

// Convert comma-formatted large numbers to spoken shorthand so ElevenLabs
// doesn't read "215,000,000" as "215 thousand thousand".
function expandNumbers(text: string): string {
  return text.replace(/\b(\d{1,3}(?:,\d{3})+)\b/g, (_, s) => {
    const n = parseFloat(s.replace(/,/g, ""));
    if (n >= 1_000_000_000) {
      const v = n / 1_000_000_000;
      return `${Number.isInteger(v) ? v : v.toFixed(1)} billion`;
    }
    if (n >= 1_000_000) {
      const v = n / 1_000_000;
      return `${Number.isInteger(v) ? v : v.toFixed(1)} million`;
    }
    return s.replace(/,/g, ""); // strip commas; ElevenLabs reads 4-digit groups fine
  });
}

// The turbo TTS model trips over stagey punctuation (em dashes, ellipses,
// terse fragments) and can hallucinate extra mumbled words. Speak a smoothed
// version; the on-screen caption keeps the original styling. Bracketed audio
// tags are dropped: only the tutorial model (eleven_v3) performs them.
export function speechText(text: string): string {
  return expandUnits(expandNumbers(text))
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s*[-–—]\s*/g, ", ")
    .replace(/…/g, ", ")
    .replace(/\.{3}/g, ", ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .replace(/,([,.!?])/g, "$1")
    .replace(/^[,\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export type VoiceScope = "generic" | "personal";

// speed joins the keys only when set, so clips made before it existed still match
const speedPart = (cfg: VoiceConfig) => (cfg.speed === undefined ? [] : [cfg.speed]);

export function settingsHash(cfg: VoiceConfig): string {
  return createHash("sha256")
    .update(JSON.stringify([cfg.modelId, cfg.stability, cfg.similarity, cfg.format, ...speedPart(cfg)]))
    .digest("hex")
    .slice(0, 16);
}

export function voiceCacheKey(cfg: VoiceConfig, spoken: string, scope: VoiceScope, sessionId?: string): string {
  return createHash("sha256")
    .update(JSON.stringify([
      2, cfg.provider, cfg.voiceId, cfg.modelId, cfg.stability, cfg.similarity, cfg.format,
      NORMALIZATION_VERSION, cfg.revision, scope, scope === "personal" ? sessionId ?? "" : "", spoken,
      ...speedPart(cfg),
    ]))
    .digest("hex");
}

/**
 * The pre-versioning key, reusable only for generic lines when the current
 * configuration is exactly what produced the legacy cache. Legacy speech
 * normalization differed only in tags/em dashes, so those lines never match.
 */
export function legacyCacheKey(cfg: VoiceConfig, spoken: string, scope: VoiceScope): string | null {
  const same =
    scope === "generic" && !cfg.revision && cfg.speed === undefined && cfg.modelId === LEGACY.modelId && cfg.stability === LEGACY.stability &&
    cfg.similarity === LEGACY.similarity && cfg.format === LEGACY.format;
  return same ? createHash("sha256").update(`${cfg.voiceId}:${spoken}`).digest("hex") : null;
}

export type VoiceClip = { url: string; bucket: string; path: string; cached: boolean; characters: number; clipId?: string };

/** URL for a stored clip: public for generic, short-lived signed for personal. */
export async function clipUrl(admin: SupabaseClient, bucket: string, path: string): Promise<string | null> {
  if (bucket === PRIVATE_BUCKET) {
    const { data } = await admin.storage.from(bucket).createSignedUrl(path, SIGNED_URL_SECONDS);
    return data?.signedUrl ?? null;
  }
  return admin.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

// A tiny silent MP3 frame for AI_PROVIDER_MOCK (MPEG-1 layer III, 128 kbps).
function mockAudio(): Buffer {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x64]);
  return Buffer.concat([frame, frame, frame]);
}

async function synthesize(cfg: VoiceConfig, spoken: string, timeoutMs: number): Promise<Buffer | null> {
  if (providerMock()) return mockAudio();
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${cfg.voiceId}?output_format=${cfg.format}`,
      {
        method: "POST",
        headers: { "xi-api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify({
          text: spoken,
          model_id: cfg.modelId,
          voice_settings: { stability: cfg.stability, similarity_boost: cfg.similarity, speed: cfg.speed },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      }
    );
    if (!res.ok) {
      console.error("ElevenLabs error", res.status);
      return null;
    }
    return Buffer.from(await res.arrayBuffer());
  } catch (err) {
    console.error("ElevenLabs request failed", (err as Error).name);
    return null;
  }
}

// Two requests for the same clip on this server share one provider call.
const inflight = new Map<string, Promise<VoiceClip | null>>();

/**
 * Cached or freshly generated audio for a host line. `reserve` is asked for
 * the character count before any paid call (false = over the cap, captions
 * only) and `release` returns it if generation fails.
 */
export async function getVoiceClip(
  admin: SupabaseClient,
  text: string,
  opts: {
    scope: VoiceScope;
    sessionId?: string;
    timeoutMs?: number;
    reserve?: (characters: number) => Promise<boolean>;
    release?: (characters: number) => Promise<void>;
    config?: VoiceConfig;
  }
): Promise<VoiceClip | null> {
  if (voiceDisabled()) return null;
  const cfg = opts.config ?? liveVoiceConfig();
  const spoken = speechText(text);
  if (!spoken) return null;
  const key = voiceCacheKey(cfg, spoken, opts.scope, opts.sessionId);

  const pending = inflight.get(key);
  if (pending) return pending;
  const work = (async (): Promise<VoiceClip | null> => {
    const legacy = legacyCacheKey(cfg, spoken, opts.scope);
    const { data: rows } = await admin
      .from("voice_clips")
      .select("id, cache_key, bucket, storage_path")
      .in("cache_key", legacy ? [key, legacy] : [key]);
    const hit = rows?.find((r) => r.cache_key === key) ?? rows?.[0];
    if (hit?.storage_path) {
      const url = await clipUrl(admin, hit.bucket, hit.storage_path);
      if (url) return { url, bucket: hit.bucket, path: hit.storage_path, cached: true, characters: 0, clipId: hit.id };
    }

    const characters = spoken.length;
    if (opts.reserve && !(await opts.reserve(characters))) return null;
    const audio = await synthesize(cfg, spoken, opts.timeoutMs ?? 6000);
    if (!audio) {
      await opts.release?.(characters);
      return null;
    }
    const personal = opts.scope === "personal";
    const bucket = personal ? PRIVATE_BUCKET : PUBLIC_BUCKET;
    const path = personal ? `sessions/${opts.sessionId}/${key}.mp3` : `v2/${key}.mp3`;
    const { error: uploadError } = await admin.storage
      .from(bucket)
      .upload(path, audio, { contentType: "audio/mpeg", upsert: true });
    if (uploadError) {
      console.error("voice upload failed", uploadError.message);
      return null; // the provider was paid; keep the reservation honest
    }
    const { data: row } = await admin
      .from("voice_clips")
      .upsert(
        {
          cache_key: key,
          key_version: 2,
          text: personal ? "" : spoken, // personal speech is not kept in the table
          voice_provider: cfg.provider,
          voice_id: cfg.voiceId,
          model_id: cfg.modelId,
          settings_hash: settingsHash(cfg),
          voice_revision: cfg.revision || null,
          scope: opts.scope,
          bucket,
          storage_path: path,
          audio_url: null,
          session_id: personal ? opts.sessionId : null,
          characters,
          expires_at: personal ? new Date(Date.now() + PERSONAL_CLIP_HOURS * 3600_000).toISOString() : null,
        },
        { onConflict: "cache_key" }
      )
      .select("id")
      .maybeSingle();
    const url = await clipUrl(admin, bucket, path);
    return url ? { url, bucket, path, cached: false, characters, clipId: row?.id } : null;
  })();
  inflight.set(key, work);
  try {
    return await work;
  } finally {
    inflight.delete(key);
  }
}

/**
 * Retention: delete expired personal clips (object + row) and redact host
 * memory for finished rooms. Legacy public clips are left for an approved
 * cleanup (scripts/voice-audit.ts reports them).
 */
export async function cleanupHostData(admin: SupabaseClient): Promise<{ clips: number; redacted: number }> {
  const { data: expired } = await admin
    .from("voice_clips")
    .select("id, storage_path")
    .eq("scope", "personal")
    .lt("expires_at", new Date().toISOString())
    .limit(200);
  let clips = 0;
  if (expired?.length) {
    const { error } = await admin.storage.from(PRIVATE_BUCKET).remove(expired.map((c) => c.storage_path!));
    if (!error) {
      await admin.from("voice_clips").delete().in("id", expired.map((c) => c.id));
      clips = expired.length;
    }
  }
  const { data: redacted } = await admin.rpc("redact_host_memory", {});
  return { clips, redacted: redacted ?? 0 };
}
