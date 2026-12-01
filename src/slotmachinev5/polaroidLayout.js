export const CAMERA_FRAME=Object.freeze({width:1080,height:1440});
export const CAMERA_ASPECT=CAMERA_FRAME.width/CAMERA_FRAME.height;
export const PRINT_FORMATS=Object.freeze([{id:'portrait',label:'Portrait',ratio:'2:3',width:1440,height:2160}]);
/** The actual photo window stays exactly 3:4; its borders produce a 2:3 print. */
export function polaroidLayout(){
  const width=1440,height=2160,pad=72,photo={x:pad,y:pad,width:1296,height:1728};
  return {id:'portrait',width,height,pad,bottom:height-pad-photo.height,photo};
}
export function eventDateLabel(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '';
 const date=new Date(`${value}T12:00:00+05:30`);
 return Number.isNaN(date.getTime())?'':date.toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'long',year:'numeric'});
}
