import {assetUrl,STATIC_PREVIEW} from './lib/deployment.js';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {collageSlots} from './wallLayout.js';

function PhotoSet({photos,capacity,leaving=false}){
  const slots=collageSlots(capacity);
  return <div className={`collage-photos${leaving?' is-leaving':''}`} aria-hidden={leaving||undefined}>
    {photos.map((photo,index)=>{
      const [x,y,tilt]=slots[index];
      return <figure key={photo.id} style={{'--x':`${x}%`,'--y':`${y}%`,'--tilt':`${tilt}deg`}}><div className="collage-photo-float"><img src={photo.url} alt={`Polaroid: ${photo.name}`} decoding="async"/></div></figure>;
    })}
  </div>;
}

export default function CollageWall({photos,page,approvedIds,capacity=photos.length}){
  const signature=photos.map(photo=>photo.id+':'+photo.url).join('|');
  const previous=useRef({signature,photos,capacity}),exitTimer=useRef(null),[outgoing,setOutgoing]=useState(null);
  useEffect(()=>()=>clearTimeout(exitTimer.current),[]);
  useLayoutEffect(()=>{
    const old=previous.current;previous.current={signature,photos,capacity};
    if(old.signature===signature)return;
    // Removed/hidden submissions must not linger in the outgoing animation.
    clearTimeout(exitTimer.current);
    setOutgoing({photos:old.photos.filter(photo=>approvedIds.has(photo.id)),capacity:old.capacity});
    exitTimer.current=setTimeout(()=>setOutgoing(null),1050);
  },[signature,photos,approvedIds,capacity]);
  const width=capacity<=3?'min(15vw,25vh)':capacity<=12?'min(11vw,20vh)':capacity<=24?'min(9vw,16vh)':capacity<=36?'min(8vw,12.1vh)':'min(6.7vw,10.4vh)';
  return <div className="identity-collage" data-density={photos.length>24?'dense':'relaxed'} style={{'--photo-width':width}}>
    <div className="myx-centre"><h1 id="identity-title"><img src={assetUrl('brand/designmyx-26.svg')} alt="designMYX 26 — The identity wall"/></h1>{!photos.length&&<p>Approved moments will appear here.</p>}</div>
    {outgoing?.photos.length>0&&<PhotoSet photos={outgoing.photos} capacity={outgoing.capacity} leaving/>}
    <PhotoSet key={`${page}:${signature}`} photos={photos} capacity={capacity}/>
    {STATIC_PREVIEW&&<span className="wall-sr-only">Sample wall. Guest submissions are not connected.</span>}
  </div>;
}
