import {assetUrl,viewUrl,STATIC_PREVIEW} from "./lib/deployment.js";
import {useEffect,useState} from 'react';
import {getPublicWall} from './lib/attendeeWall.js';
import BrandRibbons from './BrandRibbons.jsx';
import CollageWall from './CollageWall.jsx';
import {DEFAULT_WALL_SETTINGS,wallBatch} from './wallLayout.js';

export default function EventWall() {
  const [override,setOverride]=useState(()=>new URLSearchParams(location.search).get('layout'));
  const [settings,setSettings]=useState(DEFAULT_WALL_SETTINGS);
  const layout=['myx','gallery'].includes(override)?override:settings.layout;
  const [photos,setPhotos]=useState([]),[connection,setConnection]=useState('connecting'),[page,setPage]=useState(0);
  const changeLayout=value=>{setOverride(value);setPage(0);const url=new URL(location.href);url.searchParams.set('layout',value);history.replaceState(null,'',url);};
  useEffect(()=>{
    let active=true,timer;const controller=new AbortController();
    const refresh=async()=>{
      try{const data=await getPublicWall({signal:controller.signal});if(active){setPhotos(data.photos);setSettings(data.settings || DEFAULT_WALL_SETTINGS);setConnection(STATIC_PREVIEW?'preview':'live');}}
      catch(e){if(active && e.name!=='AbortError')setConnection('reconnecting');}
      if(active)timer=setTimeout(refresh,5000);
    };
    refresh();return()=>{active=false;clearTimeout(timer);controller.abort();};
  },[]);
  useEffect(()=>{const timer=setInterval(()=>setPage(p=>p+1),settings.rotationSeconds*1000);return()=>clearInterval(timer);},[settings.rotationSeconds]);
  const group=wallBatch(photos,page,layout,settings);
  return <main className="event-wall" data-empty={!photos.length} data-layout={layout} data-show-names={settings.showNames} data-show-count={settings.showCount}>
    {settings.showRibbons && <BrandRibbons/>}
    <header className="identity-header"><a className="identity-brand" href={viewUrl("camera")} aria-label="designMYX 26 photo booth"><img src={assetUrl("/brand/myntra-emblem.png")} alt="Myntra"/><span/><img src={assetUrl("/brand/designmyx-26.svg")} alt="designMYX 26"/></a>
      <div className="wall-live"><div className="wall-layout-options" role="group" aria-label="Wall layout"><button type="button" aria-pressed={layout==='myx'} onClick={()=>changeLayout('myx')}>MYX centre</button><button type="button" aria-pressed={layout==='gallery'} onClick={()=>changeLayout('gallery')}>Photo wall</button></div><span className={`wall-connection is-${connection}`} role="status"><i/>{connection==='preview'?'SAMPLE WALL · PREVIEW':connection==='live'?'LIVE FROM THE MYX':connection==='connecting'?'CONNECTING TO THE MYX':'RECONNECTING…'}</span><button type="button" onClick={()=>document.documentElement.requestFullscreen?.().catch(()=>{})} aria-label="Show identity wall in full screen">Full screen ↗</button></div>
    </header>
    <section className="identity-content" aria-labelledby="identity-title">
      {layout==='gallery' && <><div className="identity-title-row"><div><p className="identity-eyebrow">DIFFERENT MINDS. ONE MYX.</p><h1 id="identity-title">THE IDENTITY WALL<span>✳</span></h1></div><p className="identity-count"><b>{STATIC_PREVIEW?'DEMO':String(photos.length).padStart(2,'0')}</b><span>{STATIC_PREVIEW?'SAMPLE CARDS':photos.length===1?'FACE IN THE MYX':'FACES IN THE MYX'}</span></p></div>
      {!photos.length?<div className="event-wall-empty"><p className="identity-eyebrow">THE NEXT FACE COULD BE YOURS.</p><h2>YOU MAKE<br/>THE <span>MYX.</span></h2><p>Take a photo and submit your name.<br/>Approved moments will appear here.</p><a href={viewUrl("camera")}>Get in the MYX <span>↗</span></a></div>:<div className="event-wall-grid" data-sparse={group.photos.length<=3} style={{'--columns':Math.min(group.photos.length,6),'--gallery-rows':Math.ceil(group.photos.length/6)}} key={group.current}>{group.photos.map((photo,index)=><figure key={photo.id} style={{'--tilt':`${[-2,1.5,-1,2,-1.5,1][index%6]}deg`,'--arrival':`${index*25}ms`}}><img src={photo.url} alt={`Conference Polaroid of ${photo.name}`} decoding="async"/><figcaption>{photo.name}</figcaption></figure>)}</div>}</>}
      {layout==='myx' && <CollageWall photos={group.photos} page={group.current}/>}
    </section>
    <footer className="identity-footer"><p>GOOD PEOPLE. <span>GREAT MYX.</span><span className="footer-photo-count"> · {STATIC_PREVIEW?'SAMPLE CARDS ONLY':`${photos.length} ${photos.length===1?'FACE':'FACES'}`}</span></p><div>{group.pages>1 && <span className="wall-page">{String(group.current+1).padStart(2,'0')} / {String(group.pages).padStart(2,'0')}</span>}<a href={viewUrl("camera")}>Your face belongs here <span>↗</span></a></div></footer>
  </main>;
}
