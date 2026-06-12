"use client";

// Ferris — the mascot. A floating little holo-bot drawn in SVG.
// Moods change his face; his eyes follow your cursor; he blinks; when he's
// talking his mouth animates.

import { useEffect, useState } from "react";

const MOOD_COLORS = {
  happy: "#35e8ff",
  excited: "#7df9c6",
  thinking: "#b388ff",
  alert: "#ffb347",
  sleepy: "#7a8aa8",
};

export default function Mascot({ mood = "happy", talking = false }) {
  const [eye, setEye] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    const onMove = (e) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      setEye({ x: nx * 4.5, y: ny * 3 });
    };
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  useEffect(() => {
    let alive = true;
    const loop = () => {
      if (!alive) return;
      setTimeout(() => {
        if (!alive) return;
        setBlink(true);
        setTimeout(() => { if (alive) { setBlink(false); loop(); } }, 130);
      }, 2200 + Math.random() * 2600);
    };
    loop();
    return () => { alive = false; };
  }, []);

  const c = MOOD_COLORS[mood] || MOOD_COLORS.happy;
  const eyeH = blink || mood === "sleepy" ? 2.5 : mood === "excited" ? 13 : 11;
  const browTilt = mood === "alert" ? -4 : mood === "thinking" ? -2 : 0;

  return (
    <div className={`mascot mood-${mood}`}>
      <svg viewBox="0 0 200 220" width="100%" height="100%" aria-label="Ferris">
        {/* antenna */}
        <line x1="100" y1="38" x2="100" y2="16" stroke={c} strokeWidth="3" opacity="0.8" />
        <circle className="antenna-tip" cx="100" cy="12" r="6" fill={c} />

        {/* body glow */}
        <ellipse cx="100" cy="105" rx="72" ry="68" fill={c} opacity="0.07" />

        {/* head/body */}
        <rect x="38" y="42" width="124" height="118" rx="56" fill="#0d1220"
              stroke={c} strokeWidth="3" />
        {/* face screen */}
        <rect x="54" y="62" width="92" height="72" rx="34" fill="#070b14"
              stroke={c} strokeWidth="1.6" opacity="0.9" />

        {/* eyes */}
        <g transform={`translate(${eye.x} ${eye.y})`}>
          <rect x={73} y={88 - eyeH / 2} width="11" height={eyeH} rx="5" fill={c}
                transform={`rotate(${browTilt} 78 88)`} />
          <rect x={116} y={88 - eyeH / 2} width="11" height={eyeH} rx="5" fill={c}
                transform={`rotate(${-browTilt} 122 88)`} />
        </g>

        {/* mouth */}
        {talking ? (
          <g className="mouth-talk" fill={c}>
            <rect x="88" y="112" width="5" height="9" rx="2" />
            <rect x="97" y="109" width="5" height="14" rx="2" />
            <rect x="106" y="112" width="5" height="9" rx="2" />
          </g>
        ) : mood === "happy" || mood === "excited" ? (
          <path d="M86 112 Q100 124 114 112" stroke={c} strokeWidth="4"
                fill="none" strokeLinecap="round" />
        ) : mood === "alert" ? (
          <circle cx="100" cy="115" r="6" stroke={c} strokeWidth="3.5" fill="none" />
        ) : (
          <line x1="89" y1="115" x2="111" y2="115" stroke={c} strokeWidth="4"
                strokeLinecap="round" />
        )}

        {/* side fins */}
        <rect x="22" y="86" width="14" height="34" rx="7" fill="#0d1220" stroke={c} strokeWidth="2.5" />
        <rect x="164" y="86" width="14" height="34" rx="7" fill="#0d1220" stroke={c} strokeWidth="2.5" />

        {/* hover ring under him */}
        <ellipse className="hover-ring" cx="100" cy="196" rx="46" ry="8"
                 fill="none" stroke={c} strokeWidth="2" opacity="0.4" />
        <ellipse cx="100" cy="196" rx="24" ry="4" fill={c} opacity="0.15" />
      </svg>
    </div>
  );
}
