import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {renderMomentCard,composeMomentCard,momentCardLayout} from './momentCard.js';
import {momentCaptionLayout,normalizeMomentCaption} from './momentCaption.js';
import {loadCaptionFont} from '../slotmachine/shared/polaroidCaption.js';
import {loadMomentBrand} from './momentBrand.js';
import {exportMomentCard} from './momentExport.js';
import {canShareMoment,shareMoment,momentFile} from './momentSharing.js';
import {addToAttendeeWall} from '../lib/attendeeWall.js';
import {STATIC_PREVIEW,assetUrl} from '../lib/deployment.js';
import {requestMotionAccess} from '../components/deviceTilt.js';
import {reviewPrintWidth} from './reviewFit.js';
import HoloCard from '../components/HoloCard.jsx';

export default function MemoryPreview({photo,onDone}){
 const [caption,setCaption]=useState(''),[editing,setEditing]=useState(true);
 const [revision,setRevision]=useState(0),[inputStyle,setInputStyle]=useState({}),[notice,setNotice]=useState('');
 const [working,setWorking]=useState(''),[prepared,setPrepared]=useState(null),[wallState,setWallState]=useState('idle');
 const canvas=useRef(null),root=useRef(null),input=useRef(null),finishButton=useRef(null),editButton=useRef(null);
 const assets=useRef({}),alive=useRef(true),busy=useRef(false),lastEditing=useRef(true),urls=useRef([]);
 const motionRequested=useRef(false);
 const id=useRef(crypto.randomUUID()),captionKey=normalizeMomentCaption(caption),submitted=wallState==='submitted';
 const {source,capturedAt}=photo;
 const layout=useMemo(()=>momentCardLayout(source),[source]);
 const frameStyle={width:`min(100%, ${Math.min(360,440*layout.width/layout.height)}px)`,aspectRatio:`${layout.width}/${layout.height}`,'--print-ratio':layout.width/layout.height};
 useLayoutEffect(()=>{input.current?.focus({preventScroll:true});},[]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;urls.current.forEach(URL.revokeObjectURL);};},[]);
 useEffect(()=>{
  const update=()=>{const view=window.visualViewport;root.current?.style.setProperty('--review-height',`${view?.height||innerHeight}px`);root.current?.style.setProperty('--review-top',`${view?.offsetTop||0}px`);};
  update();window.visualViewport?.addEventListener('resize',update);window.visualViewport?.addEventListener('scroll',update);
  return()=>{window.visualViewport?.removeEventListener('resize',update);window.visualViewport?.removeEventListener('scroll',update);};
 },[]);
 // Measure wrapped controls rather than guessing their height on small phones.
 useLayoutEffect(()=>{
  if(editing)return;
  const panel=root.current,content=panel?.querySelector('.moment-content');if(!content)return;
  const controls=[...content.children].filter(element=>!element.classList.contains('moment-print'));
  let frame=0;
  const fit=()=>{
   const style=getComputedStyle(content),paddingX=parseFloat(style.paddingLeft)+parseFloat(style.paddingRight);
   const occupied=controls.reduce((height,element)=>{
    if(!element.getClientRects().length)return height;
    const css=getComputedStyle(element);
    return height+element.getBoundingClientRect().height+(parseFloat(css.marginTop)||0)+(parseFloat(css.marginBottom)||0);
   },parseFloat(style.paddingTop)+parseFloat(style.paddingBottom));
   const width=reviewPrintWidth({viewportHeight:Math.min(panel.clientHeight,window.visualViewport?.height||innerHeight),contentWidth:content.clientWidth-paddingX,occupiedHeight:occupied,aspect:layout.width/layout.height});
   // If very large accessibility text leaves no room, retain a small preview and allow scrolling.
   panel.style.setProperty('--review-print-width',`${Math.max(80,Math.floor(width))}px`);
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(fit);};
  const observer=new ResizeObserver(schedule);observer.observe(panel);observer.observe(content);controls.forEach(element=>observer.observe(element));
  fit();window.addEventListener('resize',schedule);
  return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('resize',schedule);};
 },[editing,layout]);
 useEffect(()=>{
  let active=true;
  const paint=()=>{
   if(!active||!canvas.current)return;
   renderMomentCard(canvas.current,source,caption,Math.min(1000,Math.max(540,innerWidth*(devicePixelRatio||1)*.8)),{capturedAt,logo:assets.current.logo});
   const top=layout.pad+layout.photo.height,left=layout.pad+layout.width*.012;
   const text=momentCaptionLayout(canvas.current.getContext('2d'),{width:layout.width,top:top+layout.bottom*.035,bottom:layout.bottom*.59,caption,left});
   setInputStyle({left:`${left/layout.width*100}%`,top:`${(text.firstY-text.size*.5)/layout.height*100}%`,width:'84%',height:`${Math.max(text.size*1.16*(text.lines.length||1),layout.bottom*.4)/layout.height*100}%`,fontSize:`${text.size/layout.width*100}cqw`});
   setRevision(value=>value+1);
  };
  paint();if(!assets.current.logo)void Promise.all([loadCaptionFont(),loadMomentBrand()]).then(([,logo])=>{assets.current.logo=logo;paint();}).catch(()=>{if(active)setNotice('The event sticker couldn’t load. Please try the download again.');});
  return()=>{active=false;};
 },[source,caption,capturedAt,layout]);
 // Prepare one JPEG after explicit review, so native sharing runs directly inside a tap.
 useEffect(()=>{
  if(editing)return;
  let active=true,ownedUrl;setPrepared(null);
  void composeMomentCard(source,caption,{capturedAt}).then(card=>exportMomentCard(card)).then(output=>{
   if(!active){URL.revokeObjectURL(output.url);return;}
   ownedUrl=output.url;urls.current.push(output.url);setPrepared({file:momentFile(output,capturedAt),output,key:captionKey});
  }).catch(()=>{if(active)setNotice('Couldn’t prepare the photo. You can retry with Download.');});
  return()=>{active=false;if(ownedUrl){URL.revokeObjectURL(ownedUrl);urls.current=urls.current.filter(url=>url!==ownedUrl);}};
 },[editing,source,captionKey,capturedAt]);
 useEffect(()=>{
  if(lastEditing.current&&!editing)editButton.current?.focus({preventScroll:true});
  if(!lastEditing.current&&editing)input.current?.focus({preventScroll:true});
  lastEditing.current=editing;
 },[editing]);
 useEffect(()=>{
  const key=event=>{
   if(event.key==='Escape'&&!busy.current){event.preventDefault();if(editing){setEditing(false);input.current?.blur();}else onDone();}
   if(event.key!=='Tab')return;
   const items=[...root.current.querySelectorAll('button:not(:disabled),textarea:not(:disabled),select:not(:disabled)')].filter(el=>el.getClientRects().length);
   const first=items[0],last=items.at(-1);
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  };document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);
 },[editing,onDone]);
 const finish=()=>{if(!motionRequested.current){motionRequested.current=true;void requestMotionAccess();}input.current?.blur();setNotice('');setEditing(false);};
 const getJpeg=async()=>prepared?.key===captionKey?prepared.output:exportMomentCard(await composeMomentCard(source,caption,{capturedAt}));
 const saveOutput=output=>{const link=document.createElement('a');link.href=output.url;link.download=`my-moment-${capturedAt}.${output.extension}`;document.body.appendChild(link);link.click();link.remove();};
 const download=async()=>{
  if(busy.current)return;busy.current=true;setWorking('download');setNotice('');
  try{const output=await getJpeg();if(!alive.current){if(output!==prepared?.output)URL.revokeObjectURL(output.url);return;}if(output!==prepared?.output)urls.current.push(output.url);saveOutput(output);}
  catch{if(alive.current)setNotice('Couldn’t prepare the photo. Please try again.');}
  finally{busy.current=false;if(alive.current)setWorking('');}
 };
 const share=async platform=>{
  if(!prepared||busy.current)return;
  if(!canShareMoment(prepared.file)){setNotice(`Photo sharing isn’t supported in this browser. Use Download, then attach the photo in ${platform}.`);return;}
  busy.current=true;setWorking(platform);setNotice(`Choose ${platform} in your device’s sharing sheet. If it isn’t listed, use Download.`);
  try{await shareMoment(prepared.file);}
  catch(error){if(alive.current)setNotice(error.name==='AbortError'?'':`Couldn’t open sharing. Use Download, then attach the photo in ${platform}.`);}
  finally{busy.current=false;if(alive.current)setWorking('');}
 };
 const add=async()=>{
  if(editing||busy.current||submitted)return;
  if(STATIC_PREVIEW){setNotice('The attendee wall isn’t connected on this website yet. Your photo hasn’t been submitted. You can still download or share it.');return;}
  busy.current=true;setWorking('wall');setNotice('');
  try{const output=await getJpeg();if(output!==prepared?.output)urls.current.push(output.url);await addToAttendeeWall({id:id.current,blob:output.blob,name:Array.from(captionKey).slice(0,60).join('')||'A moment at DesignMYX'});if(alive.current){setWallState('submitted');setNotice('Submitted for approval. Your finished photo and caption will appear after the event team approves them.');}}
  catch(error){if(alive.current)setNotice(error.message||'Couldn’t submit your photo. Please try again.');}
  finally{busy.current=false;if(alive.current)setWorking('');}
 };
 return <section className={`mobile-result moment-result moment-editor ${editing?'is-editing':'is-reviewing'}`} ref={root} role="dialog" aria-modal="true" aria-labelledby="result-title" aria-busy={!!working}>
  <div className="moment-content">
   <header className="moment-heading"><h1 id="result-title">Your moment is ready.</h1></header>
   <figure className="moment-print" style={frameStyle}>
    <HoloCard sourceRef={canvas} revision={revision} enabled={!editing} radius={0} width={360} intensity={.3} glare={.18} edgeSparkle={.22} frame={0} tiltMax={6} hoverScale={1.015} preset="rainbow" idle={false} motion shadow={false} style={{width:'100%',aspectRatio:`${layout.width}/${layout.height}`}}>
     <canvas ref={canvas} className="moment-native-preview" aria-label={captionKey?`Your photo captioned ${captionKey}`:'Your captured photo'}/>
     {editing&&<textarea ref={input} className={`moment-inline-caption ${captionKey?'has-caption':''}`} style={inputStyle} aria-label="Write a caption on your photo" placeholder="Give this moment a name" value={caption} maxLength={120} rows={3} autoFocus onChange={event=>setCaption(event.target.value.replace(/\n/g,' '))} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();finish();}}} spellCheck={false}/>}
    </HoloCard>
   </figure>
   {editing?<button ref={finishButton} className="moment-finish" type="button" onClick={finish}>Done writing</button>:<>
    <button ref={editButton} className="moment-edit-link" type="button" onClick={()=>{setPrepared(null);setEditing(true);setNotice('');}} disabled={!!working||submitted}>Edit caption</button>
    <section className="moment-wall-invite" aria-labelledby="wall-invite-title">
     <img className="moment-wall-art" src={assetUrl('brand/wall-invitation.png')} alt=""/>
     <div><h2 id="wall-invite-title">Join the attendee wall</h2><p>Your photo and words on the big screens during breaks and send-off.</p></div>
     <button type="button" className="moment-wall-add" onClick={add} disabled={!!working||submitted}>{submitted?'Sent':working==='wall'?'Adding…':'Add'}</button>
    </section>
    <div className="moment-share-section"><p>Share it on</p><div className="moment-share-row">
     <div className="moment-share-icons">{[['instagram','Instagram'],['twitter-x','X']].map(([icon,label])=><button key={icon} type="button" className="moment-icon-action" aria-label={`Share photo to ${label}`} title={`Share photo to ${label}`} onClick={()=>share(label)} disabled={!prepared||!!working}><img src={assetUrl(`icons/${icon}.svg`)} alt=""/></button>)}
     <button type="button" className="moment-icon-action" aria-label="Download photo" title="Download photo" onClick={download} disabled={!!working}><img src={assetUrl('icons/download.svg')} alt=""/></button></div>
     <button type="button" className="moment-discard" onClick={onDone} disabled={!!working}>Discard</button>
    </div></div>
   </>}
   <p className="moment-feedback" role="status" aria-live="polite">{working==='download'?'Preparing download…':notice||(!editing&&!prepared?'Preparing your photo…':'')}</p>
  </div>
 </section>;
}
