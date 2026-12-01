/** Inclusive silhouette with a one-pixel safety border for hair, profiles and clothing. */
export function refinePersonMask(alpha,width,height,previous=null){
 const stable=new Uint8ClampedArray(alpha.length),out=new Uint8ClampedArray(alpha.length);
 for(let i=0;i<alpha.length;i++)stable[i]=Math.max(alpha[i],previous?.length===alpha.length?previous[i]*.35:0);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let value=0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const xx=x+dx,yy=y+dy;
   if(xx>=0&&xx<width&&yy>=0&&yy<height)value=Math.max(value,stable[yy*width+xx]);
  }
  out[y*width+x]=value;
 }
 return {alpha:out,history:stable};
}
// Freshness is measured since receipt, not before inference began. A healthy slower
// fallback must not lose every mask between results; a stalled worker still times out.
export const maskRetentionMs=latency=>Math.min(800,Math.max(200,(Number.isFinite(latency)?Math.max(0,latency):0)*2+66));
export const maskIsFresh=(ready,updatedAt,now,latency=0)=>ready&&now-updatedAt<maskRetentionMs(latency);
