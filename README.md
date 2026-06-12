# FERRIS

A Jarvis-style desk assistant with a face. Ferris floats in a holographic
dashboard, listens (literally — there's a mic button), talks back, and projects
Star Wars-style holograms onto a holotable when you mention things: say
"tornado" and a glowing cyan twister spins up; ask for numbers and you get a
holo-chart; ask about space and the stars go to warp.

His brain is a **Hermes agent** (Nous Research, via OpenRouter — default is the
**free** Hermes 3 405B). Hermes doesn't just chat: it runs an **agent loop with
real tools** and takes real actions, then answers. And because he lives on this
machine, Ferris is fluent in [Vanta](https://github.com/Juanshep1/vanta) (the
plain-English programming language) and
[Harbor](https://github.com/Juanshep1/harbor) (the container engine written in
it) — ask him to write Vanta and he'll actually run it.

## Two brains: built-in agent, or the real Hermes Agent

In ⚙ settings, pick FERRIS's **Brain**:

- **Direct** — FERRIS runs its own small tool-using agent loop against a model on
  OpenRouter (the default; works anywhere).
- **Local Hermes Agent** — FERRIS hands the conversation to the **actual
  [Hermes Agent](https://github.com/NousResearch/hermes-agent)** installed on
  this machine (`hermes -z` one-shot), so the real self-improving agent — with
  its own tools, skills, and memory — answers, and FERRIS shapes the reply into
  holograms. Pick the **provider** in settings — **OpenRouter**, **Ollama Cloud**,
  or **NVIDIA NIM** — give it a key, and a tool-capable, 64K+ context model
  (defaults: `google/gemini-2.5-flash`, `gpt-oss:120b`, `nvidia/llama-3.3-nemotron-super-49b-v1.5`).
  The key you enter is passed straight to the Hermes subprocess via that
  provider's env var (`OPENROUTER_API_KEY` / `OLLAMA_API_KEY` / `NVIDIA_API_KEY`);
  leave it blank to use whatever Hermes already has stored. Replies are slower
  because the agent loads its context each turn.

The bridge is `lib/hermesAgent.js`; the route picks the brain from `backend`.

## The agent's tools

Hermes can call these in a reasoning loop (chaining them as needed), and you
see each action it takes in the log:

- **`get_weather(city)`** — pulls **real live weather** from Open-Meteo (no key,
  free). Mention a storm in your city and Ferris looks up the actual conditions
  before projecting it.
- **`run_vanta(code)`** — actually **executes Vanta** with the bundled
  interpreter and reads the real output. Sandboxed: file/shell builtins are
  blocked, with a 5-second timeout.
- **`project_hologram(type, …)`** — puts something on the holotable. Beyond the
  built-in animated scenes (tornado, storm, stars, globe, city, chart, cube),
  there's a **freeform `sketch`** type: ask for *anything* ("draw bugs bunny",
  "show me a dragon") and the AI renders it live as glowing cyan wireframe art.
- **`set_mood(mood)`** — sets Ferris's face.

If a model can't do tool-calling, Ferris falls back to a single structured
reply so it still works.

## Run it

```bash
npm install
npm run dev
# open http://localhost:3000
```

Then click ⚙ and paste an OpenRouter key (free at openrouter.ai/keys), or put
it in `.env.local` as `OPENROUTER_API_KEY` (see `.env.example`).

## What's inside

- **The mascot** — an animated SVG bot: he bobs, blinks, his eyes follow your
  cursor, his antenna pulses, and his face changes with his mood (happy,
  thinking, excited, alert, sleepy — the model picks the mood per reply).
  His mouth animates while he speaks.
- **The holotable** — a custom canvas hologram engine (`lib/holograms.js`)
  with nine projections: tornado, storm (with lightning), globe, city skyline,
  starfield/warp, bar chart, wireframe cube, glitch text, and floating code.
  All drawn with glow, flicker, scanlines, and a projector beam — no graphics
  libraries.
- **Voice** — talk to him with the mic (Web Speech API) and he answers out
  loud (toggle in settings).
- **The protocol** — the model replies in structured JSON
  (`{ say, mood, hologram }`), which drives the speech bubble, the mascot's
  face, and the holotable all at once. If a model misbehaves and free-texts,
  a keyword sniffer still lights up the table.

## Stack

Next.js (App Router) · React · zero other dependencies — every visual is
hand-rolled SVG/CSS/canvas. The backend is one API route
(`app/api/chat/route.js`) that relays to OpenRouter.

## Notes

- Voice input needs Chrome or Edge (Web Speech API).
- The free Hermes model is rate-limited; switch to Hermes 4 in settings if you
  have credits and want snappier, smarter replies.
- Ferris is a dashboard, not an emergency service — for real severe weather,
  follow official alerts.
