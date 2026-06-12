// The FERRIS holotable: canvas renderers for Star Wars-style holograms.
// Every hologram is drawn in glowing cyan with flicker, scanlines, and a
// projector beam — initHolo() builds per-instance state, drawHolo() draws
// one frame at time t (seconds).

const CYAN = "#35e8ff";
const CYAN_SOFT = "rgba(53, 232, 255, 0.55)";
const CYAN_DIM = "rgba(53, 232, 255, 0.18)";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function initHolo(type, data = {}, w = 640, h = 420) {
  const rng = mulberry32(Date.now() & 0xffff);
  const s = { type, data, w, h, rng, particles: [] };

  if (type === "tornado") {
    const count = 380;
    for (let i = 0; i < count; i++) {
      s.particles.push({
        a: rng() * Math.PI * 2,            // angle
        y: rng(),                          // 0 bottom .. 1 top
        sp: 0.8 + rng() * 1.6,             // spin speed
        j: rng() * 2 - 1,                  // jitter
      });
    }
    for (let i = 0; i < 50; i++) {          // ground debris
      s.particles.push({ debris: true, a: rng() * Math.PI * 2, r: 30 + rng() * 90, sp: 0.5 + rng(), y: 0 });
    }
  }

  if (type === "storm") {
    for (let i = 0; i < 160; i++) {
      s.particles.push({ x: rng(), y: rng(), sp: 0.5 + rng() });
    }
    s.bolt = null;
    s.boltAt = 0;
  }

  if (type === "stars") {
    for (let i = 0; i < 260; i++) {
      s.particles.push({ x: rng() * 2 - 1, y: rng() * 2 - 1, z: rng() });
    }
  }

  if (type === "city") {
    let x = 0;
    while (x < 1) {
      const bw = 0.04 + rng() * 0.08;
      s.particles.push({ x, w: bw, h: 0.25 + rng() * 0.6, win: rng() });
      x += bw + 0.012;
    }
  }

  if (type === "chart") {
    const values = Array.isArray(data.values) && data.values.length ? data.values.slice(0, 8) : [3, 7, 5, 9, 6];
    const labels = Array.isArray(data.labels) ? data.labels.slice(0, values.length) : values.map((_, i) => "v" + (i + 1));
    s.values = values.map((v) => (typeof v === "number" && isFinite(v) ? v : 0));
    s.labels = labels.map(String);
    s.maxV = Math.max(...s.values, 1);
  }

  if (type === "text" || type === "code") {
    const lines = Array.isArray(data.lines) ? data.lines : ["FERRIS ONLINE"];
    s.lines = lines.slice(0, type === "code" ? 12 : 6).map(String);
  }

  if (type === "sketch") {
    s.ops = Array.isArray(data.ops) ? data.ops.slice(0, 140) : [];
  }

  return s;
}

