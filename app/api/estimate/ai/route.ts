// AI helper for SiteLayer Estimate: takes a prompt (and optionally a drawing image) and returns JSON from Claude.
// Needs ANTHROPIC_API_KEY set as a secret on the Cloudflare Worker (wrangler secret put ANTHROPIC_API_KEY).
// Optional ANTHROPIC_MODEL overrides the model.

export const dynamic = "force-dynamic";

const MODEL_DEFAULT = "claude-sonnet-5-5";

function key() {
  return process.env.ANTHROPIC_API_KEY || "";
}

export async function GET() {
  return Response.json({ configured: !!key() });
}

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function parseJson(text: string): unknown {
  const t = text.trim();
  try { return JSON.parse(t); } catch { /* try harder */ }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) { try { return JSON.parse(fence[1]); } catch { /* next */ } }
  const a = Math.min(...["{", "["].map(c => (t.indexOf(c) < 0 ? Infinity : t.indexOf(c))));
  const b = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (a !== Infinity && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error("no json");
}

const err = (code: string, message: string, status = 400) => Response.json({ error: { code, message } }, { status });

export async function POST(req: Request) {
  if (!key()) return err("not_configured", "ANTHROPIC_API_KEY is not set on the server.", 503);
  let prompt = "";
  let image: File | null = null;
  try {
    const fd = await req.formData();
    prompt = String(fd.get("prompt") ?? "");
    const f = fd.get("image");
    if (f && typeof f !== "string") image = f;
  } catch {
    return err("bad_request", "Send the prompt as form data.");
  }
  if (!prompt) return err("bad_request", "Missing prompt.");
  if (prompt.length > 400_000) return err("too_large", "Prompt too large. Send fewer pages.");
  if (image && image.size > 5_000_000) return err("too_large", "Image too large. Zoom in on a smaller area.");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const content: any[] = [];
  if (image) {
    const mt = image.type === "image/jpeg" ? "image/jpeg" : "image/png";
    content.push({ type: "image", source: { type: "base64", media_type: mt, data: toBase64(await image.arrayBuffer()) } });
  }
  content.push({ type: "text", text: prompt + "\n\nReply with only the JSON value, no other text." });

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key(), "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || MODEL_DEFAULT, max_tokens: 8000, messages: [{ role: "user", content }] }),
  });
  if (r.status === 429) return err("rate_limited", "The AI service is busy. Try again in a minute.", 429);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    return err("upstream_error", "AI service error " + r.status + ": " + detail.slice(0, 300), 502);
  }
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  const text = (j.content ?? []).filter(c => c.type === "text").map(c => c.text).join("");
  try {
    return Response.json({ data: parseJson(text) });
  } catch {
    return err("invalid_json", "The AI answer wasn't valid JSON.", 502);
  }
}
