// Per-account monthly usage counters (PRD §24: track AI/voice usage).
// Writes go through the increment_usage SQL function: one atomic statement,
// so concurrent rooms can't race past a cap with a read-then-write.

import type { SupabaseClient } from "@supabase/supabase-js";

export type UsageMetric = "elevenlabs_chars" | "llm_host_lines" | "llm_judgments" | "ai_host_games" | "ai_pack_gen";

function currentPeriodStart(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export async function getUsage(
  admin: SupabaseClient,
  userId: string,
  metric: UsageMetric
): Promise<number> {
  const { data } = await admin
    .from("usage_limits")
    .select("used")
    .eq("user_id", userId)
    .eq("metric", metric)
    .eq("period_start", currentPeriodStart())
    .maybeSingle();
  return data?.used ?? 0;
}

/** Atomically add `amount` unless that would pass `cap`. False = over the cap. */
export async function reserveUsage(
  admin: SupabaseClient,
  userId: string,
  metric: UsageMetric,
  amount: number,
  cap?: number
): Promise<boolean> {
  const { data, error } = await admin.rpc("increment_usage", {
    uid: userId,
    metric_name: metric,
    amount,
    cap: cap ?? null,
  });
  if (error) {
    console.error("usage reservation failed", error.message);
    return false;
  }
  return data === true;
}

/** Give back a reservation whose work failed. */
export async function releaseUsage(admin: SupabaseClient, userId: string, metric: UsageMetric, amount: number) {
  if (amount > 0) await reserveUsage(admin, userId, metric, -amount);
}

export async function trackUsage(
  admin: SupabaseClient,
  userId: string,
  metric: UsageMetric,
  amount: number
): Promise<void> {
  if (amount <= 0) return;
  await reserveUsage(admin, userId, metric, amount);
}
