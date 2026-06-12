// FERRIS backend — a real Hermes AGENT.
//
// Hermes reasons in a loop: it can call tools (get_weather, run_vanta,
// project_hologram, set_mood), we run them, feed the results back, and it
// keeps going until it gives a final spoken answer. If the chosen model can't
// do tool-calling, we fall back to a single structured reply.

import { FERRIS_SYSTEM, JSON_FALLBACK, FERRIS_AGENT_PERSONA } from "../../../lib/prompt";
import { TOOLS, runTool, HOLO_TYPES } from "../../../lib/tools";
import { askHermesAgent } from "../../../lib/hermesAgent";

export const runtime = "nodejs";
export const maxDuration = 160;

const DEFAULT_MODEL = "nousresearch/hermes-3-llama-3.1-405b:free";
const MAX_STEPS = 5;

function orFetch(key, payload) {
  return fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + key,
      "HTTP-Referer": "https://github.com/Juanshep1",
      "X-Title": "FERRIS",
    },
    body: JSON.stringify(payload),
  }).then((r) => r.json());
}

function extractJson(text) {
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

function sniffHologram(text) {
  const t = (text || "").toLowerCase();
  if (/tornado|twister|cyclone/.test(t)) return { type: "tornado", title: "tornado", data: { intensity: 3 } };
  if (/storm|thunder|lightning|hurricane/.test(t)) return { type: "storm", title: "storm", data: { lightning: true } };
  if (/galaxy|space|star|warp|cosmos/.test(t)) return { type: "stars", title: "deep space", data: { warp: true } };
  if (/globe|earth|world|country|planet/.test(t)) return { type: "globe", title: "earth", data: {} };
  if (/\bcity|skyline|downtown/.test(t)) return { type: "city", title: "city", data: {} };
  return null;
}

// Richer chooser for agent mode: looks at the user's request AND Ferris's reply
// and picks a hologram (including building a chart from any numbers mentioned).
function deriveHologram(userText, replyText) {
  const t = (userText + " " + replyText).toLowerCase();

  if (/chart|graph|plot|\bbar(s)?\b|compare|stats|hours|data\b/.test(t)) {
    const nums = (userText.match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter((n) => isFinite(n)).slice(0, 8);
    if (nums.length >= 2) {
      return { type: "chart", title: "the numbers", data: { labels: nums.map((_, i) => "#" + (i + 1)), values: nums } };
    }
  }
  if (/tornado|twister|cyclone/.test(t)) {
    const place = (userText.match(/(?:in|over|near)\s+([A-Z][a-zA-Z .'-]+)/) || [])[1];
    return { type: "tornado", title: place ? "tornado · " + place.trim() : "tornado", data: { intensity: 3, place } };
  }
  if (/hurricane|thunder|lightning|\bstorm\b|downpour/.test(t)) return { type: "storm", title: "storm", data: { lightning: true } };
  if (/warp|hyperspace|light.?speed/.test(t)) return { type: "stars", title: "warp speed", data: { warp: true } };
  if (/galaxy|cosmos|\bspace\b|\bstars?\b|nebula|universe/.test(t)) return { type: "stars", title: "deep space", data: { warp: /warp|fast|speed/.test(t) } };
  if (/\bcube\b|3d|rotate|object|box/.test(t)) return { type: "cube", title: "object", data: {} };
  if (/skyline|downtown|\bcity\b|buildings/.test(t)) return { type: "city", title: "city", data: {} };
  if (/globe|earth|world|planet|country|map\b/.test(t)) return { type: "globe", title: "earth", data: {} };
  if (/\bvanta\b|\bharbor\b|\bcode\b|program|function|\.va\b/.test(t)) {
    return { type: "text", title: "vanta & harbor", data: { lines: ["VANTA  ☞  github.com/Juanshep1/vanta", "HARBOR ☞  github.com/Juanshep1/harbor", "try the IDE: /vanta/ide/"] } };
  }
  return null;
}

function deriveMood(text) {
  const t = text.toLowerCase();
  if (/tornado|hurricane|storm|danger|emergency|warning|alert|evacuat|error|broke|wrong/.test(t)) return "alert";
  if (/warp|space|galaxy|game|awesome|amazing|wow|cool|let'?s go|launch|excited|love/.test(t)) return "excited";
  if (/\?$|how (do|can|to)|explain|why|what is|think|hmm|not sure/.test(t)) return "thinking";
  return "happy";
}

function looksLikeNoTools(err) {
  const m = (err?.message || "").toLowerCase();
  return /tool|function.?call|not support|no endpoints/.test(m);
}

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "bad request" }, { status: 400 }); }

  const history = Array.isArray(body.messages) ? body.messages.slice(-16) : [];

  // ---------------- backend: the LOCAL Hermes Agent ----------------
  // FERRIS hands the conversation to the real installed Hermes agent, which
  // reasons with its own tools/skills/memory, then we shape its reply.
  if (body.backend === "agent") {
    const userText = history.at(-1)?.content || "";
    const convo = history.map((m) => `${m.role === "user" ? "Juan" : "Ferris"}: ${m.content}`).join("\n");
    // Hermes just answers as Ferris in plain text — no projector/mood/JSON talk.
    const prompt = `${FERRIS_AGENT_PERSONA}\n\nConversation so far:\n${convo}\n\nFerris:`;
    const r = await askHermesAgent(prompt, body.model);
    if (!r.ok) {
      return Response.json({ say: "My local Hermes agent hit a snag: " + r.error, mood: "alert", hologram: null, steps: ["asked the local Hermes agent"] });
    }
    const say = (r.text || "").trim() || "…";
    // FERRIS chooses the visuals from what was actually said — so the holotable
    // lights up without Hermes ever needing a "projector tool".
    return Response.json({
      say,
      mood: deriveMood(userText + " " + say),
      hologram: deriveHologram(userText, say),
      steps: ["thought it through with the local Hermes agent"],
    });
  }

  const key = body.apiKey || process.env.OPENROUTER_API_KEY;
  const model = body.model || DEFAULT_MODEL;
  if (!key) {
    return Response.json({
      say: "I need an OpenRouter key to think! Click the gear and paste one — free Hermes works great. (openrouter.ai/keys)",
      mood: "sleepy",
      hologram: { type: "text", title: "setup", data: { lines: ["NO API KEY", "open settings (gear)", "paste OpenRouter key", "free Hermes is fine"] } },
    });
  }

  const ctx = { holograms: [], mood: null, steps: [] };

  // ---------------- agent loop with tools ----------------
  let messages = [{ role: "system", content: FERRIS_SYSTEM }, ...history];
  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const data = await orFetch(key, {
        model, max_tokens: 1200, temperature: 0.7,
        tools: TOOLS, tool_choice: "auto", messages,
      });
      if (data.error) {
        // If the very first agent call fails for ANY reason (a free model that
        // can't do tools often returns a vague error), drop to the no-tools
        // path so Ferris still works.
        if (step === 0) return await fallback(key, model, history);
        throw new Error(data.error.message || "provider error");
      }
      const msg = data.choices?.[0]?.message;
      if (!msg) throw new Error("empty response");
      messages.push(msg);

      const calls = msg.tool_calls || [];
      if (calls.length) {
        for (const call of calls) {
          let args = {};
          try { args = JSON.parse(call.function.arguments || "{}"); } catch { /* tolerate */ }
          const result = await runTool(call.function.name, args, ctx);
          messages.push({ role: "tool", tool_call_id: call.id, name: call.function.name, content: JSON.stringify(result).slice(0, 4000) });
        }
        continue; // let Hermes reason over the results
      }

      // final answer
      const say = (msg.content || "").trim() || "Done!";
      return Response.json({
        say,
        mood: ctx.mood || "happy",
        hologram: ctx.holograms.at(-1) || sniffHologram(say + " " + (history.at(-1)?.content || "")),
        steps: ctx.steps,
      });
    }
    // ran out of steps — answer with whatever we have
    return Response.json({
      say: "I dug into that with my tools — ask me to wrap it up?",
      mood: ctx.mood || "thinking",
      hologram: ctx.holograms.at(-1) || null,
      steps: ctx.steps,
    });
  } catch (err) {
    // any failure during the agent loop — try once more without tools
    return await fallback(key, model, history);
  }
}

// ---------------- fallback: one structured call, no tools ----------------
async function fallback(key, model, history) {
  try {
    const data = await orFetch(key, {
      model, max_tokens: 1000, temperature: 0.8,
      messages: [{ role: "system", content: FERRIS_SYSTEM + JSON_FALLBACK }, ...history],
    });
    if (data.error) return Response.json({ say: "My uplink hiccuped: " + data.error.message, mood: "alert", hologram: null });
    const raw = data.choices?.[0]?.message?.content || "";
    const parsed = extractJson(raw);
    if (parsed?.say) {
      const h = parsed.hologram && HOLO_TYPES.includes(parsed.hologram.type) ? parsed.hologram : null;
      return Response.json({ say: parsed.say, mood: parsed.mood || "happy", hologram: h });
    }
    return Response.json({ say: raw.trim().slice(0, 1000) || "…I blanked. Try me again?", mood: "thinking", hologram: sniffHologram(raw + " " + (history.at(-1)?.content || "")) });
  } catch (err) {
    return Response.json({ say: "I couldn't reach OpenRouter: " + String(err.message || err), mood: "alert", hologram: null });
  }
}
