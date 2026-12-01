// Pure logic: no DOM, so it's unit-testable under plain node.
export const ASPECTS = { "4:3": 4 / 3, "16:10": 16 / 10, "16:9": 16 / 9, "1:1": 1 };

/** Centered crop of a vw×vh source to aspect ratio `ar` (same result as object-fit: cover). */
export function cropRect(vw, vh, ar = 1) {
  let sw = vw, sh = vw / ar;
  if (sh > vh) { sh = vh; sw = vh * ar; }
  return { sx: (vw - sw) / 2, sy: (vh - sh) / 2, sw, sh };
}
export const outputSize = ar => (ar > 1 ? { w: 1920, h: Math.round(1920 / ar) } : { w: 1080, h: 1080 });
/** Polaroid card around a w×h photo. Proportions follow the reference mockup: even side/top border, thick bottom strip. */
export function cardSize(w, h) { const pad = Math.round(w * 0.065), cap = Math.round(w * (w / h > 1.2 ? 0.2 : 0.3)); return { pad, cap, W: w + pad * 2, H: h + pad + cap }; }
export const mirrorX = (x, size) => size - x;

// ---- capture state machine -------------------------------------------------
export const STATES = ["idle", "arming", "countdown", "capturing", "developing", "done"];
const T = {
  idle: { START: "arming" },
  arming: { TICK: "countdown", CANCEL: "idle" },
  countdown: { TICK: "countdown", CAPTURE: "capturing", CANCEL: "idle" },
  capturing: { CAPTURED: "developing", CANCEL: "idle" },
  developing: { DONE: "done", CANCEL: "idle" },
  done: { RESET: "idle", START: "arming" },
};
export const initialFlow = { state: "idle", count: 0 };
export function flowReducer(s, ev) {
  const next = T[s.state]?.[ev.type];
  if (!next) return s; // illegal transition: ignore
  switch (ev.type) {
    case "START": return { state: next, count: 0 };
    case "TICK": return { state: next, count: ev.count };
    case "CANCEL": case "RESET": return initialFlow;
    default: return { ...s, state: next };
  }
}
