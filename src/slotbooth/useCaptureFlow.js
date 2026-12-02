import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { flowReducer, initialFlow } from "./logic.js";
import { composeCard, cropImageToCanvas, exportCanvas, loadImage } from "./capture.js";

import {completeNativeCapture} from './nativeCaptureFlow.js';

const CANCELLED = Symbol("cancelled");

/**
 * idle → countdown (the AR engine counts down + flashes) → freeze → print (developing) → done.
 * `capture()` resolves with an image URL, or a native source in directReview mode.
 * Native sources can supply renderPrint for a display-only slot animation before review.
 */
export function useCaptureFlow({ capture, ar, seconds, caption, onCapture, onSound, renderPhoto, renderPrint, directReview=false, printMs = 4600, freezeMs = 1000 }) {
  const [flow, dispatch] = useReducer(flowReducer, initialFlow);
  const [frozen, setFrozen] = useState(null);
  const [photo, setPhoto] = useState(null);
  const token = useRef(0), live = useRef(false), sourceUrls=useRef(new Set());
  const releaseSources=()=>{sourceUrls.current.forEach(URL.revokeObjectURL);sourceUrls.current.clear();};
  useEffect(()=>()=>releaseSources(),[]);
  const cfg = useRef({}); cfg.current = { capture, ar, seconds, caption, onCapture, onSound, renderPhoto, renderPrint, freezeMs, printMs, directReview };

  const busy = flow.state !== "idle" && flow.state !== "done";

  const cancel = useCallback(() => { token.current++; live.current = false; dispatch({ type: "CANCEL" }); setFrozen(null); setPhoto(old=>{if(old?.url)URL.revokeObjectURL(old.url);return null;}); releaseSources(); }, []);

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
      const captured = await c.capture();
      if(c.directReview&&captured?.source){
        alive();dispatch({type:'CAPTURE'});c.onSound?.('shutter');
        await completeNativeCapture(captured,c,{wait,alive,onPhoto:setPhoto,onStage:type=>dispatch({type})});return;
      }
      const url=captured;
      if(url.startsWith('blob:'))sourceUrls.current.add(url);
      alive();
      dispatch({ type: "CAPTURE" }); c.onSound?.("shutter");
      if(!c.directReview)setFrozen(url);
      const capturedAt = Date.now();
      const img = await loadImage(url); alive();
      if(c.directReview){
        setFrozen(null);setPhoto({source:img,url,width:img.naturalWidth,height:img.naturalHeight,capturedAt});
        dispatch({type:'CAPTURED'});dispatch({type:'DONE'});return;
      }
      await wait(c.freezeMs);
      const rendered = c.renderPhoto ? await c.renderPhoto(img, capturedAt) : { canvas: await composeCard(cropImageToCanvas(img, c.ar), c.caption) };
      const { canvas: renderedCanvas, exportOptions, ...details } = rendered;
      const out = { ...await exportCanvas(renderedCanvas,exportOptions), ...details, capturedAt, source: c.renderPhoto ? img : undefined };
      if (token.current !== my) { URL.revokeObjectURL(out.url); throw CANCELLED; }
      setFrozen(null);
      setPhoto(old => { if (old?.url) URL.revokeObjectURL(old.url); return out; });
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
    setPhoto(old => { if (old?.url) URL.revokeObjectURL(old.url); return null; });
    releaseSources();
  }, []);
  return { flow, busy, frozen, photo, run, cancel, finish };
}
