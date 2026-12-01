import { useEffect, useRef, useState } from "react";
import { listAttendeePhotos } from "../lib/attendeeWall.js";
import "./attendee-wall.css";

export default function AttendeeWall({ onClose }) {
  const root = useRef(null);
  const [photos, setPhotos] = useState(null), [error, setError] = useState(false);
  useEffect(() => {
    let active = true, urls = [];
    listAttendeePhotos().then(items => {
      if (!active) return;
      const result = items;
      urls = []; setPhotos(result);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; urls.forEach(url => URL.revokeObjectURL(url)); };
  }, []);
  useEffect(() => {
    const previous = document.activeElement;
    root.current?.querySelector("button")?.focus();
    const key = event => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); }
      if (event.key !== "Tab") return;
      const items = [...root.current.querySelectorAll("button, a[href]")], first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); previous?.focus?.(); };
  }, [onClose]);
  return <section ref={root} className="attendee-wall" role="dialog" aria-modal="true" aria-labelledby="wall-title">
    <header><div><p>THE PEOPLE. THE MOMENTS.</p><h1 id="wall-title">The attendee wall<span>.</span></h1><p>Good company, captured. Shared by our guests.</p></div><button type="button" onClick={onClose}>← Back</button></header>
    {error ? <p role="alert">Couldn’t load the wall. Close and reopen to try again.</p> : !photos ? <p role="status">Gathering the moments…</p> : !photos.length ? <div className="wall-empty"><span aria-hidden="true">✳</span><h2>Every wall starts with a moment.</h2><p>Take a photo, then choose “Add to attendee wall”.</p><button type="button" onClick={onClose}>Back to the booth ↗</button></div> : <div className="wall-grid">{photos.map((photo, index) => <article key={photo.id} style={{ "--tilt": `${index % 2 ? 2 : -2}deg` }}><a href={photo.url} download={photo.filename} aria-label={`Save attendee photo ${index + 1}`}><img src={photo.url} alt={`A moment at ${photo.title}`} loading="lazy"/></a><div><span>{photo.title}</span><a href={photo.url} download={photo.filename}>Save photo ↓</a></div></article>)}</div>}
  </section>;
}
