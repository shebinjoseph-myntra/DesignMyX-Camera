import {assetUrl,viewUrl,STATIC_PREVIEW} from "./lib/deployment.js";
import { collageSlots } from './wallLayout.js';
export default function CollageWall({photos,page}) {
  const slots=collageSlots(photos.length);
  const width=photos.length<=3?12:photos.length<=12?9.5:photos.length<=24?7.7:photos.length<=36?6.5:5.8;
  return <div className="identity-collage" data-density={photos.length>24?'dense':'relaxed'} style={{'--photo-width':`${width}vw`}}>
    <div className="myx-centre"><p className="identity-eyebrow">THE IDENTITY WALL</p><img src={assetUrl("/brand/designmyx-26.svg")} alt="designMYX 26"/><h1 id="identity-title">DIFFERENT MINDS. ONE MYX.</h1><p>{STATIC_PREVIEW?'Sample wall · guest submissions are not connected.':photos.length?'The people who make it happen.':'Approved moments will appear here. Scan the event QR to join.'}</p></div>
    <div className="collage-photos" key={page}>{photos.map((photo,index)=>{
      const [x,y,tilt]=slots[index];
      return <figure key={photo.id} style={{'--x':`${x}%`,'--y':`${y}%`,'--tilt':`${tilt}deg`,'--arrival':`${Math.min(index*25,700)}ms`,'--float-delay':`${-index*1.3}s`}}><div className="collage-photo-float"><img src={photo.url} alt={`Conference Polaroid of ${photo.name}`} decoding="async"/><figcaption>{photo.name}</figcaption></div></figure>;
    })}</div>
  </div>;
}
