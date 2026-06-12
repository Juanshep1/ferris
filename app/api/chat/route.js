// FERRIS backend: relays the conversation to a Hermes model on OpenRouter
// and returns Ferris's structured reply { say, mood, hologram }.

import { FERRIS_SYSTEM } from "../../../lib/prompt";

export const runtime = "nodejs";

const DEFAULT_MODEL = "nousresearch/hermes-3-llama-3.1-405b:free";

function extractJson(text) {
  // Hermes usually obeys, but be forgiving: find the first balanced {...}
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0, inStr = false, escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(text.slice(start, i + 1)); }
        catch { return null; }
      }
    }
  }
  return null;
}

// keyword fallback so the holotable still lights up if the model free-texts
function sniffHologram(text) {
  const t = text.toLowerCase();
  if (/tornado|twister|cyclone/.test(t)) return { type: "tornado", title: "tornado", data: { intensity: 3 } };
  if (/storm|thunder|lightning|rain|hurricane/.test(t)) return { type: "storm", title: "storm", data: { lightning: true } };
  if (/galaxy|space|star|warp|cosmos/.test(t)) return { type: "stars", title: "deep space", data: { warp: true } };
  if (/globe|earth|world|country|planet/.test(t)) return { type: "globe", title: "earth", data: {} };
  if (/city|skyline|building|downtown/.test(t)) return { type: "city", title: "city", data: {} };
  return null;
}

export async function POST(req) {
  let body;
  try { body = await req.json(); }
  catch { return Response.json({ error: "bad request" }, { status: 400 }); }

  const key = body.apiKey || process.env.OPENROUTER_API_KEY;
  if (!key) {
    return Response.json({
      say: "I need an OpenRouter key to think! Click the gear and paste one (free models work) — openrouter.ai/keys.",
      mood: "sleepy",
      hologram: { type: "text", title: "setup", data: { lines: ["NO API KEY", "settings (gear) →", "paste OpenRouter key", "free Hermes works!"] } },
      offline: true,
    });
  }

  const messages = [
    { role: "system", content: FERRIS_SYSTEM },
    ...(Array.isArray(body.messages) ? body.messages.slice(-16) : []),
  ];

  try {
    const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + key,
        "HTTP-Referer": "https://github.com/Juanshep1",
        "X-Title": "FERRIS",
      },
      body: JSON.stringify({
        model: body.model || DEFAULT_MODEL,
        max_tokens: 1200,
        temperature: 0.8,
        messages,
      }),
    });
    const data = await resp.json();
    if (data.error) {
      return Response.json({
        say: "My uplink hiccuped: " + (data.error.message || "unknown error"),
        mood: "alert",
        hologram: null,
      });
    }
    const raw = data.choices?.[0]?.message?.content || "";
    const parsed = extractJson(raw);
    if (parsed && typeof parsed.say === "string") {
      return Response.json({
        say: parsed.say,
        mood: parsed.mood || "happy",
        hologram: parsed.hologram || null,
        raw,
      });
    }
    // model ignored the protocol — still be useful
    return Response.json({
      say: raw.trim().slice(0, 1200) || "…I blanked. Try me again?",
      mood: "thinking",
      hologram: sniffHologram(raw + " " + (body.messages?.at(-1)?.content || "")),
    });
  } catch (err) {
    return Response.json({
      say: "I couldn't reach OpenRouter: " + String(err.message || err),
      mood: "alert",
      hologram: null,
    });
  }
}