// Freeform hologram: render an AI-authored list of drawing primitives in a
// 100x100 coordinate box. This lets Ferris draw literally anything.
// The whole figure slowly rotates in 3D (a horizontal spin around its center)
// like a real holo-projection.
function sketch(ctx, s, t) {
  const { w, h } = s;
  const sx = w / 100, sy = h / 100;
  const floatY = Math.sin(t * 1.1) * 3;          // gentle hover
  // 3D spin: fake perspective by scaling x around the centre by cos(angle),
  // with a subtle brightness fall-off on the "far" side.
  const ang = t * 0.6;
  const cos = Math.cos(ang);
  const persp = 0.32;                            // how deep the rotation looks
  const spin = (xv) => {
    const dx = (Number(xv) || 0) - 50;
    return 50 + dx * cos;                        // x compresses as it turns
  };
  const depth = (xv) => {
    const dx = (Number(xv) || 0) - 50;
    return (dx * Math.sin(ang)) / 50;            // -1 (near) .. 1 (far)
  };
  ctx.save();
  ctx.translate(0, floatY);
  for (const o of s.ops) {
    if (!o || typeof o !== "object") continue;
    const d = depth(o.x);
    const facing = 0.62 - d * 0.32;              // far side dimmer
    const a = Math.max(0.18, facing) * (0.78 + 0.22 * Math.abs(Math.sin(t * 2.2 + (Number(o.x) || 0) * 0.04)));
    const X = (v) => spin(v) * sx;
    const Y = (v) => (Number(v) || 0) * sy;
    const R = (v) => Math.max(0.5, (Number(v) || 0) * (sx + sy) / 2) * (0.6 + 0.4 * Math.abs(cos));
    switch (o.op) {
      case "line":
        line(ctx, X(o.x), Y(o.y), X(o.x2), Y(o.y2), a);
        break;
      case "circle":
        circle(ctx, X(o.x), Y(o.y), R(o.r), a);
        break;
      case "dot":
        dot(ctx, X(o.x), Y(o.y), R(o.r) || 1.6, a);
        break;
      case "ellipse": {
        const rx = Math.abs(Number(o.rx) || 0) * sx * Math.max(0.15, Math.abs(cos));
        ellipse(ctx, X(o.x), Y(o.y), rx, Math.abs((Number(o.ry) || 0) * sy), a);
        break;
      }
      case "arc":
        ctx.globalAlpha = a; ctx.strokeStyle = CYAN; ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(X(o.x), Y(o.y), R(o.r), ((o.start || 0) * Math.PI) / 180, ((o.end || 360) * Math.PI) / 180);
        ctx.stroke(); ctx.globalAlpha = 1;
        break;
      case "poly":
        if (Array.isArray(o.points) && o.points.length >= 4) {
          ctx.globalAlpha = a; ctx.strokeStyle = CYAN; ctx.lineWidth = 1.3;
          ctx.shadowColor = CYAN; ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.moveTo(X(o.points[0]), Y(o.points[1]));
          for (let i = 2; i + 1 < o.points.length; i += 2) ctx.lineTo(X(o.points[i]), Y(o.points[i + 1]));
          if (o.close) ctx.closePath();
          ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        }
        break;
      case "text":
        text(ctx, String(o.t ?? ""), X(o.x), Y(o.y), (Number(o.size) || 4) * sy, a, "center");
        break;
      default:
        break;
    }
  }
  ctx.restore();
}

/* ------------------------------ renderers ------------------------------ */

