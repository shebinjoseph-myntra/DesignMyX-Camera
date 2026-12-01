// The cabinet window has this aspect; the camera image and exported photograph do not.
export const CAMERA_ASPECT=3/4;
export const PRINT_FORMATS=Object.freeze([{id:'native',label:'Device frame'}]);
/** Frame the original camera image at 1:1 pixels; borders adapt to its native aspect. */
export function polaroidLayout(source={width:1080,height:1440},{footerRatio=5/18}={}){
  const photoWidth=Math.max(1,Math.round(source.width)),photoHeight=Math.max(1,Math.round(source.height));
  const pad=Math.max(1,Math.round(photoWidth/18)),bottom=Math.max(1,Math.round(photoWidth*footerRatio));
  const width=photoWidth+pad*2,height=pad+photoHeight+bottom;
  return {id:'native',width,height,pad,bottom,photo:{x:pad,y:pad,width:photoWidth,height:photoHeight}};
}
export function eventDateLabel(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '';
 const date=new Date(`${value}T12:00:00+05:30`);
 return Number.isNaN(date.getTime())?'':date.toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'long',year:'numeric'});
}
