/** Experimental live-only optimization; ?ar=classic restores the previous preview path. */
export const lightweightRibbonsEnabled=search=>new URLSearchParams(search).get('ar')!=='classic';

/** Reuse rendered ribbon layers while video and masks keep updating independently. */
export function createRibbonPreviewCache(fps=15){
 let last=-Infinity,dirty=true;
 return {
  shouldRender(now,force=false){
   if(!force&&!dirty&&now-last<1000/fps-2)return false;
   last=now;dirty=false;return true;
  },
  invalidate(){dirty=true;}
 };
}

/** Same alpha result as redrawing the person over the ribbon, using only one video read. */
export function drawOccludedRibbon(context,ribbon,foreground,width,height){
 context.clearRect(0,0,width,height);
 context.save();
 context.globalCompositeOperation='source-over';context.drawImage(ribbon,0,0,width,height);
 context.globalCompositeOperation='destination-out';context.drawImage(foreground,0,0,width,height);
 context.restore();
}

/** Freeze the layers already displayed, rather than asking tracking to recreate them at shutter time. */
export function drawPreviewRibbonSnapshot(context,{visible,ribbon,foreground},canvas,layerContext,width,height){
 if(!visible)return;
 if(!foreground){context.drawImage(ribbon,0,0,width,height);return;}
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
 drawOccludedRibbon(layerContext,ribbon,foreground,width,height);
 context.drawImage(canvas,0,0,width,height);
}