function tornado(ctx, s, t) {
  const { w, h } = s;
  const cx = w / 2, baseY = h * 0.82, topY = h * 0.16;
  const intensity = Math.min(5, Math.max(1, s.data.intensity || 3));
  const spin = 1.2 + intensity * 0.5;
  for (const p of s.particles) {
    if (p.debris) {
      const a = p.a + t * p.sp * spin;
      const x = cx + Math.cos(a) * p.r;
      const y = baseY + Math.sin(a) * p.r * 0.18;
      dot(ctx, x, y, 1.6, 0.5);
      continue;
    }
    const y = topY + (1 - p.y) * (baseY - topY);
    const prog = p.y;                            // 0 bottom, 1 top
    const radius = 14 + Math.pow(prog, 1.4) * (w * 0.26) + Math.sin(t * 2 + p.j * 6) * 4;
    const a = p.a + t * p.sp * spin + prog * 2.5;
    const x = cx + Math.cos(a) * radius + p.j * 5;
    const depth = (Math.sin(a) + 1) / 2;         // fake 3d: back dimmer
    dot(ctx, x, y, 1.2 + prog * 2.2, 0.25 + depth * 0.65);
  }
  // funnel core glow
  const g = ctx.createLinearGradient(0, topY, 0, baseY);
  g.addColorStop(0, "rgba(53,232,255,0.10)");
  g.addColorStop(1, "rgba(53,232,255,0.02)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.24, topY);
  ctx.quadraticCurveTo(cx - 8, h * 0.55, cx - 12, baseY);
  ctx.lineTo(cx + 12, baseY);
  ctx.quadraticCurveTo(cx + 8, h * 0.55, cx + w * 0.24, topY);
  ctx.closePath();
  ctx.fill();
}

function storm(ctx, s, t) {
  const { w, h, rng } = s;
  // cloud
  ctx.strokeStyle = CYAN_SOFT;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const cx = w * (0.25 + i * 0.085) + Math.sin(t * 0.7 + i) * 6;
    const cy = h * 0.22 + Math.cos(t * 0.9 + i * 2) * 5;
    circle(ctx, cx, cy, 24 + (i % 3) * 12, 0.5);
  }
  // rain
  for (const p of s.particles) {
    p.y += p.sp * 0.012;
    if (p.y > 1) { p.y = 0; p.x = s.rng(); }
    const x = w * (0.18 + p.x * 0.64), y = h * (0.3 + p.y * 0.5);
    line(ctx, x, y, x - 3, y + 11, 0.45);
  }
  // lightning
  if (s.data.lightning !== false && t - s.boltAt > 1.4 + rng() * 2) {
    s.boltAt = t;
    const seg = [];
    let x = w * (0.3 + rng() * 0.4), y = h * 0.28;
    while (y < h * 0.78) { seg.push([x, y]); x += (rng() - 0.5) * 46; y += 18 + rng() * 22; }
    s.bolt = seg;
  }
  if (s.bolt && t - s.boltAt < 0.22) {
    ctx.strokeStyle = "rgba(220, 255, 255, 0.95)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    s.bolt.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  } else if (t - s.boltAt > 0.3) s.bolt = null;
}

function globe(ctx, s, t) {
  const { w, h } = s;
  const cx = w / 2, cy = h * 0.46, R = Math.min(w, h) * 0.3;
  ctx.lineWidth = 1.2;
  circle(ctx, cx, cy, R, 0.85);
  for (let i = 1; i <= 3; i++) {                 // latitudes
    const ry = R * Math.sin((i / 4) * Math.PI / 2);
    const yy = R * Math.cos((i / 4) * Math.PI / 2);
    ellipse(ctx, cx, cy - yy, Math.sqrt(R * R - yy * yy), Math.sqrt(R * R - yy * yy) * 0.24, 0.4);
    ellipse(ctx, cx, cy + yy, Math.sqrt(R * R - yy * yy), Math.sqrt(R * R - yy * yy) * 0.24, 0.4);
  }
  ellipse(ctx, cx, cy, R, R * 0.24, 0.6);        // equator
  for (let m = 0; m < 4; m++) {                   // spinning meridians
    const phase = t * 0.6 + (m * Math.PI) / 4;
    ellipse(ctx, cx, cy, Math.abs(Math.sin(phase)) * R, R, 0.30 + 0.25 * Math.abs(Math.cos(phase)));
  }
  // orbiting marker
  const ma = t * 0.9;
  dot(ctx, cx + Math.cos(ma) * R * 1.18, cy + Math.sin(ma) * R * 0.32, 2.6, 0.9);
}

function city(ctx, s, t) {
  const { w, h } = s;
  const base = h * 0.78;
  ctx.lineWidth = 1.2;
  for (const b of s.particles) {
    const x = w * (0.08 + b.x * 0.84), bw = w * b.w * 0.84, bh = (h * 0.5) * b.h;
    ctx.strokeStyle = CYAN_SOFT;
    ctx.strokeRect(x, base - bh, bw, bh);
    const rows = Math.floor(bh / 14), cols = Math.max(1, Math.floor(bw / 12));
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++)
        if ((Math.sin(b.win * 97 + r * 13 + c * 7) + 1) / 2 > 0.55)
          dot(ctx, x + 6 + c * 12, base - bh + 8 + r * 14, 1.1, 0.5);
  }
  line(ctx, w * 0.06, base, w * 0.94, base, 0.8);
  // radar sweep
  const sx = w * (0.06 + ((t * 0.12) % 1) * 0.88);
  const g = ctx.createLinearGradient(sx - 40, 0, sx, 0);
  g.addColorStop(0, "rgba(53,232,255,0)");
  g.addColorStop(1, "rgba(53,232,255,0.12)");
  ctx.fillStyle = g;
  ctx.fillRect(sx - 40, h * 0.2, 40, base - h * 0.2);
}

