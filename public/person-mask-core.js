/* Mask-only processing in the vision worker. No camera/video colour processing. */
(function(scope){
 function ramp(a,b,v){const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);}
 function extrema(source,w,h,max){
  const temp=new Uint8ClampedArray(source.length),out=new Uint8ClampedArray(source.length);
  const combine=max?Math.max:Math.min;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x;temp[i]=combine(source[y*w+Math.max(0,x-1)],source[i],source[y*w+Math.min(w-1,x+1)]);
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x;out[i]=combine(temp[Math.max(0,y-1)*w+x],temp[i],temp[Math.min(h-1,y+1)*w+x]);
  }
  return out;
 }
 function personMask(values,w,h,kind,previous){
  const matte=new Uint8ClampedArray(values.length);
  for(let i=0;i<values.length;i++){
   const confidence=kind==='multi'?1-values[i]:values[i];
   matte[i]=Math.max(255*ramp(.12,.42,confidence),previous?.length===values.length?previous[i]*.2:0);
  }
  // Morphological closing seals small clothing holes; a one-pixel margin protects profiles.
  const closed=extrema(extrema(matte,w,h,true),w,h,false);
  return {alpha:extrema(closed,w,h,true),history:matte};
 }
 // MediaPipe 0.10.14 probes `ontouchend in self.document` during GPU readback
 // on macOS, although a worker has no document. Scope the compatibility object
 // to that synchronous read so inference still uses OffscreenCanvas normally.
 function readConfidenceMask(mask){
  const original=scope.document,hadDocument=Object.prototype.hasOwnProperty.call(scope,'document');
  if(original==null)scope.document={};
  try{return mask.getAsFloat32Array();}
  finally{if(!hadDocument)delete scope.document;else scope.document=original;}
 }
 scope.BoothPersonMask={personMask,readConfidenceMask};
})(globalThis);
