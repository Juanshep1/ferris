// Bridge to the locally-installed Hermes Agent (github.com/NousResearch/hermes-agent).
// FERRIS shells out to `hermes -z` (one-shot mode) so the real self-improving
// agent — with its own tools, skills, and memory — answers, then FERRIS shapes
// the reply into its holographic format.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const LOCAL_BIN = join(homedir(), ".local", "bin");
const HERMES_BIN_DIR = join(homedir(), ".hermes", "bin");

function hermesBinary() {
  for (const c of [join(LOCAL_BIN, "hermes"), join(HERMES_BIN_DIR, "hermes")]) {
    if (existsSync(c)) return c;
  }
  return "hermes"; // hope it's on PATH
}

// Default to a tool-capable, large-context model on the user's OpenRouter
// (the Hermes agent requires >=64K context and tool support).
const DEFAULT_MODEL = "google/gemini-2.5-flash";

export async function askHermesAgent(prompt, model) {
  const bin = hermesBinary();
  const args = ["-z", prompt, "-m", model || DEFAULT_MODEL, "--provider", "openrouter", "--cli"];
  try {
    const { stdout } = await run(bin, args, {
      timeout: 150000,
      maxBuffer: 1 << 20,
      env: { ...process.env, PATH: `${LOCAL_BIN}:${HERMES_BIN_DIR}:${process.env.PATH || ""}` },
    });
    return { ok: true, text: (stdout || "").trim() };
  } catch (e) {
    if (e.code === "ENOENT") {
      return { ok: false, error: "Couldn't find the `hermes` command — is Hermes Agent installed? (~/.local/bin/hermes)" };
    }
    if (e.killed) {
      return { ok: false, error: "Hermes took too long (150s) — it may be loading a lot of skills/memory." };
    }
    const out = ((e.stdout || "") + (e.stderr || "")).trim();
    return { ok: false, error: out.slice(0, 500) || String(e.message || e) };
  }
}

export function hermesInstalled() {
  return existsSync(join(LOCAL_BIN, "hermes")) || existsSync(join(HERMES_BIN_DIR, "hermes"));
}