function stars(ctx, s, t) {
  const { w, h } = s;
  const cx = w / 2, cy = h * 0.45;
  const speed = s.data.warp ? 0.9 : 0.25;
  for (const p of s.particles) {
    p.z -= speed * 0.016;
    if (p.z <= 0.02) { p.z = 1; p.x = s.rng() * 2 - 1; p.y = s.rng() * 2 - 1; }
    const px = cx + (p.x / p.z) * w * 0.28;
    const py = cy + (p.y / p.z) * h * 0.28;
    if (px < 0 || px > w || py < 0 || py > h) continue;
    if (s.data.warp) {
      const px2 = cx + (p.x / (p.z + 0.06)) * w * 0.28;
      const py2 = cy + (p.y / (p.z + 0.06)) * h * 0.28;
      line(ctx, px, py, px2, py2, (1 - p.z) * 0.9);
    } else {
      dot(ctx, px, py, (1 - p.z) * 2.4 + 0.4, 1 - p.z * 0.7);
    }
  }
}

function chart(ctx, s, t) {
  const { w, h } = s;
  const left = w * 0.14, right = w * 0.9, top = h * 0.18, bottom = h * 0.74;
  const ease = Math.min(1, t / 1.2);
  const grow = 1 - Math.pow(1 - ease, 3);
  line(ctx, left, bottom, right, bottom, 0.8);
  line(ctx, left, top, left, bottom, 0.8);
  const n = s.values.length;
  const bw = (right - left) / n * 0.55;
  s.values.forEach((v, i) => {
    const x = left + ((i + 0.5) / n) * (right - left) - bw / 2;
    const bh = ((v / s.maxV) * (bottom - top)) * grow;
    const g = ctx.createLinearGradient(0, bottom - bh, 0, bottom);
    g.addColorStop(0, "rgba(53,232,255,0.65)");
    g.addColorStop(1, "rgba(53,232,255,0.12)");
    ctx.fillStyle = g;
    ctx.fillRect(x, bottom - bh, bw, bh);
    ctx.strokeStyle = CYAN_SOFT;
    ctx.strokeRect(x, bottom - bh, bw, bh);
    text(ctx, String(s.labels[i] ?? ""), x + bw / 2, bottom + 16, 10, 0.8, "center");
    text(ctx, String(Math.round(v * 10) / 10), x + bw / 2, bottom - bh - 7, 10, 0.95, "center");
  });
}

function cube(ctx, s, t) {
  const { w, h } = s;
  const cx = w / 2, cy = h * 0.45, R = Math.min(w, h) * 0.22;
  const verts = [];
  for (let i = 0; i < 8; i++) {
    let x = (i & 1 ? 1 : -1), y = (i & 2 ? 1 : -1), z = (i & 4 ? 1 : -1);
    const a = t * 0.8, b = t * 0.5;
    let x1 = x * Math.cos(a) - z * Math.sin(a), z1 = x * Math.sin(a) + z * Math.cos(a);
    let y1 = y * Math.cos(b) - z1 * Math.sin(b); z1 = y * Math.sin(b) + z1 * Math.cos(b);
    const p = 2.6 / (z1 + 3.6);
    verts.push([cx + x1 * R * p, cy + y1 * R * p, z1]);
  }
  const edges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  for (const [a, b] of edges) {
    const depth = (verts[a][2] + verts[b][2]) / 2;
    line(ctx, verts[a][0], verts[a][1], verts[b][0], verts[b][1], 0.35 + (depth + 1) * 0.3);
  }
  for (const v of verts) dot(ctx, v[0], v[1], 2, 0.9);
}

