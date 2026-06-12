"use client";

import { useEffect, useRef, useState } from "react";
import Mascot from "../components/Mascot";
import HoloPanel from "../components/HoloPanel";
import BootScreen from "../components/BootScreen";

const AGENT_PROVIDERS = {
  openrouter: { label: "OpenRouter", model: "google/gemini-2.5-flash", url: "openrouter.ai/keys", keyLabel: "OpenRouter key" },
  "ollama-cloud": { label: "Ollama Cloud", model: "gpt-oss:120b", url: "ollama.com/settings", keyLabel: "Ollama Cloud key" },
  nvidia: { label: "NVIDIA NIM", model: "nvidia/llama-3.3-nemotron-super-49b-v1.5", url: "build.nvidia.com", keyLabel: "NVIDIA key" },
};

const CHIPS = [
  "There's a tornado near my city!",
  "Show me the stars at warp speed",
  "Teach me some Vanta",
  "How do I ship an app with Harbor?",
  "Chart my week: 4, 7, 2, 9, 5 hours of coding",
];

export default function Home() {
  const [booted, setBooted] = useState(false);
  const [messages, setMessages] = useState([]);     // {role, content}
  const [log, setLog] = useState([]);               // display log
  const [mood, setMood] = useState("happy");
  const [talking, setTalking] = useState(false);
  const [hologram, setHologram] = useState(null);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("nousresearch/hermes-3-llama-3.1-405b:free");
  const [backend, setBackend] = useState("direct");       // "direct" | "agent"
  const [agentProvider, setAgentProvider] = useState("openrouter");
  const [agentKey, setAgentKey] = useState("");
  const [agentModel, setAgentModel] = useState("google/gemini-2.5-flash");
  const [voiceOut, setVoiceOut] = useState(true);
  const [listening, setListening] = useState(false);
  const [clock, setClock] = useState("");
  const logRef = useRef(null);
  const recogRef = useRef(null);

  useEffect(() => {
    setApiKey(localStorage.getItem("ferris-key") || "");
    setModel(localStorage.getItem("ferris-model") || "nousresearch/hermes-3-llama-3.1-405b:free");
    setBackend(localStorage.getItem("ferris-backend") || "direct");
    setAgentProvider(localStorage.getItem("ferris-agent-provider") || "openrouter");
    setAgentKey(localStorage.getItem("ferris-agent-key") || "");
    setAgentModel(localStorage.getItem("ferris-agent-model") || "google/gemini-2.5-flash");
    setVoiceOut(localStorage.getItem("ferris-voice") !== "off");
    const tick = () => setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);

  function speak(text) {
    if (!voiceOut || typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.slice(0, 400));
    u.rate = 1.05;
    u.pitch = 1.25;
    u.onstart = () => setTalking(true);
    u.onend = () => setTalking(false);
    speechSynthesis.speak(u);
  }

  async function send(textArg) {
    const text = (textArg ?? input).trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    setMood("thinking");
    setLog((l) => [...l, { who: "you", text }]);
    const nextMessages = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    try {
      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages,
          backend,
          apiKey,
          model: backend === "agent" ? agentModel : model,
          provider: agentProvider,
          agentApiKey: agentKey,
        }),
      });
      const data = await resp.json();
      const say = data.say || "…";
      if (data.steps?.length) setLog((l) => [...l, { who: "act", text: "⚙ " + data.steps.join(" · ") }]);
      setLog((l) => [...l, { who: "ferris", text: say }]);
      setMessages((m) => [...m, { role: "assistant", content: data.raw || JSON.stringify(data) }]);
      setMood(data.mood || "happy");
      if (data.hologram) setHologram({ ...data.hologram, _k: Date.now() });
      speak(say);
    } catch (err) {
      setLog((l) => [...l, { who: "ferris", text: "Connection glitch: " + err.message }]);
      setMood("alert");
    }
    setBusy(false);
  }

  function toggleMic() {
    const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) { setLog((l) => [...l, { who: "ferris", text: "This browser doesn't support voice input — try Chrome or Edge." }]); return; }
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }
    const r = new SR();
    recogRef.current = r;
    r.lang = "en-US";
    r.interimResults = false;
    r.onresult = (e) => {
      const text = e.results[0][0].transcript;
      setListening(false);
      send(text);
    };
    r.onerror = () => setListening(false);
    r.onend = () => setListening(false);
    setListening(true);
    setMood("excited");
    r.start();
  }

  function saveSettings() {
    localStorage.setItem("ferris-key", apiKey);
    localStorage.setItem("ferris-model", model);
    localStorage.setItem("ferris-backend", backend);
    localStorage.setItem("ferris-agent-provider", agentProvider);
    localStorage.setItem("ferris-agent-key", agentKey);
    localStorage.setItem("ferris-agent-model", agentModel);
    localStorage.setItem("ferris-voice", voiceOut ? "on" : "off");
    setSettingsOpen(false);
  }

  if (!booted) return <BootScreen onDone={() => setBooted(true)} />;

  return (
    <main className="dash">
      <header className="dash-head">
        <div className="logo">F E R R I S</div>
        <div className="head-meta">
          <span className="clock">{clock}</span>
          <span className={`pill ${backend === "agent" || apiKey ? "ok" : ""}`}>
            {backend === "agent" ? "HERMES AGENT" : apiKey ? "HERMES LINKED" : "NO KEY"}
          </span>
          <button className="ghost" onClick={() => setSettingsOpen(true)}>⚙</button>
        </div>
      </header>

      <div className="dash-grid">
        <section className="left">
          <div className="mascot-card">
            <Mascot mood={mood} talking={talking || busy} />
            <div className="mascot-status">
              <b>Ferris</b>
              <span>{busy ? "thinking…" : listening ? "listening…" : `feeling ${mood}`}</span>
            </div>
          </div>
          <div className="sys-card">
            <div className="sys-title">CORE SYSTEMS</div>
            <Sys label="HERMES UPLINK" on={!!apiKey} />
            <Sys label="VANTA MODULE" on />
            <Sys label="HARBOR MODULE" on />
            <Sys label="HOLOTABLE" on />
            <Sys label="VOICE" on={voiceOut} />
          </div>
        </section>

        <section className="center">
          <HoloPanel hologram={hologram} />
          <div className="chips">
            {CHIPS.map((c) => (
              <button key={c} className="chip" onClick={() => send(c)}>{c}</button>
            ))}
          </div>
        </section>

        <section className="right">
          <div className="log" ref={logRef}>
            {log.length === 0 && (
              <div className="log-empty">
                Say hi to Ferris — type below or tap the mic.<br /><br />
                Mention a <b>tornado</b>, ask for a <b>chart</b>, or ask him to
                write some <b>Vanta</b>.
              </div>
            )}
            {log.map((m, i) =>
              m.who === "act" ? (
                <div key={i} className="act-line">{m.text}</div>
              ) : (
                <div key={i} className={`bubble ${m.who}`}>
                  {m.who === "ferris" && <span className="tag">FERRIS</span>}
                  {m.text}
                </div>
              )
            )}
          </div>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <button type="button" className={`mic ${listening ? "live" : ""}`} onClick={toggleMic} title="Talk to Ferris">
              {listening ? "●" : "🎙"}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={busy ? "Ferris is thinking…" : "Ask Ferris anything…"}
              disabled={busy}
            />
            <button className="send" disabled={busy || !input.trim()}>Send</button>
          </form>
        </section>
      </div>

      {settingsOpen && (
        <div className="modal-back" onClick={(e) => e.target.classList.contains("modal-back") && setSettingsOpen(false)}>
          <div className="modal">
            <h2>Ferris settings</h2>
            <label>Brain
              <select value={backend} onChange={(e) => setBackend(e.target.value)}>
                <option value="direct">Direct — call a model via OpenRouter</option>
                <option value="agent">Local Hermes Agent — the real installed agent</option>
              </select>
            </label>

            {backend === "agent" ? (
              <>
                <label>Provider
                  <select value={agentProvider} onChange={(e) => { const p = e.target.value; setAgentProvider(p); setAgentModel(AGENT_PROVIDERS[p].model); }}>
                    <option value="openrouter">OpenRouter</option>
                    <option value="ollama-cloud">Ollama Cloud</option>
                    <option value="nvidia">NVIDIA NIM</option>
                  </select>
                </label>
                <label>{AGENT_PROVIDERS[agentProvider].keyLabel}
                  <input type="password" value={agentKey} onChange={(e) => setAgentKey(e.target.value)} placeholder={"key from " + AGENT_PROVIDERS[agentProvider].url} />
                </label>
                <label>Agent model (needs tool support + 64K context)
                  <input value={agentModel} onChange={(e) => setAgentModel(e.target.value)} placeholder={AGENT_PROVIDERS[agentProvider].model} />
                </label>
                <p className="note">Ferris runs your locally-installed <b>Hermes Agent</b> (`hermes -z`) through <b>{AGENT_PROVIDERS[agentProvider].label}</b>, passing this key to the agent. Leave the key blank to use whatever Hermes already has stored. Replies take longer (the agent loads its context each turn).</p>
              </>
            ) : (
              <>
                <label>OpenRouter API key
                  <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-or-…  (openrouter.ai/keys)" />
                </label>
                <label>Model
                  <select value={model} onChange={(e) => setModel(e.target.value)}>
                    <option value="nousresearch/hermes-3-llama-3.1-405b:free">Hermes 3 405B — FREE</option>
                    <option value="nousresearch/hermes-4-70b">Hermes 4 70B</option>
                    <option value="nousresearch/hermes-4-405b">Hermes 4 405B</option>
                    <option value="nousresearch/hermes-3-llama-3.1-70b">Hermes 3 70B</option>
                  </select>
                </label>
                <p className="note">Your key stays in this browser and is only used to call OpenRouter.</p>
              </>
            )}

            <label className="row">
              <input type="checkbox" checked={voiceOut} onChange={(e) => setVoiceOut(e.target.checked)} />
              Ferris speaks out loud
            </label>
            <div className="actions">
              <button className="send" onClick={saveSettings}>Save</button>
              <button className="ghost" onClick={() => setSettingsOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Sys({ label, on }) {
  return (
    <div className="sys-row">
      <span className={`led ${on ? "on" : ""}`} />
      <span>{label}</span>
      <span className="sys-state">{on ? "ONLINE" : "OFF"}</span>
    </div>
  );
}
