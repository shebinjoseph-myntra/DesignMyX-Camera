import {assetUrl,STATIC_PREVIEW} from './lib/deployment.js';
import {useEffect,useMemo,useState} from 'react';
import {getPublicWall} from './lib/attendeeWall.js';
import BrandRibbons from './BrandRibbons.jsx';
import CollageWall from './CollageWall.jsx';
import {DEFAULT_WALL_SETTINGS,wallBatch} from './wallLayout.js';
import './wall-display.css';

export default function EventWall(){
  const override=new URLSearchParams(location.search).get('layout');
  const [settings,setSettings]=useState(DEFAULT_WALL_SETTINGS);
  const layout=['myx','gallery'].includes(override)?override:settings.layout;
  const [photos,setPhotos]=useState([]),[connection,setConnection]=useState('connecting'),[page,setPage]=useState(0);
  const [fullscreen,setFullscreen]=useState(false),[fullscreenError,setFullscreenError]=useState('');
  useEffect(()=>{
    let active=true,timer;const controller=new AbortController();
    const refresh=async()=>{
      try{const data=await getPublicWall({signal:controller.signal});if(active){setPhotos(old=>old.length===data.photos.length&&old.every((photo,index)=>photo.id===data.photos[index].id&&photo.url===data.photos[index].url&&photo.name===data.photos[index].name)?old:data.photos);setSettings(data.settings||DEFAULT_WALL_SETTINGS);setConnection(STATIC_PREVIEW?'preview':'live');}}
      catch(error){if(active&&error.name!=='AbortError')setConnection('reconnecting');}
      if(active)timer=setTimeout(refresh,5000);
    };
    refresh();return()=>{active=false;clearTimeout(timer);controller.abort();};
  },[]);
  const group=wallBatch(photos,page,layout,settings);
  const approvedIds=useMemo(()=>new Set(photos.map(photo=>photo.id)),[photos]);
  useEffect(()=>{
    if(group.pages<2)return;
    const timer=setInterval(()=>setPage(value=>value+1),settings.rotationSeconds*1000);
    return()=>clearInterval(timer);
  },[settings.rotationSeconds,group.pages]);
  // Warm only the next cohort, rather than loading 200+ full-size photos at once.
  useEffect(()=>{
    if(group.pages<2)return;
    const next=wallBatch(photos,page+1,layout,settings);
    const images=next.photos.map(photo=>{const image=new Image();image.src=photo.url;return image;});
    return()=>images.forEach(image=>{image.src='';});
  },[photos,page,layout,settings.photosPerPage,group.pages]);
  useEffect(()=>{
    const update=()=>setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange',update);update();
    return()=>document.removeEventListener('fullscreenchange',update);
  },[]);
  const toggleFullscreen=async()=>{
    setFullscreenError('');
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
      else setFullscreenError('Use your browser’s fullscreen option on this device.');
    }catch{setFullscreenError('Fullscreen could not open. Try your browser’s fullscreen option.');}
  };
  return <main className="event-wall floating-myx" data-empty={!photos.length} data-layout={layout}>
    {settings.showRibbons&&<BrandRibbons/>}
    <button className="wall-fullscreen" type="button" onClick={toggleFullscreen} aria-label={fullscreen?'Exit full screen':'Enter full screen'} title={fullscreen?'Exit full screen':'Full screen'} aria-pressed={fullscreen}><img src={assetUrl('icons/fullscreen.svg')} alt=""/></button>
    {fullscreenError&&<p className="wall-fullscreen-error" role="status">{fullscreenError}</p>}
    <span className="wall-sr-only" role="status">{connection==='preview'?'Sample wall preview':connection==='live'?'Connected':connection==='connecting'?'Connecting':'Reconnecting to the wall'}</span>
    <section className="identity-content" aria-labelledby="identity-title">
      {layout==='myx'?<CollageWall photos={group.photos} page={group.current} approvedIds={approvedIds} capacity={Math.min(group.size,photos.length)}/>:<><h1 id="identity-title" className="wall-gallery-logo"><img src={assetUrl('brand/designmyx-26.svg')} alt="designMYX 26 — The identity wall"/></h1><div className="event-wall-grid" key={group.current}>{group.photos.map(photo=><figure key={photo.id}><img src={photo.url} alt={`Polaroid: ${photo.name}`} decoding="async"/></figure>)}</div>{!photos.length&&<p className="wall-empty">Approved moments will appear here.</p>}</>}
    </section>
  </main>;
}
