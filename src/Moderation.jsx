import {assetUrl,viewUrl,STATIC_PREVIEW} from "./lib/deployment.js";
import { useCallback, useEffect, useState } from 'react';
import { request } from './lib/attendeeWall.js';
import './moderation.css';
const defaults={layout:'myx',photosPerPage:36,rotationSeconds:20,showNames:true,showCount:true,showRibbons:true};
const labels={pending:'Awaiting approval',approved:'On the wall',hidden:'Hidden'};
export default function Moderation() {
  const [auth,setAuth]=useState(null),[key,setKey]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [photos,setPhotos]=useState([]),[counts,setCounts]=useState({pending:0,approved:0,hidden:0});
  const [filter,setFilter]=useState('pending'),[query,setQuery]=useState(''),[page,setPage]=useState(0),[busy,setBusy]=useState({}),[signing,setSigning]=useState(false);
  const [settings,setSettings]=useState(defaults),[dirty,setDirty]=useState(false),[saving,setSaving]=useState(false),[settingsOpen,setSettingsOpen]=useState(false);
  const refresh=useCallback(async signal=>{
    const data=await request('/api/moderator/attendees',{signal});setPhotos(data.photos);setCounts(data.counts);
    if(!dirty)setSettings(data.settings);
  },[dirty]);
  useEffect(()=>{const controller=new AbortController();request('/api/moderator/session',{signal:controller.signal}).then(()=>setAuth(true)).catch(e=>{if(e.name!=='AbortError')setAuth(false)});return()=>controller.abort();},[]);
  useEffect(()=>{
    if(!auth)return;
    let active=true,timer;const controller=new AbortController();
    const update=async()=>{
      try{await refresh(controller.signal);if(active)setError('');}
      catch(e){if(e.name!=='AbortError' && active){if(/sign in/i.test(e.message))setAuth(false);else setError('Connection interrupted. Your last loaded queue is still here.');}}
      if(active)timer=setTimeout(update,5000);
    };
    update();return()=>{active=false;clearTimeout(timer);controller.abort();};
  },[auth,refresh]);
  const login=async event=>{
    event.preventDefault();setSigning(true);setError('');
    try{await request('/api/moderator/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:key.trim()})});setKey('');setAuth(true);}
    catch(e){setError(e.message);}finally{setSigning(false);}
  };
  const updatePhoto=async(photo,status)=>{
    if(busy[photo.id])return;
    setBusy(old=>({...old,[photo.id]:true}));setError('');
    try{
      await request(`/api/moderator/attendees/${photo.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status})});
      setMessage(status==='approved'?`${photo.name} is approved for the wall.`:status==='hidden'?`${photo.name} is hidden from the wall.`:`${photo.name} is back in the approval queue.`);
      await refresh();
    }catch(e){setError(e.message);}finally{setBusy(old=>({...old,[photo.id]:false}));}
  };
  const saveSettings=async event=>{
    event.preventDefault();setSaving(true);setError('');
    try{await request('/api/moderator/settings',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(settings)});setDirty(false);setMessage('Wall settings saved. The event screen will update within 5 seconds.');}
    catch(e){setError(e.message);}finally{setSaving(false);}
  };
  const setting=patch=>{setSettings(old=>({...old,...patch}));setDirty(true);};
  const filtered=photos.filter(photo=>(filter==='all' || photo.status===filter) && photo.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),pages=Math.max(1,Math.ceil(filtered.length/24)),current=Math.min(page,pages-1);
  if(auth===null)return <main className="moderation"><p role="status">Opening moderation…</p></main>;
  if(!auth)return <main className="moderation moderator-login"><form onSubmit={login}><img src={assetUrl("/brand/designmyx-26.svg")} alt="designMYX 26"/><p className="mod-eyebrow">EVENT TEAM ACCESS</p><h1>Curate the MYX.</h1><p>Review incoming moments and choose what appears on the event screen.</p><label htmlFor="moderator-code">Moderator access code</label><input id="moderator-code" type="password" autoComplete="current-password" value={key} onChange={e=>setKey(e.target.value)} required autoFocus/><button className="mod-primary" disabled={signing}>{signing?'Signing in…':'Open moderation ↗'}</button>{error && <p className="mod-error" role="alert">{error}</p>}<a href={viewUrl("wall")}>View the public wall ↗</a></form></main>;
  return <main className="moderation">
    <header className="mod-header"><div><img src={assetUrl("/brand/designmyx-26.svg")} alt="designMYX 26"/><p className="mod-eyebrow">THE PEOPLE BEHIND THE WALL</p><h1>Curate the MYX.</h1><p>Photos arrive in Pending. Approve to move them to Approved; remove from the wall to move them to Hidden.</p></div><nav><a href={viewUrl("wall")} target="_blank" rel="noreferrer">Open event screen ↗</a><button onClick={()=>setSettingsOpen(open=>!open)} aria-expanded={settingsOpen}>Wall settings</button><button onClick={async()=>{await request('/api/moderator/session',{method:'DELETE'});setAuth(false);}}>Sign out</button></nav></header>
    {settingsOpen && <form className="mod-settings" onSubmit={saveSettings}><div><h2>On the big screen</h2><p>Applies to event screens opened without a layout override.</p></div><label>Layout<select value={settings.layout} onChange={e=>setting({layout:e.target.value})}><option value="myx">MYX centre</option><option value="gallery">Photo wall</option></select></label><label>Photos per MYX group<select value={settings.photosPerPage} onChange={e=>setting({photosPerPage:Number(e.target.value)})}>{[24,36,48].map(n=><option key={n} value={n}>{n} photos</option>)}</select></label><label>Rotate groups every<select value={settings.rotationSeconds} onChange={e=>setting({rotationSeconds:Number(e.target.value)})}>{[10,15,20,30].map(n=><option key={n} value={n}>{n} seconds</option>)}</select></label><div className="mod-checks">{[['showNames','Attendee names'],['showCount','Photo count'],['showRibbons','Moving ribbons']].map(([field,label])=><label key={field}><input type="checkbox" checked={settings[field]} onChange={e=>setting({[field]:e.target.checked})}/>{label}</label>)}</div><button className="mod-primary" disabled={saving || !dirty}>{saving?'Saving…':'Save wall settings'}</button></form>}
    <section className="mod-summary" aria-label="Photo review queues">{[['pending','Awaiting approval'],['approved','On the wall'],['hidden','Hidden'],['all','All submissions']].map(([status,label])=><button key={status} aria-pressed={filter===status} onClick={()=>{setFilter(status);setPage(0)}}><span>{status==='all'?photos.length:counts[status]}</span>{label}</button>)}</section>
    <label className="mod-search">Find an attendee<input type="search" placeholder="Search by name…" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
    <div className="mod-feedback" aria-live="polite">{error?<p className="mod-error" role="alert">{error}</p>:message?<p>{message}</p>:<p>Updates every 5 seconds · hiding a photo is reversible.</p>}</div>
    {!filtered.length?<div className="mod-empty"><h2>{filter==='pending'?'All caught up.':'No moments here yet.'}</h2><p>{filter==='pending'?'New guest submissions will appear here for review.':'Choose another queue to review more photos.'}</p></div>:<section className="mod-grid" aria-label={filter==='all'?'All photos':labels[filter]}>{filtered.slice(current*24,current*24+24).map(photo=><article className="mod-card" key={photo.id}><a href={photo.fullUrl} target="_blank" rel="noreferrer" aria-label={`Inspect photo of ${photo.name}`}><img src={photo.url} alt={`Submitted Polaroid of ${photo.name}`} loading="lazy"/></a><div className="mod-card-body"><div className="mod-photo-title"><h2>{photo.name}</h2><span data-status={photo.status}>{labels[photo.status]}</span></div><p>{new Date(photo.createdAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</p><div className="mod-photo-actions">{photo.status!=='approved' && <button className="mod-approve" disabled={!!busy[photo.id]} onClick={()=>updatePhoto(photo,'approved')}>Approve ✓</button>}{photo.status!=='hidden' && <button disabled={!!busy[photo.id]} onClick={()=>updatePhoto(photo,'hidden')}>{photo.status==='approved'?'Remove from wall':'Hide photo'}</button>}{photo.status==='hidden' && <button disabled={!!busy[photo.id]} onClick={()=>updatePhoto(photo,'pending')}>Back to review</button>}</div></div></article>)}</section>}
    {pages>1 && <footer className="mod-pagination"><button disabled={current===0} onClick={()=>setPage(current-1)}>← Previous</button><span>Page {current+1} of {pages} · {filtered.length} photos</span><button disabled={current===pages-1} onClick={()=>setPage(current+1)}>Next →</button></footer>}
  </main>;
}
