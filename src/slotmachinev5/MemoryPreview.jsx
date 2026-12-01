import {assetUrl,viewUrl,STATIC_PREVIEW} from "../lib/deployment.js";
import { useEffect, useRef, useState } from "react";
import BrandRibbons from "../BrandRibbons.jsx";

export default function MemoryPreview({ photo, onShown, onDone, onAddToWall, onRemoveFromWall }) {
  const [name, setName] = useState("");
  const [state, setState] = useState("idle");
  const [message, setMessage] = useState("");
  const busy = useRef(false), entry = useRef(null), title = useRef(null), root = useRef(null);
  const id = useRef(crypto.randomUUID());
  const png=photo.blob?.type==="image/png";
  const filename = `my-conference-moment-${id.current.slice(0, 8)}.${png?"png":"jpg"}`;
  useEffect(() => { title.current?.focus(); }, []);
  useEffect(() => {
    const key = event => {
      if (event.key === "Escape" && !busy.current) { event.preventDefault(); onDone(); }
      if (event.key !== "Tab") return;
      const items = [...root.current.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled)')];
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === title.current)) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", key); return () => document.removeEventListener("keydown", key);
  }, [onDone]);
  const submit = async event => {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true; setState("saving"); setMessage("");
    try {
      if (entry.current) {
        await onRemoveFromWall(entry.current); entry.current = null;
        setState("idle"); setMessage("Your photo has been removed from the wall.");
      } else {
        const result = await onAddToWall({ id: id.current, blob: photo.blob, name: name.trim(), filename });
        entry.current = result; setState("added");
        setMessage("Your photo is with the event team. It will appear on the wall once approved.");
      }
    } catch (error) { setState(entry.current ? "added" : "idle"); setMessage(error.message || "Couldn’t update the wall. Please try again."); }
    finally { busy.current = false; }
  };
  return <section ref={root} className="mobile-result" role="dialog" aria-modal="true" aria-labelledby="result-title">
    <div className="result-backdrop"><BrandRibbons /></div>
    <div className="result-scroll">
      <header className="result-heading"><img src={assetUrl("/brand/designmyx-26.svg")} alt="designMYX 26"/><p>A MOMENT. ALL YOURS.</p><h1 id="result-title" ref={title} tabIndex={-1}>Your moment is ready<span>.</span></h1></header>
      <figure className="result-photo"><img className="result-polaroid" src={photo.url} alt="Your conference Polaroid" onLoad={onShown}/></figure>
      <a className="result-download" href={photo.url} download={filename}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>Download photo<span>{png?"PNG":"JPG"}</span></a>
      {!STATIC_PREVIEW && <form data-state={state} className="result-wall-form" onSubmit={submit}>
        <div className="result-form-heading"><span>JOIN THE IDENTITY WALL</span><span>↗</span></div>
        <label htmlFor="attendee-name">Your name</label>
        <input id="attendee-name" name="name" autoComplete="name" placeholder="How should we call you?" maxLength={60} required={!entry.current} disabled={state === "saving" || state === "added"} value={name} onChange={e => setName(e.target.value)}/>
        <p id="wall-consent">Your photo will appear on the event screen after approval.</p>
        <button className="wall-submit" aria-describedby="wall-consent" disabled={state === "saving" || state === "added" || !name.trim()}>{state === "saving" ? "Sending your moment…" : state === "added" ? "Awaiting approval ✓" : <>Submit to attendee wall <span>↗</span></>}</button>
      </form>}
      {STATIC_PREVIEW && <div className="result-preview-note"><strong>Your photo stays on your device.</strong><p>This preview supports capture and download. Sharing to the attendee wall isn’t connected yet.</p><a href={viewUrl("wall")}>View sample wall</a></div>}
      <p className={`result-message ${state === "added" ? "is-success" : ""}`} role="status">{message}</p>
      {state === "added" && <button className="result-remove" type="button" onClick={submit}>Withdraw my submission</button>}
    </div>
    <footer className="result-bottom"><button className="result-done" type="button" onClick={onDone} disabled={state === "saving"}>Done <span>✓</span></button><p>{state === "added" ? "Your photo is submitted. You can finish here." : STATIC_PREVIEW ? "Your photo is not uploaded anywhere." : "Just here for the photo? You can finish without sharing."}</p></footer>
  </section>;
}
