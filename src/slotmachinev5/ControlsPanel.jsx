import {TIMER_OPTIONS} from "../slotmachine/shared/scenePreferences.js";
import {useEffect,useRef} from 'react';
import{PATTERNS}from'../slotmachine/neonDisplay.js';
export default function ControlsPanel({s,set,running,starting,onStart,onStop,onClose,onWall,wallCount,busy}) {
  const root=useRef(null);
  useEffect(()=>{const previous=document.activeElement;root.current?.querySelector('button')?.focus();return()=>previous?.focus?.()},[]);
  return <aside ref={root} className="v5-operator-panel" aria-label="Operator controls">
    <header><div><span>OPERATOR CONSOLE</span><h2>V5 settings</h2></div><button type="button" onClick={onClose} aria-label="Close operator controls">×</button></header>
    <p className="v5-operator-note">Outside the guest scene · H to hide</p>
    <fieldset disabled={busy}><legend>Machine placement</legend>{[["podium","On podium"],["floating","Floating"]].map(([placement,label])=><button type="button" key={placement} aria-pressed={s.placement===placement} onClick={()=>set({placement})}>{label}</button>)}</fieldset>
    <fieldset><legend>Studio background</legend>{['black','white'].map(background=><button type="button" key={background} aria-pressed={s.background===background} onClick={()=>set({background})}>{background==='black'?'Dark rose':'Light rose'}</button>)}</fieldset>
    <p className="v5-operator-note">Full camera frame · native aspect<br/>Preview and photo use the same view.<br/>Full resolution · JPG or lossless PNG.</p>
    <label>Title on the Polaroid<input type="text" value={s.title} maxLength={50} onChange={event=>set({title:event.target.value})}/></label>
    <label>Event date<input type="date" value={s.eventDate} onChange={event=>set({eventDate:event.target.value})}/></label>
    <fieldset disabled={busy}><legend>Preparation delay</legend>{TIMER_OPTIONS.map(seconds=><button type="button" key={seconds} aria-pressed={s.seconds===seconds} onClick={()=>set({seconds})}>{seconds} seconds</button>)}</fieldset>
    <fieldset><legend>Neon mini display</legend>{PATTERNS.map(pattern=><button type="button" key={pattern.id} aria-pressed={s.pattern===pattern.id} onClick={()=>set({pattern:pattern.id})}>{pattern.label}</button>)}</fieldset>
    {[["flash","Capture flash"],["stickers","Cabinet stickers"],["ribbons","AR ribbons"],["behind","Ribbons behind the person"]].map(([key,label])=><label key={key} className="v5-operator-check"><input type="checkbox" checked={s[key]} onChange={event=>set({[key]:event.target.checked})}/>{label}</label>)}
    <div className="v5-operator-actions"><button type="button" disabled={starting} onClick={running?onStop:onStart}>{starting?'Starting…':running?'Turn camera off':'Start camera'}</button><button type="button" onClick={onWall}>Attendee wall · {wallCount}</button></div>
  </aside>;
}
