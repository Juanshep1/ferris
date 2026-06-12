"use client";

// The boot sequence overlay: types out startup lines, then fades away.

import { useEffect, useState } from "react";

const LINES = [
  "FERRIS v1.0 — personal assistant kernel",
  "linking HERMES core ............ ok",
  "loading VANTA language module .. ok",
  "loading HARBOR engine module ... ok",
  "calibrating holotable .......... ok",
  "waking Ferris .................. hi!",
];

export default function BootScreen({ onDone }) {
  const [shown, setShown] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (shown < LINES.length) {
      const t = setTimeout(() => setShown(shown + 1), 320);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      setFading(true);
      setTimeout(onDone, 600);
    }, 500);
    return () => clearTimeout(t);
  }, [shown, onDone]);

  return (
    <div className={`boot ${fading ? "fade" : ""}`}>
      <pre>
        {LINES.slice(0, shown).join("\n")}
        <span className="cursor">▋</span>
      </pre>
    </div>
  );
}
