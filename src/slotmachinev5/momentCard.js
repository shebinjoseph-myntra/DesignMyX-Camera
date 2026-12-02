import {polaroidLayout} from './polaroidLayout.js';
import {drawMomentCaption} from './momentCaption.js';
import {loadMomentBrand,drawMomentSignature} from './momentBrand.js';
import {loadCaptionFont} from '../slotmachine/shared/polaroidCaption.js';
/** Display-only scaling is optional. Downloads always call this with native source dimensions. */
export function momentCardLayout(source){
 return polaroidLayout({width:source.naturalWidth||source.width,height:source.naturalHeight||source.height},{footerRatio:.34});
}
export function renderMomentCard(canvas,source,caption='',displayWidth,{capturedAt,logo}={}){
 const width=source.naturalWidth||source.width,height=source.naturalHeight||source.height;
 const layout=momentCardLayout(source),scale=displayWidth?Math.min(1,displayWidth/layout.width):1;
 canvas.width=Math.round(layout.width*scale);canvas.height=Math.round(layout.height*scale);
 const ctx=canvas.getContext('2d');ctx.setTransform(scale,0,0,scale,0,0);
 ctx.fillStyle='#fffefa';ctx.fillRect(0,0,layout.width,layout.height);
 ctx.drawImage(source,layout.photo.x,layout.photo.y);
 const top=layout.photo.y+height,left=layout.pad+layout.width*.012;
 drawMomentCaption(ctx,{width:layout.width,top:top+layout.bottom*.035,bottom:layout.bottom*.59,caption,left});
 drawMomentSignature(ctx,{width:layout.width,top,bottom:layout.bottom,left,capturedAt,logo});
 return canvas;
}
export async function composeMomentCard(source,caption,{capturedAt}={}){
 const [,logo]=await Promise.all([loadCaptionFont(),loadMomentBrand()]);
 return renderMomentCard(document.createElement('canvas'),source,caption,undefined,{capturedAt,logo});
}
