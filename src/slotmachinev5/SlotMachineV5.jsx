import {TIMER_OPTIONS} from "../slotmachine/shared/scenePreferences.js";
import {loadCaptionFont} from "../slotmachine/shared/polaroidCaption.js";
import {lightweightRibbonsEnabled} from "../engine/ribbonPreview.js";
import {devicePerformance} from "../engine/livePerformance.js";
import {validTimer,validPlacement} from "../slotmachine/shared/scenePreferences.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ARStage from "../slotbooth/ARStage.jsx";
import { CAMERA_ASPECT } from "./polaroidLayout.js";
import MemoryPreview from "./MemoryPreview.jsx";
import AttendeeWall from "../slotmachine/AttendeeWall.jsx";
import { addToAttendeeWall, removeFromAttendeeWall, countAttendeePhotos } from "../lib/attendeeWall.js";
import ControlsPanel from "./ControlsPanel.jsx";
import { loadImage } from "../slotbooth/capture.js";
import { canCaptureVideo } from "../engine/cameraState.js";
import { useCaptureFlow } from "../slotbooth/useCaptureFlow.js";
import { createStageMachine3D } from "./machine3d.js";

import { createIdleScreen } from "../slotmachine/idleScreen.js";
import {PATTERNS} from "../slotmachine/neonDisplay.js";
import {DEFAULT_DELAY} from "./delayState.js";
import {renderMomentCard} from './momentCard.js';
import {loadMomentBrand} from './momentBrand.js';
import { PRINT_MOTION } from "./printMotion.js";
import "../slotbooth/photobooth.css";
import "../slotmachine/slotmachine.css";
import "./stage.css";

// This version never writes the Current booth's or the original slot booth's settings.
const KEY = "v5-event-mobile-settings-v1";
const DEFAULTS = { aspect: "3:4", designRevision: 2, background: "black", placement: "floating", flash: true, printFormat: "native", eventDate: "2026-11-26", seconds: DEFAULT_DELAY, title: "Take a moment", ribbons: false, behind: true, pattern: "orbit", stickers: true, view: "three-quarter" };
const VIEWS = [{ id: "front", label: "Front" }, { id: "three-quarter", label: "Angle" }, { id: "side", label: "Side" }, { id: "rear", label: "Rear angle" }, { id: "back", label: "Back" }, { id: "top", label: "Top" }];
function readSettings() {
  let value; try { value = JSON.parse(localStorage.getItem(KEY)); } catch {}
  const s = { ...DEFAULTS, ...value };
  // Initialize the tall portrait cabinet while retaining event/camera settings.
  if (value?.designRevision !== DEFAULTS.designRevision) {
    s.aspect = DEFAULTS.aspect; s.view = DEFAULTS.view; s.placement = DEFAULTS.placement; s.designRevision = DEFAULTS.designRevision;
  }
  if(value?.momentRevision!==1){s.title="Take a moment";s.ribbons=false;s.momentRevision=1;}
  s.placement=validPlacement(s.placement);
  s.printFormat="native";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.eventDate || "")) s.eventDate = DEFAULTS.eventDate;
  if(!PATTERNS.some(pattern=>pattern.id===s.pattern))s.pattern="orbit";
  if (typeof s.flash !== "boolean") s.flash = true;
  if (!["white", "black"].includes(s.background)) s.background = "white";
  s.aspect="3:4";
  s.seconds=validTimer(s.seconds,DEFAULT_DELAY);

  if (!VIEWS.some(v => v.id === s.view)) s.view = DEFAULTS.view;
  return s;
}

