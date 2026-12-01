import { useCallback, useReducer, useRef, useState } from "react";
import { flowReducer, initialFlow } from "./logic.js";
import { composeCard, cropImageToCanvas, exportCanvas, loadImage } from "./capture.js";

const CANCELLED = Symbol("cancelled");

/**
 * idle → countdown (the AR engine counts down + flashes) → freeze → print (developing) → done.
 * `capture()` must resolve with the AR frame as an image URL.
 */
export function useCaptureFlow({ capture, ar, seconds, caption, onCapture, onSound, renderPhoto, printMs = 4600, freezeMs = 1000 }) {
  const [flow, dispatch] = useReducer(flowReducer, initialFlow);
  const [frozen, setFrozen] = useState(null);
  const [photo, setPhoto] = useState(null);
  const token = useRef(0), live = useRef(false);
  const cfg = useRef({}); cfg.current = { capture, ar, seconds, caption, onCapture, onSound, renderPhoto, freezeMs };

  const busy = flow.state !== "idle" && flow.state !== "done";

  const cancel = useCallback(() => { token.current++; live.current = false; dispatch({ type: "CANCEL" }); setFrozen(null); }, []);

  const run = useCallback(async () => {
    if (live.current) return;
    live.current = true;
    const my = ++token.current;
    const wait = ms => new Promise((res, rej) => setTimeout(() => (token.current === my ? res() : rej(CANCELLED)), ms));
    const alive = () => { if (token.current !== my) throw CANCELLED; };
    const c = cfg.current;
    try {
      dispatch({ type: "START" });
      dispatch({ type: "TICK", count: c.seconds }); c.onSound?.("tick");
      const url = await c.capture(); alive();
      dispatch({ type: "CAPTURE" }); c.onSound?.("shutter");
      setFrozen(url);
      const capturedAt = Date.now();
      const img = await loadImage(url); alive();
      await wait(c.freezeMs);
      const rendered = c.renderPhoto ? await c.renderPhoto(img, capturedAt) : { canvas: await composeCard(cropImageToCanvas(img, c.ar), c.caption) };
      const { canvas: renderedCanvas, exportOptions, ...details } = rendered;
      const out = { ...await exportCanvas(renderedCanvas,exportOptions), ...details, capturedAt, source: c.renderPhoto ? img : undefined };
      if (token.current !== my) { URL.revokeObjectURL(out.url); throw CANCELLED; }
      setFrozen(null);
      setPhoto(old => { if (old) URL.revokeObjectURL(old.url); return out; });
      dispatch({ type: "CAPTURED" }); c.onSound?.("print");
      c.onCapture?.(out);
      await wait(printMs);
      dispatch({ type: "DONE" });
    } catch (e) { if (e !== CANCELLED) { console.error(e); cancel(); } }
    finally { if (token.current === my) live.current = false; }
  }, [cancel, printMs]);

  /** Close the result and go back to the live preview. */
  const finish = useCallback(() => {
    live.current = false; token.current++;
    dispatch({ type: "RESET" });
    setPhoto(old => { if (old) URL.revokeObjectURL(old.url); return null; });
  }, []);
  return { flow, busy, frozen, photo, run, cancel, finish };
}
