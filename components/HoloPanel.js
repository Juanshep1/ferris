"use client";

// The holotable: renders the active hologram on a canvas at 60fps.

import { useEffect, useRef } from "react";
import { initHolo, drawHolo } from "../lib/holograms";

export default function HoloPanel({ hologram }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  const startRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;

    const holo = hologram || {
      type: "text",
      title: "standing by",
      data: { lines: ["F E R R I S", "holotable ready", "ask me anything"] },
    };
    stateRef.current = initHolo(holo.type, holo.data || {}, w, h);
    startRef.current = performance.now();

    let raf;
    const loop = (now) => {
      drawHolo(ctx, stateRef.current, (now - startRef.current) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hologram]);

  return (
    <div className="holo-wrap">
      <div className="holo-frame">
        <span className="corner tl" /><span className="corner tr" />
        <span className="corner bl" /><span className="corner br" />
        <canvas ref={canvasRef} width={680} height={430} />
      </div>
      <div className="holo-title">
        {hologram?.title ? `◈ ${hologram.title}` : "◈ holotable idle"}
      </div>
    </div>
  );
}
