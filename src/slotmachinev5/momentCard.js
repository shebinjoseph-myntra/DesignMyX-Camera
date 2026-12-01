import {polaroidLayout} from './polaroidLayout.js';
import {drawMomentCaption} from './momentCaption.js';
import {loadCaptionFont} from '../slotmachine/shared/polaroidCaption.js';
/** Display-only scaling is optional. Downloads always call this with native source dimensions. */
export function renderMomentCard(canvas,source,caption='',displayWidth){
 const width=source.naturalWidth||source.width,height=source.naturalHeight||source.height;
 const layout=polaroidLayout({width,height}),scale=displayWidth?Math.min(1,displayWidth/layout.width):1;
 canvas.width=Math.round(layout.width*scale);canvas.height=Math.round(layout.height*scale);
 const ctx=canvas.getContext('2d');ctx.setTransform(scale,0,0,scale,0,0);
 ctx.fillStyle='#fffefa';ctx.fillRect(0,0,layout.width,layout.height);
 ctx.drawImage(source,layout.photo.x,layout.photo.y);
 drawMomentCaption(ctx,{width:layout.width,top:layout.photo.y+height,bottom:layout.bottom,caption});
 return canvas;
}
export async function composeMomentCard(source,caption){
 await loadCaptionFont();
 return renderMomentCard(document.createElement('canvas'),source,caption);
}
