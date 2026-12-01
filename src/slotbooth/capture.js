import { cardSize, cropRect } from "./logic.js";

const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const toBlob = (canvas, type = "image/jpeg", q = 0.97) => new Promise(res => canvas.toBlob(res, type, q));
export const loadImage = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

/** Center-crop an already-composited AR frame to the chosen shape (16:9 or 1:1), keeping native resolution. */
export function cropImageToCanvas(img, ar) {
  const { sx, sy, sw, sh } = cropRect(img.naturalWidth, img.naturalHeight, ar);
  const c = mk(Math.round(sw), Math.round(sh));
  c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

/**
 * Instant-photo card, drawn big (≥ 2400px wide) so it stays sharp on the 3D print and in saved files:
 * warm paper with fine grain, soft-edged photo window, and a handwritten caption (Caveat).
 */
export async function composeCard(photo, caption = "") {
  try { await document.fonts.load('600 100px Caveat', caption || "A"); } catch {}
  const { pad, cap, W, H } = cardSize(photo.width, photo.height);
  const k = Math.max(1, (photo.width > photo.height ? 2400 : 1800) / W);
  const CW = Math.round(W * k), CH = Math.round(H * k), P = pad * k, capK = cap * k;
  const c = mk(CW, CH), ctx = c.getContext("2d");
  // paper: light from the top-left, a touch darker bottom-right
  const g = ctx.createLinearGradient(0, 0, CW, CH); g.addColorStop(0, "#f8f6f0"); g.addColorStop(1, "#ebe8df");
  ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);
  // cloudy fibres + fine grain + specks (cold-press paper)
  for (let i = 0; i < 380; i++) { const x = Math.random() * CW, y = Math.random() * CH, r = (40 + Math.random() * 160) * k; const rg = ctx.createRadialGradient(x, y, 0, x, y, r); const dark = Math.random() < 0.5; rg.addColorStop(0, dark ? "rgba(120,110,90,.035)" : "rgba(255,255,255,.05)"); rg.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  const img = ctx.getImageData(0, 0, CW, CH), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 9; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9; }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = "rgba(90,80,60,.35)"; for (let i = 0; i < 260; i++) { const s = (0.6 + Math.random() * 1.4) * k; ctx.fillRect(Math.random() * CW, Math.random() * CH, s, s); }
  // soft shadow under the photo window, then the photo itself
  const pw = photo.width * k, ph = photo.height * k;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.28)"; ctx.shadowBlur = 5 * k; ctx.shadowOffsetY = 1.5 * k; ctx.fillStyle = "#000"; ctx.fillRect(P, P, pw, ph); ctx.restore();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  // webcam frames come out flat: a gentle punch (contrast, colour, a touch of light) so the print isn't dull. (ctx.filter is ignored where unsupported.)
  ctx.save(); ctx.filter = "contrast(1.12) saturate(1.22) brightness(1.05)"; ctx.drawImage(photo, P, P, pw, ph); ctx.restore();
  const gl = ctx.createLinearGradient(P, P, P + pw, P + ph); gl.addColorStop(0, "rgba(255,255,255,.04)"); gl.addColorStop(0.45, "rgba(255,255,255,0)"); gl.addColorStop(1, "rgba(0,0,0,.06)");
  ctx.fillStyle = gl; ctx.fillRect(P, P, pw, ph);
  ctx.strokeStyle = "rgba(0,0,0,.22)"; ctx.lineWidth = 1.5 * k; ctx.strokeRect(P, P, pw, ph);
  // handwritten caption, slightly slanted, like a marker on the bottom strip
  const text = caption || "Photo Booth", baseY = P + ph + capK * 0.55;
  let fs = capK * 0.46; const ff = s => `600 ${s}px Caveat, "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive`;
  ctx.font = ff(fs); const maxW = CW * 0.84; const tw = ctx.measureText(text).width; if (tw > maxW) { fs *= maxW / tw; ctx.font = ff(fs); }
  ctx.save(); ctx.translate(CW / 2, baseY); ctx.rotate(-0.028); ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(38,38,44,.92)"; ctx.fillText(text, 0, 0);
  const date = new Date().toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  ctx.font = `500 ${fs * 0.5}px Caveat, "Bradley Hand", cursive`; ctx.fillStyle = "rgba(70,70,78,.75)"; ctx.fillText(date, 0, fs * 0.72);
  ctx.restore();
  return c;
}

export async function exportCanvas(canvas, {type="image/jpeg",quality=.97}={}) {
  const blob = await toBlob(canvas,type,quality), url = URL.createObjectURL(blob);
  return { blob, url, width: canvas.width, height: canvas.height, canvas };
}
