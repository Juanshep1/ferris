# FERRIS

A Jarvis-style desk assistant with a face. Ferris floats in a holographic
dashboard, listens (literally — there's a mic button), talks back, and projects
Star Wars-style holograms onto a holotable when you mention things: say
"tornado" and a glowing cyan twister spins up; ask for numbers and you get a
holo-chart; ask about space and the stars go to warp.

His brain is a **Hermes** model (Nous Research) running through OpenRouter —
the default is the **free** Hermes 3 405B, so a free OpenRouter key is all it
takes. And because he lives on this machine, Ferris is fluent in
[Vanta](https://github.com/Juanshep1/vanta) (the plain-English programming
language) and [Harbor](https://github.com/Juanshep1/harbor) (the container
engine written in it) — ask him to write Vanta and he'll project the code.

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
