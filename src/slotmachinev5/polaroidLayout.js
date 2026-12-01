export const CAMERA_FRAME=Object.freeze({width:1080,height:1440});
export const CAMERA_ASPECT=CAMERA_FRAME.width/CAMERA_FRAME.height;
export const PRINT_FORMATS=Object.freeze([{id:'portrait',label:'Portrait',ratio:'2:3',width:1440,height:2160}]);
/** The actual photo window stays exactly 3:4; its borders produce a 2:3 print. */
export function polaroidLayout(source){
  // Scale once into the final photo window; never manufacture detail by enlarging a low-res crop.
  const croppedWidth=source?Math.min(source.width,source.height*CAMERA_ASPECT):1296;
  const width=source?Math.max(20,Math.floor(Math.min(2160,croppedWidth/.9)/20)*20):1440;
  const height=width*1.5,pad=width*.05,photo={x:pad,y:pad,width:width*.9,height:width*1.2};
  return {id:'portrait',width,height,pad,bottom:height-pad-photo.height,photo};
}
export function eventDateLabel(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '';
 const date=new Date(`${value}T12:00:00+05:30`);
 return Number.isNaN(date.getTime())?'':date.toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'long',year:'numeric'});
}
