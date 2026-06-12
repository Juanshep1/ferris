// FERRIS's agent tools. Hermes calls these; the route runs them and feeds the
// results back so Hermes can reason over real data and take real actions.

import { execFile } from "node:child_process";
import { writeFile, unlink, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export const HOLO_TYPES = ["tornado", "storm", "globe", "city", "stars", "chart", "cube", "text", "code", "sketch"];

// ---- the schemas Hermes sees (OpenAI/OpenRouter function-calling format) ----
export const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_weather",
      description: "Get the REAL current weather for a city. Use this whenever the user mentions weather, a storm, a place, or 'my city'. Returns live data.",
      parameters: {
        type: "object",
        properties: { city: { type: "string", description: "city name, e.g. 'Miami' or 'Tokyo'" } },
        required: ["city"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "run_vanta",
      description: "Actually RUN Vanta code and get its real output. Use to compute things, demonstrate Vanta, or prove code works. Pure Vanta only (no files/shell). Returns the program's printed output.",
      parameters: {
        type: "object",
        properties: { code: { type: "string", description: "a complete Vanta program" } },
        required: ["code"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "project_hologram",
      description: "Project a hologram onto Ferris's holotable so the user can SEE it. Call this whenever there's anything visual worth showing.",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: HOLO_TYPES, description: "tornado/storm/globe/city/stars/chart/cube/text/code" },
          title: { type: "string", description: "short label under the hologram" },
          data: {
            type: "object",
            description: "type-specific: tornado{intensity 1-5, place}; storm{lightning bool, place}; globe{highlight}; city{name}; stars{warp bool}; chart{labels[],values[],unit}; cube{label}; text{lines[]}; code{language,lines[]}",
          },
        },
        required: ["type"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_mood",
      description: "Set Ferris's facial expression to match the moment.",
      parameters: {
        type: "object",
        properties: { mood: { type: "string", enum: ["happy", "thinking", "excited", "alert", "sleepy"] } },
        required: ["mood"],
      },
    },
  },
];

const WX = {
  0: "clear sky", 1: "mostly clear", 2: "partly cloudy", 3: "overcast",
  45: "fog", 48: "rime fog", 51: "light drizzle", 53: "drizzle", 55: "heavy drizzle",
  61: "light rain", 63: "rain", 65: "heavy rain", 71: "light snow", 73: "snow",
  75: "heavy snow", 80: "rain showers", 81: "rain showers", 82: "violent rain showers",
  95: "thunderstorm", 96: "thunderstorm with hail", 99: "severe thunderstorm",
};

async function getWeather({ city }) {
  if (!city) return { error: "no city given" };
  try {
    const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`).then((r) => r.json());
    if (!geo.results?.length) return { error: `couldn't find a place called "${city}"` };
    const g = geo.results[0];
    const wx = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m`).then((r) => r.json());
    const c = wx.current || {};
    return {
      place: `${g.name}, ${g.country || ""}`.trim().replace(/,$/, ""),
      conditions: WX[c.weather_code] ?? "unknown",
      temperature_c: c.temperature_2m,
      temperature_f: c.temperature_2m != null ? Math.round(c.temperature_2m * 9 / 5 + 32) : null,
      wind_kmh: c.wind_speed_10m,
      humidity_pct: c.relative_humidity_2m,
      stormy: [80, 81, 82, 95, 96, 99].includes(c.weather_code),
    };
  } catch (e) {
    return { error: "weather lookup failed: " + String(e.message || e) };
  }
}

const BLOCKED = /\b(run|shell|read_file|write_file|remove_path|copy_path|make_dir|list_dir|env|arguments|interpreter|read_bytes)\s*\(|(^|\n)\s*import\b/;

async function runVanta({ code }) {
  if (typeof code !== "string" || !code.trim()) return { error: "no code given" };
  if (BLOCKED.test(code)) {
    return { error: "The sandbox blocks file/system access (run, shell, read_file, write_file, import, …). Use pure Vanta — math, logic, lists, types, functions, say." };
  }
  let dir, file;
  try {
    dir = await mkdtemp(join(tmpdir(), "ferris-vanta-"));
    file = join(dir, "agent.va");
    await writeFile(file, code, "utf8");
    const vanta = join(process.cwd(), "lib", "vanta.py");
    const { stdout, stderr } = await run("python3", [vanta, file], { timeout: 5000, maxBuffer: 1 << 20 });
    return { output: (stdout + stderr).slice(0, 4000) || "(no output)" };
  } catch (e) {
    if (e.killed) return { error: "the program took too long (5s limit) — maybe an endless loop?" };
    return { output: ((e.stdout || "") + (e.stderr || "")).slice(0, 4000) || ("error: " + String(e.message || e)) };
  } finally {
    if (file) await unlink(file).catch(() => {});
  }
}

// project_hologram and set_mood are "UI tools": they don't compute anything,
// they record an effect the frontend will render. The route handles those
// directly and passes `ctx`.

export async function runTool(name, args, ctx) {
  switch (name) {
    case "get_weather": {
      const r = await getWeather(args);
      ctx.steps.push(r.error ? `couldn't find ${args.city}` : `checked the weather in ${r.place}`);
      return r;
    }
    case "run_vanta": {
      const r = await runVanta(args);
      ctx.steps.push("ran Vanta code");
      return r;
    }
    case "project_hologram": {
      const type = HOLO_TYPES.includes(args.type) ? args.type : "text";
      ctx.holograms.push({ type, title: args.title || type, data: args.data || {} });
      ctx.steps.push(`projected a ${type}`);
      return { ok: true, projected: type };
    }
    case "set_mood": {
      ctx.mood = args.mood || "happy";
      return { ok: true };
    }
    default:
      return { error: `unknown tool ${name}` };
  }
}
