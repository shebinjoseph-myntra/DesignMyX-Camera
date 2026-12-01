import {useEffect,useRef,useState} from 'react';
import {renderMomentCard,composeMomentCard} from './momentCard.js';
import {loadCaptionFont} from '../slotmachine/shared/polaroidCaption.js';
import {loadMomentBrand} from './momentBrand.js';
import {exportMomentCard} from './momentExport.js';

export default function MemoryPreview({photo,onDone}){
 const [format,setFormat]=useState('jpeg');
 const [caption,setCaption]=useState(''),[downloading,setDownloading]=useState(false),[error,setError]=useState('');
 const canvas=useRef(null),root=useRef(null),heading=useRef(null),busy=useRef(false),assetsReady=useRef(false),logo=useRef(null),urls=useRef([]),alive=useRef(true);
 const source=photo.source;
 const capturedAt=photo.capturedAt;
 useEffect(()=>{alive.current=true;heading.current?.focus();return()=>{alive.current=false;urls.current.forEach(URL.revokeObjectURL);urls.current=[];};},[]);
 useEffect(()=>{
  let active=true;const paint=()=>{if(active&&canvas.current)renderMomentCard(canvas.current,source,caption,Math.min(1000,Math.max(540,innerWidth*(devicePixelRatio||1)*.8)),{capturedAt,logo:logo.current});};
  paint();if(!assetsReady.current)void Promise.all([loadCaptionFont(),loadMomentBrand()]).then(([,brand])=>{logo.current=brand;assetsReady.current=true;paint();}).catch(()=>{if(active)setError('Couldn’t load the event sticker. Download will try again.');});return()=>{active=false;};
 },[source,caption,capturedAt]);
 useEffect(()=>{
  const key=event=>{
   if(event.key==='Escape'&&!busy.current){event.preventDefault();onDone();}
   if(event.key!=='Tab')return;
   const items=[...root.current.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)')],first=items[0],last=items.at(-1);
   if(!items.length){event.preventDefault();return;}
   if(event.shiftKey&&(document.activeElement===first||document.activeElement===heading.current)){event.preventDefault();last?.focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  };document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);
 },[onDone]);
 const download=async()=>{
  if(busy.current)return;busy.current=true;setDownloading(true);setError('');
  try{
   const rendered=await composeMomentCard(source,caption,{capturedAt}),output=await exportMomentCard(rendered,format);
   if(!alive.current){URL.revokeObjectURL(output.url);return;}
   urls.current.push(output.url);
   const link=document.createElement('a');link.href=output.url;link.download=`my-moment-${Date.now()}.${output.extension}`;document.body.appendChild(link);link.click();link.remove();
  }catch{if(alive.current)setError('Couldn’t prepare the photo. Please try again.');}
  finally{busy.current=false;if(alive.current)setDownloading(false);}
 };
 return <section className="mobile-result moment-result" ref={root} role="dialog" aria-modal="true" aria-labelledby="result-title">
  <div className="result-backdrop"/>
  <div className="result-scroll">
   <header className="result-heading"><p>A MOMENT. ALL YOURS.</p><h1 id="result-title" ref={heading} tabIndex={-1}>Make it yours<span>.</span></h1></header>
   <figure className="result-photo"><canvas ref={canvas} className="result-polaroid" aria-label={caption?`Your photo captioned ${caption}`:'Your captured photo'}/></figure>
   <div className="moment-caption-field"><label htmlFor="moment-caption">What would you like to write?</label><textarea id="moment-caption" rows={2} maxLength={120} value={caption} onChange={event=>setCaption(event.target.value)} placeholder="Wow moment…" disabled={downloading}/><p>A thought, a feeling, or your name. Make it your moment.</p></div>
   <div className="moment-caption-field moment-format-field"><label htmlFor="moment-format">Download format</label><select id="moment-format" value={format} onChange={event=>setFormat(event.target.value)} disabled={downloading}><option value="jpeg">High quality JPG · smaller file</option><option value="png">Lossless PNG · larger file</option></select></div>
   {error&&<p className="moment-error" role="alert">{error}</p>}
  </div>
  <footer className="result-bottom moment-actions"><button className="moment-download" type="button" onClick={download} disabled={downloading}>{downloading?'Preparing…':'Download photo ↓'}</button><button className="result-done" type="button" onClick={onDone} disabled={downloading}>Done <span>✓</span></button></footer>
 </section>;
}
