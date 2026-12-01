import { useCallback, useEffect, useRef, useState } from "react";

// LIBRARY = every sticker you've uploaded (shown in the tray). PLACED = copies stuck on the polaroid.
// Placed positions are the sticker CENTRE as a % of the polaroid card; w is its width as a % of the card width.
export const DEFAULT_LIBRARY = [
  { id:"stuck",     name:"Stuck",       src:import.meta.env.BASE_URL+"sticker-stuck.png",     ar:740/756 },
  { id:"nomore",    name:"No more",     src:import.meta.env.BASE_URL+"sticker-nomore.png",    ar:538/543 },
  { id:"ux",        name:"UX paisaan",  src:import.meta.env.BASE_URL+"sticker-ux.png",        ar:565/524 },
  { id:"designmyx", name:"DesignMYX26", src:import.meta.env.BASE_URL+"sticker-designmyx.png", ar:916/493 },
];
const DEFAULT_PLACED = [
  { id:"p1", lib:"stuck",     x:92,  y:10, w:19, rot:12 },
  { id:"p2", lib:"nomore",    x:10,  y:87, w:22, rot:-9 },
  { id:"p3", lib:"ux",        x:5,   y:44, w:16, rot:-8 },
  { id:"p4", lib:"designmyx", x:95,  y:68, w:12, rot:10 },
];
const WIDTHS = { designmyx: 13, ux: 17, stuck: 20, nomore: 24 };

const LIB_KEY = "ar-booth-sticker-library-v1", PLACED_KEY = "ar-booth-stickers-placed-v2";
const load = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); if (Array.isArray(v)) return v; } catch {} return fallback; };
const save = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };

export function readImageFile(file){
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = reject;
    fr.onload = () => {
      const img = new Image();
      img.onload = () => resolve({ src: fr.result, ar: img.naturalHeight / img.naturalWidth, name: file.name.replace(/\.[^.]+$/, "") });
      img.onerror = reject;
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

export function useStickers(){
  const [library, setLibrary] = useState(() => load(LIB_KEY, DEFAULT_LIBRARY));
  const [placed, setPlaced] = useState(() => load(PLACED_KEY, DEFAULT_PLACED));
  const t1 = useRef(), t2 = useRef();
  useEffect(() => { clearTimeout(t1.current); t1.current = setTimeout(() => save(LIB_KEY, library), 250); }, [library]);
  useEffect(() => { clearTimeout(t2.current); t2.current = setTimeout(() => save(PLACED_KEY, placed), 250); }, [placed]);

  const addToLibrary = useCallback(item => setLibrary(l => [...l, { id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ...item }]), []);
  const removeFromLibrary = useCallback(id => setLibrary(l => l.filter(s => s.id !== id)), []);
  const place = useCallback((libId, pos) => {
    const id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
    setPlaced(l => [...l, { id, lib: libId, x: pos?.x ?? 50, y: pos?.y ?? 50, w: WIDTHS[libId] ?? 18, rot: Math.round((Math.random() * 16 - 8)) }]);
    return id;
  }, []);
  const update = useCallback((id, patch) => setPlaced(l => l.map(s => s.id === id ? { ...s, ...patch } : s)), []);
  const remove = useCallback(id => setPlaced(l => l.filter(s => s.id !== id)), []);
  const raise = useCallback(id => setPlaced(l => { const s = l.find(x => x.id === id); return s && l[l.length - 1] !== s ? [...l.filter(x => x.id !== id), s] : l; }), []);
  const clearPlaced = useCallback(() => setPlaced([]), []);
  const resetPlaced = useCallback(() => setPlaced(DEFAULT_PLACED), []);

  // placed stickers with their image resolved from the library (stickers whose library entry was deleted are skipped)
  const resolved = placed.map(p => { const L = library.find(x => x.id === p.lib); return L ? { ...p, src: L.src, ar: L.ar } : null; }).filter(Boolean);
  return { library, placed: resolved, addToLibrary, removeFromLibrary, place, update, remove, raise, clearPlaced, resetPlaced };
}
