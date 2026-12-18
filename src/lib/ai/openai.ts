// Minimal OpenAI chat wrapper (no SDK dependency). Returns null when no API
// key is configured so callers can fall back gracefully.

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

export function openAiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY) || providerMock();
}

/**
 * AI_PROVIDER_MOCK=1 swaps OpenAI and ElevenLabs for local fakes at the
 * provider boundary (tests, offline dev). Never honoured in production.
 */
export function providerMock(): boolean {
  return process.env.AI_PROVIDER_MOCK === "1" && process.env.VERCEL_ENV !== "production";
}

// Echo the beat's notable fact or callback so tests can check what the host
// was told, without any network call.
function mockLine(user: string): string {
  if (process.env.AI_PROVIDER_MOCK_LINE) return process.env.AI_PROVIDER_MOCK_LINE; // tests: malformed output
  const pick = (label: string) => user.split("\n").find((l) => l.startsWith(label))?.slice(label.length).trim();
  const fact = pick("Callback you may use once if it fits naturally (true, from earlier this game):") ?? pick("Notable this beat:");
  return (fact ? `Mock host: ${fact}` : "Mock host line.").replace(/"/g, "").slice(0, 150);
}

export async function chatComplete(opts: {
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}): Promise<string | null> {
  if (providerMock()) return mockLine(opts.user);
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch(OPENAI_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
        max_tokens: opts.maxTokens ?? 80,
        temperature: opts.temperature ?? 0.8,
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
    });
    if (!res.ok) {
      console.error("OpenAI error", res.status, await res.text());
      return null;
    }
    const body = await res.json();
    const text = body.choices?.[0]?.message?.content;
    return typeof text === "string" ? text.trim() : null;
  } catch (err) {
    console.error("OpenAI request failed", err);
    return null;
  }
}
