let brandReady;
/** Load the official local SVG once; never hold up the shutter or camera preview. */
export function loadMomentBrand(){
 if(!brandReady)brandReady=new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>{brandReady=undefined;reject(new Error('Event logo could not be loaded'));};
  image.src=`${import.meta.env.BASE_URL}brand/designmyx-26.svg`;
 });
 return brandReady;
}
export function momentTimestamp(capturedAt){
 const date=new Date(capturedAt);
 if(!Number.isFinite(date.getTime()))return '';
 // Keep the time zone of the device that took the photo, including when travelling.
 const day=date.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}).toUpperCase();
 const time=date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true});
 return `${day} · ${time}`;
}
export function drawMomentSignature(ctx,{width,top,bottom,left,capturedAt,logo}){
 ctx.save();ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#666169';
 let size=width*.022;
 const stamp=momentTimestamp(capturedAt),available=width*.51;
 ctx.font=`400 ${size}px Arial,sans-serif`;ctx.letterSpacing=`${width*.0015}px`;
 const measured=Math.max(ctx.measureText('TAKEN AT DESIGNMYX').width,ctx.measureText(stamp).width);
 if(measured>available)size*=available/measured;
 ctx.font=`400 ${size}px Arial,sans-serif`;
 ctx.fillText('TAKEN AT DESIGNMYX',left,top+bottom*.71);
 ctx.fillText(stamp,left,top+bottom*.82);
 if(logo){
  const w=width*.325,h=w*.255;
  ctx.translate(width-left-w/2,top+bottom*.75);ctx.rotate(-Math.PI/30);
  ctx.fillStyle='#100d12';ctx.beginPath();ctx.roundRect(-w/2,-h/2,w,h,width*.012);ctx.fill();
  const logoWidth=w*.89,logoHeight=logoWidth*149/715;
  ctx.drawImage(logo,-logoWidth/2,-logoHeight/2,logoWidth,logoHeight);
 }
 ctx.restore();
}