export default function SlotMachineV5() {
  const [s, setS] = useState(readSettings);
  const performanceProfile = useMemo(devicePerformance, []);
  const set = useCallback(patch => setS(old => {
    const next = { ...old, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
    return next;
  }), []);
  const [cam, setCam] = useState({ running: false, busy: false, starting: false });
  const [facing,setFacing]=useState("user"),[cameraNotice,setCameraNotice]=useState("");
  const [status, setStatus] = useState("Camera off");
  const [cameraReady, setCameraReady] = useState(false);
  const cameraState = useRef(cam), cancelCapture = useRef(() => {});
  cameraState.current = cam;
  const [panel, setPanel] = useState(() => new URLSearchParams(location.search).get("admin") === "1"), [error, setError] = useState("");
  const [wallOpen, setWallOpen] = useState(false), [wallCount, setWallCount] = useState(0);
  const closeWall = useCallback(() => setWallOpen(false), []);
  const saveToWall = useCallback(async photo => {
    const entry = await addToAttendeeWall(photo);
    countAttendeePhotos().then(setWallCount).catch(()=>{});
    return entry;
  }, []);
  const removeFromWall = useCallback(async id => {
    await removeFromAttendeeWall(id);
    countAttendeePhotos().then(setWallCount).catch(()=>{});
  }, []);
  useEffect(() => { countAttendeePhotos().then(setWallCount).catch(() => {}); }, []);
  const [paperReleased, setPaperReleased] = useState(false);
  const [sceneCount, setSceneCount] = useState(DEFAULT_DELAY);
  const [returning, setReturning] = useState(false);
  const canvas = useRef(null), stage = useRef(null), machine = useRef(null), api = useRef(null);
  const pending = useRef(null), action = useRef(() => {}), live = useRef(s), timer = useRef(null), attachFrame = useRef(0);
  live.current = s;
  const ar = CAMERA_ASPECT;
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const ui = useMemo(() => ({
    status: (_state, text) => setStatus(text),
    foot: (type, text) => { if (type === "warn" && text) setStatus(text); },
    state: value => {
      cameraState.current = value; setCam(value);
      if (!value.running && pending.current) {
        clearTimeout(timer.current); pending.current.reject(new Error("Camera stopped before the photo was taken.")); pending.current = null; cancelCapture.current();
      }
    }, isAudience: () => true, ribbonsEnabled:()=>live.current.ribbons, directCaptureSource:()=>true, cameraFacing:value=>setFacing(value), shutter:()=>{setSceneCount(0);machine.current?.flash(live.current.flash);}, countdown:value=>setSceneCount(value), nativeFrame: () => true, lightweightAR: () => lightweightRibbonsEnabled(location.search), getEvent: () => live.current.title,
    flashEnabled: () => live.current.flash,
    showCornerLogo: () => false,
    countFrom: () => { const seconds=live.current.seconds;machine.current?.startCountdown(seconds);return seconds; }, maxDpr: () => 1, fpsCap: () => 30, detectEvery: () => 2,
    captured: ({ url,source,width,height }) => {
      clearTimeout(timer.current);
      if (cameraState.current.running && !cameraState.current.starting) pending.current?.resolve(source?{source,width,height}:url);
      else pending.current?.reject(new Error("Turn on the camera before taking a photo."));
      pending.current = null;
    },
    captureCancelled: () => {
      clearTimeout(timer.current); pending.current?.reject(new Error("The camera was interrupted. Please try again.")); pending.current = null; cancelCapture.current();
    },
  }), []);

  const printBrand=useRef(null);
  useEffect(()=>{let active=true;void loadMomentBrand().then(logo=>{if(active)printBrand.current=logo;}).catch(()=>{});return()=>{active=false;};},[]);
  // A bounded texture is enough for moving paper; the original source remains untouched.
  const renderPrint=useCallback((source,capturedAt)=>renderMomentCard(document.createElement('canvas'),source,'',900,{capturedAt,logo:printBrand.current}),[]);
  const flow = useCaptureFlow({
    capture: () => new Promise((resolve, reject) => {
      if (!canCaptureVideo(stage.current?.querySelector("video"), cameraState.current) || !api.current) {
        reject(new Error("Turn on the camera before taking a photo.")); return;
      }
      const seconds = live.current.seconds;
      pending.current = { resolve, reject };
      timer.current = setTimeout(() => { pending.current = null; setStatus("Capture timed out. Please try again."); reject(new Error("Camera capture timed out")); }, seconds * 1000 + 15000);
      try {
        Promise.resolve(api.current.capture()).then(result => {
          if (result === false && pending.current) { clearTimeout(timer.current); pending.current.reject(new Error("The camera is not ready. Please try again.")); pending.current = null; }
        }).catch(reason => { clearTimeout(timer.current); pending.current?.reject(reason); pending.current = null; });
      } catch (reason) { clearTimeout(timer.current); pending.current = null; reject(reason); }
    }),
    directReview:true, renderPrint, ar, seconds: s.seconds, caption: s.title, printMs: reduced ? 900 : PRINT_MOTION.printMs, freezeMs: reduced ? 100 : PRINT_MOTION.freezeMs,
  });
  cancelCapture.current = () => { setReturning(true); flow.cancel(); };
  const finishPhoto = useCallback(() => { setReturning(true); flow.finish(); }, [flow.finish]);
  const busy = cam.busy || flow.busy || returning;
  const done = flow.flow.state === "done" && flow.photo;
  const switchCamera=useCallback(async()=>{if(busy||cam.starting)return;setCameraNotice("");if(await api.current?.switchCamera()===false)setCameraNotice("Couldn’t switch cameras. Please try again.");},[busy,cam.starting]);
  useEffect(()=>{void loadCaptionFont();},[]);
  useEffect(()=>{api.current?.setPreviewPaused?.(!!flow.photo);machine.current?.setPaused?.(!!done);},[done,flow.photo]);
  const start = useCallback(() => { if (api.current) api.current.start(); else setStatus("Camera is loading. Please try again in a moment."); }, []);
  const take = useCallback(() => {
    if (wallOpen || busy || cam.starting || done || !canCaptureVideo(stage.current?.querySelector("video"), cameraState.current)) return false;
    setPanel(false);
    machine.current?.pressKey();
    flow.run();
    return true;
  }, [wallOpen, busy, cam.starting, done, flow.run]);
  action.current = () => { if (busy || cam.starting || done || wallOpen || error) return; if (!cam.running) start(); else take(); };

  useEffect(() => {
    let m;
    try {
      m = createStageMachine3D(canvas.current, { ar, studio: s.background, reduced: matchMedia("(prefers-reduced-motion: reduce)").matches, onDelayChange: seconds=>set({seconds}), onPaperRelease: () => setPaperReleased(true), onCountdown: value => {if(value!==null)setSceneCount(value);}, onRest: () => setReturning(false), onPress: () => action.current() });
      machine.current = m;
    } catch (e) {
      console.error("Slot machine renderer:", e);
      const message = String(e?.message || e);
      setError(/webgl|context/i.test(message) ? "The 3D booth needs WebGL. Enable graphics acceleration in Chrome, then reload." : `Couldn’t load the 3D booth: ${message}`);
    }
    return () => {
      cancelAnimationFrame(attachFrame.current); clearTimeout(timer.current);
      pending.current?.reject(new Error("Booth closed")); pending.current = null;
      m?.destroy(); machine.current = null;
    };
  }, []); // Each version owns one renderer for its whole lifetime.

  useEffect(() => {
    const artwork = createIdleScreen(ar);
    const m = machine.current; m?.setAspect(ar);
    cancelAnimationFrame(attachFrame.current);
    const attach = () => {
      const source = stage.current?.querySelector("#scene");
      if (cam.running && !source) { attachFrame.current = requestAnimationFrame(attach); return; }
      m?.setScreenSource(cam.running ? source : artwork);
    };
    attach(); api.current?.relayout?.();
    return () => cancelAnimationFrame(attachFrame.current);
  }, [ar, cam.running]);
  useEffect(() => {
    const video = stage.current?.querySelector("video");
    const tracks = video?.srcObject?.getVideoTracks?.() || [];
    const sync = () => {
      const ready = canCaptureVideo(video, cameraState.current); setCameraReady(ready);
      if (!ready && !cameraState.current.busy && pending.current) {
        clearTimeout(timer.current); pending.current.reject(new Error("Camera interrupted before capture.")); pending.current = null; cancelCapture.current();
      }
    };
    const ended = () => { api.current?.stop(); sync(); };
    const events = ["loadeddata", "playing", "pause", "emptied", "waiting"];
    events.forEach(event => video?.addEventListener(event, sync));
    tracks.forEach(track => { track.addEventListener("ended", ended); track.addEventListener("mute", sync); track.addEventListener("unmute", sync); });
    sync();
    return () => { events.forEach(event => video?.removeEventListener(event, sync)); tracks.forEach(track => { track.removeEventListener("ended", ended); track.removeEventListener("mute", sync); track.removeEventListener("unmute", sync); }); };
  }, [cam.running]);
  useEffect(() => { machine.current?.setStudio(s.background); }, [s.background]);
  useEffect(() => { machine.current?.setPlacement(s.placement); }, [s.placement]);

  useEffect(() => { machine.current?.setStickers(s.stickers); }, [s.stickers, ar]);
  useEffect(() => { machine.current?.setView(s.view); }, [s.view, ar]);
  useEffect(() => { machine.current?.setSeconds(s.seconds); }, [s.seconds]);
  useEffect(() => { machine.current?.setPattern(s.pattern); }, [s.pattern]);
  useEffect(() => { api.current?.selectFrame?.(s.ribbons ? "designmyx" : "none"); }, [s.ribbons, cam.running]);
  useEffect(() => { api.current?.setBehind?.(s.behind); }, [s.behind, cam.running]);
  useEffect(() => {
    machine.current?.setButton(busy || cam.starting || done ? "busy" : !cam.running || cameraReady ? "ready" : "disabled", flow.flow.state === "countdown" ? sceneCount>0?"SMILE!":"GOT IT" : flow.flow.state === "capturing" ? "GOT IT!" : flow.flow.state === "developing" ? "PRINTING" : cameraReady ? "TAKE PHOTO" : cam.starting || cam.running ? "CAMERA LOADING" : "START CAMERA");
  }, [busy, cam.starting, cam.running, cameraReady, done, flow.flow.state,sceneCount]);
  useEffect(() => {
    const m = machine.current;
    if(done)return;
    if (!flow.frozen) { m?.setFrozen(flow.photo?.source || null); return; }
    let active = true;
    loadImage(flow.frozen).then(img => { if (active) { m?.setFrozen(img); m?.flash(live.current.flash); m?.dollyBack(); } }).catch(() => {});
    return () => { active = false; };
  }, [flow.frozen, flow.photo,done]);
  useEffect(() => {
    if (flow.flow.state === "developing" && flow.photo?.canvas) { machine.current?.showPrint(flow.photo.canvas); }
    else if (flow.flow.state === "idle") { setPaperReleased(false); machine.current?.reset(); }
  }, [flow.flow.state, flow.photo]);
  const onReady = useCallback(value => { api.current = value; }, []);


  useEffect(() => {
    const key = e => {
      const el = e.target;
      if (wallOpen || done || el?.closest?.("input, textarea, select, [contenteditable=true]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape" && panel) { setPanel(false); return; }
      if (e.key.toLowerCase() === "h") setPanel(p => !p);
      else if ((e.key === "Enter" || e.key === " ") && !el?.closest?.("button, a") && !done) {
        e.preventDefault(); machine.current?.pressKey(); action.current();
      }
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [done, wallOpen, panel]);

  return (
    <>
    <main data-placement={s.placement} className="spb sm3 smv5" style={{ "--ar": ar }} data-state={flow.flow.state} data-studio={s.background}>
      <header className="v5-heading" hidden={!!done || paperReleased}><p>{s.title}</p><h1>{returning ? "Ready for another." : flow.flow.state === "developing" ? "Your photo is printing." : flow.flow.state === "countdown" ? sceneCount>0?String(sceneCount).padStart(2,"0"):"Got it." : "Take a moment."}</h1><span>{flow.busy ? "Hold that pose. We’re making a memory." : "A little moment. A print to keep."}</span></header>
      {!done&&<div className="moment-camera-tools"><select aria-label="Shutter delay" value={s.seconds} disabled={busy||cam.starting} onChange={event=>set({seconds:Number(event.target.value)})}>{TIMER_OPTIONS.map(seconds=><option key={seconds} value={seconds}>{seconds===0?'No delay':`${seconds}s timer`}</option>)}</select><button type="button" onClick={switchCamera} disabled={busy||cam.starting} aria-label={facing==='user'?'Switch to back camera':'Switch to front camera'} title={facing==='user'?'Switch to back camera':'Switch to front camera'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M7 6 9 3h6l2 3h3v14H4V6h3Z"/><path d="M8 10a5 5 0 0 1 8 0m0 6a5 5 0 0 1-8 0M8 7v3h3m5 9v-3h-3"/></svg></button></div>}
      {cameraNotice&&!done&&<p role="status" className="moment-camera-notice">{cameraNotice}</p>}
      <canvas ref={canvas} className="spb-canvas sm3-canvas" aria-label="Slot Machine V5: tall portrait camera with a neon display and compact delay selector with podium or floating placement" />
      {error && <div className="sm3-error" role="alert">{error}</div>}
      <div ref={stage} className="spb-hidden-stage" style={{ width: performanceProfile.previewWidth, height: performanceProfile.previewHeight }} aria-hidden="true"><ARStage ui={ui} onReady={onReady} /></div>

      <footer className="sm3-dock" hidden={!!done}>
        <div className="sm3-status"><span className={"sm3-dot" + (cam.running ? " is-live" : "")} /><div><b>{returning ? "Returning to position…" : flow.busy ? "Making a memory…" : cam.starting ? "Starting your camera…" : cameraReady ? "You’re in the picture" : cam.running ? "Waiting for your camera…" : "Ready when you are"}</b><span>{returning ? "Ready for another in a moment" : flow.busy ? "Feeding your print through the rollers" : cam.starting || (cam.running && !cameraReady) ? "Please wait for the live preview" : cameraReady ? s.seconds===0?"No delay · tap the yellow shutter":`${s.seconds}-second delay · tap the yellow shutter` : status === "Camera off" ? "Press the yellow shutter to start the camera" : status}</span></div></div>
        <button type="button" className="spb-sr" onClick={()=>action.current()} disabled={busy || cam.starting || !!error || (cam.running && !cameraReady)}>{cameraReady ? "Take photo using machine shutter" : "Start camera using machine shutter"}</button>
      </footer>
      <div className="spb-sr" aria-live="polite">{busy ? "Taking photo" : ""}{done ? "Photo captured" : ""}</div>

      {done && <MemoryPreview photo={flow.photo} onDone={finishPhoto} />}
      {wallOpen && <AttendeeWall onClose={closeWall} />}
    </main>
    {new URLSearchParams(location.search).get("admin") === "1" && createPortal(<div className="v5-operator-console">
      <button type="button" className="v5-operator-launcher" onClick={()=>setPanel(open=>!open)} aria-expanded={panel}>V5 settings · H</button>
      {panel && <ControlsPanel s={s} set={set} busy={busy} running={cam.running} starting={cam.starting} onStart={start} onStop={()=>{api.current?.stop();cancelCapture.current()}} onClose={()=>setPanel(false)} onWall={()=>{setPanel(false);setWallOpen(true)}} wallCount={wallCount}/>}
    </div>,document.body)}
    </>
  );
}
