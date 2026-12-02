export const normalizeMomentCaption=value=>Array.from(String(value||'').replace(/\s+/g,' ').trim()).slice(0,120).join('');
/** Same display typeface as the existing Polaroid title, with only the guest's words. */
export function momentCaptionLayout(ctx,{width,top,bottom,caption,left=width*.065}){
 const text=normalizeMomentCaption(caption);if(!text)return {size:width*.086,lines:[],left,firstY:top+bottom*.48};
 ctx.save();ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#161218';
 let size=width*.086,lines=[];
 for(let attempt=0;attempt<30;attempt++){
  ctx.font=`900 ${size}px "Booth Display","Arial Black",sans-serif`;
  lines=[];let line='';
  for(const word of text.split(' ')){
   const next=line?`${line} ${word}`:word;
   if(line&&ctx.measureText(next).width>width*.84){lines.push(line);line=word;}else line=next;
  }
  if(line)lines.push(line);
  if(lines.length<=3&&lines.every(value=>ctx.measureText(value).width<=width*.84))break;
  size*=.9;
 }
 size=Math.min(size,bottom*.7/(lines.length*1.16));
 ctx.font=`900 ${size}px "Booth Display","Arial Black",sans-serif`;
 const step=size*1.16,center=top+bottom*.48;
 ctx.restore();
 return {size,lines,left,firstY:center-(lines.length-1)/2*step};
}

export function drawMomentCaption(ctx,options){
 const layout=momentCaptionLayout(ctx,options);
 ctx.save();ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#161218';
 ctx.font=`900 ${layout.size}px "Booth Display","Arial Black",sans-serif`;
 layout.lines.forEach((line,index)=>ctx.fillText(line,layout.left,layout.firstY+index*layout.size*1.16));
 ctx.restore();return layout;
}