function textHolo(ctx, s, t) {
  const { w, h } = s;
  const shown = Math.floor(t * 22);              // typewriter
  let used = 0;
  s.lines.forEach((ln, i) => {
    const take = Math.max(0, Math.min(ln.length, shown - used));
    used += ln.length;
    const glitch = Math.sin(t * 31 + i * 7) > 0.985 ? (Math.random() * 6 - 3) : 0;
    text(ctx, ln.slice(0, take), w / 2 + glitch, h * 0.3 + i * 34, 19, 0.95, "center");
  });
}

function codeHolo(ctx, s, t) {
  const { w, h } = s;
  const startY = h * 0.18, lh = Math.min(26, (h * 0.62) / Math.max(1, s.lines.length));
  const scan = (t * 0.6) % (s.lines.length + 2);
  s.lines.forEach((ln, i) => {
    const y = startY + i * lh;
    text(ctx, String(i + 1).padStart(2, " "), w * 0.1, y, 11, 0.35, "left");
    text(ctx, ln.slice(0, 60), w * 0.16, y, 13, i < scan ? 0.95 : 0.4, "left", true);
  });
  // scan highlight
  const sy = startY + (scan - 1) * lh - lh * 0.7;
  if (sy > startY - lh && sy < startY + s.lines.length * lh) {
    ctx.fillStyle = "rgba(53,232,255,0.08)";
    ctx.fillRect(w * 0.08, sy, w * 0.84, lh);
  }
}

/* ------------------------------ primitives ------------------------------ */

function dot(ctx, x, y, r, a) {
  ctx.globalAlpha = a;
  ctx.fillStyle = CYAN;
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function line(ctx, x1, y1, x2, y2, a) {
  ctx.globalAlpha = a;
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function circle(ctx, x, y, r, a) {
  ctx.globalAlpha = a;
  ctx.strokeStyle = CYAN;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function ellipse(ctx, x, y, rx, ry, a) {
  if (rx <= 0.5 || ry <= 0.5) return;
  ctx.globalAlpha = a;
  ctx.strokeStyle = CYAN;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function text(ctx, str, x, y, size, a, align = "center", mono = true) {
  ctx.globalAlpha = a;
  ctx.fillStyle = CYAN;
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 10;
  ctx.font = `${size}px ${mono ? "ui-monospace, Menlo, monospace" : "sans-serif"}`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

/* ------------------------------ frame loop ------------------------------ */

const RENDER = {
  tornado, storm, globe, city, stars, chart, cube, sketch,
  text: textHolo, code: codeHolo,
};

export function drawHolo(ctx, s, t) {
  const { w, h } = s;
  ctx.clearRect(0, 0, w, h);

  // projector light cone
  const coneTop = h * 0.1, baseY = h * 0.88;
  const cone = ctx.createLinearGradient(0, baseY, 0, coneTop);
  cone.addColorStop(0, "rgba(53,232,255,0.10)");
  cone.addColorStop(1, "rgba(53,232,255,0.012)");
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 26, baseY);
  ctx.lineTo(w * 0.08, coneTop);
  ctx.lineTo(w * 0.92, coneTop);
  ctx.lineTo(w / 2 + 26, baseY);
  ctx.closePath();
  ctx.fill();

  // hologram flicker
  const flicker = 0.86 + 0.1 * Math.sin(t * 43) + 0.04 * Math.sin(t * 173);
  ctx.save();
  ctx.globalAlpha = Math.max(0.55, flicker);
  (RENDER[s.type] || cube)(ctx, s, t);
  ctx.restore();

  // scanlines
  ctx.globalAlpha = 0.13;
  ctx.fillStyle = "#000";
  for (let y = (t * 26) % 4; y < h; y += 4) ctx.fillRect(0, y, w, 1.4);
  ctx.globalAlpha = 1;

  // projector emitter
  ctx.fillStyle = CYAN_DIM;
  ctx.beginPath();
  ctx.ellipse(w / 2, baseY + 6, 56, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = CYAN_SOFT;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(w / 2, baseY + 6, 34, 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  dot(ctx, w / 2, baseY + 6, 3, 0.9 + 0.1 * Math.sin(t * 6));
}
