import { NextResponse, type NextRequest } from "next/server";

/**
 * Optional LLM layer for the Pre-Sign Copilot.
 * The UI always works with the local deterministic engine. When ANTHROPIC_API_KEY or
 * OPENAI_API_KEY is set on the server, this route adds AI narratives and open questions.
 * Keys never reach the browser.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProviderName = "anthropic" | "openai";

interface ProviderConfig {
  name: ProviderName;
  model: string;
  key: string;
}

function resolveProvider(): ProviderConfig | null {
  const anthropic = process.env.ANTHROPIC_API_KEY;
  if (anthropic) return { name: "anthropic", model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5", key: anthropic };
  const openai = process.env.OPENAI_API_KEY;
  if (openai) return { name: "openai", model: process.env.OPENAI_MODEL || "gpt-4.1-mini", key: openai };
  return null;
}

const SYSTEM_PROMPT = `You are the Pre-Sign Security Auditor inside AegisVault AI, a non-custodial Solana devnet vault built with Anchor.
Facts about the program (verified by devnet simulation):
- Program ID 27tf1szQ4Sq2Ab4MzQEDvZKdGJJDgvdKii8jSWZcWkhe, Anchor IDL (legacy format), three instructions: initialize_vault, deposit_points(amount: u64), withdraw_points(amount: u64).
- Vault PDA seeds = ["vault", user.key()], account VaultAccount { owner: Pubkey, balance: u64, interactions: u64 }, 56 bytes.
- deposit/withdraw check seeds against the signer and has_one = owner. A foreign signer fails with ConstraintSeeds (2006).
- Errors: 6000 InvalidAmount (amount must be > 0), 6001 InsufficientFunds (withdraw > balance).
- Points are a u64 counter: no SOL or SPL tokens are held by the vault beyond its rent deposit. The program is upgradeable.
Rules: answer in English, plain text, at most 120 words, no markdown headings. Ground every claim in the facts above or the JSON you receive. Be precise and honest about caveats. If the question is unrelated to Solana, wallets or this vault, say briefly that you only cover this vault.`;

const MAX_BODY_CHARS = 8_000;
const MAX_QUESTION_CHARS = 500;
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 10;
// Instance-wide ceiling: bounds LLM spend even when requests come from many IPs.
// This in-memory limiter is a second line of defence; the primary limit is the Vercel Firewall rule on /api/explain.
const MAX_GLOBAL_REQUESTS_PER_WINDOW = 60;
const MAX_TRACKED_IPS = 5_000;
const hits = new Map<string, { count: number; resetAt: number }>();
let globalWindow = { count: 0, resetAt: 0 };

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  if (globalWindow.resetAt < now) globalWindow = { count: 0, resetAt: now + WINDOW_MS };
  globalWindow.count += 1;
  if (globalWindow.count > MAX_GLOBAL_REQUESTS_PER_WINDOW) return true;

  if (hits.size > MAX_TRACKED_IPS) {
    for (const [key, value] of hits) if (value.resetAt < now) hits.delete(key);
    if (hits.size > MAX_TRACKED_IPS) hits.clear();
  }
  const entry = hits.get(ip);
  if (!entry || entry.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_REQUESTS_PER_WINDOW;
}

async function callAnthropic(config: ProviderConfig, prompt: string, signal: AbortSignal): Promise<string> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      "x-api-key": config.key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 400,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!response.ok) throw new Error(`Anthropic API responded ${response.status}`);
  const json = (await response.json()) as { content?: Array<{ type: string; text?: string }> };
  return (json.content ?? [])
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("")
    .trim();
}

async function callOpenAI(config: ProviderConfig, prompt: string, signal: AbortSignal): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${config.key}` },
    body: JSON.stringify({
      model: config.model,
      max_completion_tokens: 400,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!response.ok) throw new Error(`OpenAI API responded ${response.status}`);
  const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return (json.choices?.[0]?.message?.content ?? "").trim();
}

export async function GET() {
  const provider = resolveProvider();
  return NextResponse.json({
    enabled: provider !== null,
    provider: provider?.name ?? null,
    model: provider?.model ?? null,
  });
}

export async function POST(request: NextRequest) {
  const provider = resolveProvider();
  if (!provider) {
    return NextResponse.json({ enabled: false, text: null, source: "local" }, { status: 200 });
  }

  // Only accept calls made from this site's own pages (blocks other websites from using the endpoint).
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  }

  let body: { type?: unknown; report?: unknown; question?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  let prompt: string;
  if (body.type === "report" && body.report && typeof body.report === "object") {
    prompt = `Explain this pre-sign audit report to the user in plain English: what the transaction changes on-chain, why it is or is not safe, and any caveat worth knowing.\n\nReport JSON:\n${JSON.stringify(body.report)}`;
  } else if (body.type === "question" && typeof body.question === "string" && body.question.trim().length > 0) {
    const question = body.question.trim().slice(0, MAX_QUESTION_CHARS);
    const context = body.report && typeof body.report === "object" ? `\n\nCurrent audit context JSON:\n${JSON.stringify(body.report)}` : "";
    prompt = `User question: ${question}${context}`;
  } else {
    return NextResponse.json({ error: "Expected { type: 'report', report } or { type: 'question', question }." }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const text =
      provider.name === "anthropic"
        ? await callAnthropic(provider, prompt, controller.signal)
        : await callOpenAI(provider, prompt, controller.signal);
    if (!text) throw new Error("Empty completion");
    return NextResponse.json({ enabled: true, text, source: provider.name, model: provider.model });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upstream error";
    return NextResponse.json({ error: message }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}
