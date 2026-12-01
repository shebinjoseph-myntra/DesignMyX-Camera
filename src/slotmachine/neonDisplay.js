export const PATTERNS = [
  { id: "orbit", label: "Orbit", color: "#f13ab1" },
  { id: "wave", label: "Wave", color: "#fd913c" },
  { id: "grid", label: "Grid", color: "#f896d0" },
];

/** A self-contained OLED texture, separate from the camera and its capture canvas. */
export function createNeonDisplay({ reduced = false } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext("2d");
  let pattern = "orbit", last = -1;
  const draw = time => {
    const t = reduced ? 1.5 : time;
    if (reduced && last === pattern) return;
    last = pattern;
    const W = canvas.width, C = W / 2;
    ctx.fillStyle = "#140c12"; ctx.fillRect(0, 0, W, W);
    const color = PATTERNS.find(p => p.id === pattern).color;
    const glow = ctx.createRadialGradient(C, C, 0, C, C, C);
    glow.addColorStop(0, pattern === "grid" ? "#351b2b" : "#281521");
    glow.addColorStop(1, "#140c12"); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, W);
    ctx.save(); ctx.strokeStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 12; ctx.lineWidth = 2;
    if (pattern === "orbit") {
      ctx.translate(C, C - 5); ctx.rotate(t * 0.16);
      for (let i = 0; i < 12; i++) {
        ctx.save(); ctx.rotate(i * Math.PI / 12);
        ctx.globalAlpha = 0.35 + i / 20; ctx.beginPath();
        ctx.ellipse(0, 0, 124, 40 + Math.sin(t * 0.7) * 12, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      ctx.fillStyle = "#ffe0ed"; ctx.beginPath(); ctx.arc(Math.cos(t) * 122, Math.sin(t) * 68, 5, 0, Math.PI * 2); ctx.fill();
    } else if (pattern === "wave") {
      for (let j = 0; j < 18; j++) {
        ctx.beginPath(); ctx.globalAlpha = 0.3 + (j / 18) * 0.65;
        ctx.strokeStyle = j % 3 === 0 ? "#ffe2cb" : color;
        for (let x = 24; x <= 360; x += 3) {
          const envelope = Math.sin((x - 24) / 336 * Math.PI);
          const y = 85 + j * 12 + Math.sin(x * 0.019 - t * 1.2 + j * 0.2) * 48 * envelope;
          if (x === 24) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else {
      const horizon = 130;
      ctx.save(); ctx.beginPath(); ctx.rect(20, 30, 344, 306); ctx.clip();
      for (let i = -9; i <= 9; i++) {
        ctx.beginPath(); ctx.moveTo(C + i * 7, horizon); ctx.lineTo(C + i * 75, 340); ctx.stroke();
      }
      for (let j = 0; j < 14; j++) {
        const p = ((j / 14 + t * 0.08) % 1) ** 2;
        const y = horizon + p * 215; ctx.globalAlpha = 0.25 + p * 0.75;
        ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(364, y); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = "#ffbddf"; ctx.beginPath(); ctx.arc(C, 110, 44, Math.PI, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    // Fine scanlines are baked into the tiny screen rather than into the whole scene.
    ctx.fillStyle = "rgba(0,0,0,.16)";
    for (let y = 0; y < W; y += 4) ctx.fillRect(0, y, W, 1);
    ctx.font = "500 14px ui-monospace, monospace"; ctx.textAlign = "left"; ctx.fillStyle = "#c7a9bc";
    ctx.fillText("MYX / " + pattern.toUpperCase(), 20, 365);
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(357, 360, 3, 0, Math.PI * 2); ctx.fill();
  };
  draw(0);
  return { canvas, draw, setPattern(id) { if (PATTERNS.some(p => p.id === id)) pattern = id; } };
}
