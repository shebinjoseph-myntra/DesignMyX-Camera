import {cropRect} from '../slotbooth/logic.js';
/** Crop only the analysis copy; camera and export pixels stay at their original resolution. */
export function inferenceFrame(videoWidth,videoHeight,aspect=videoWidth/videoHeight,longEdge=512){
 const ratio=Number.isFinite(aspect)&&aspect>0?aspect:videoWidth/videoHeight;
 const crop=cropRect(videoWidth,videoHeight,ratio);
 const width=Math.max(1,Math.round(ratio>=1?longEdge:longEdge*ratio));
 const height=Math.max(1,Math.round(ratio>=1?longEdge/ratio:longEdge));
 return {...crop,width,height,region:{x:crop.sx/videoWidth,y:crop.sy/videoHeight,width:crop.sw/videoWidth,height:crop.sh/videoHeight}};
}
