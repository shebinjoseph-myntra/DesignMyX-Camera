import {exportCanvas} from '../slotbooth/capture.js';
/** High-quality JPEG at the full composed dimensions; no resizing. */
export async function exportMomentCard(canvas){
 const output=await exportCanvas(canvas,{type:'image/jpeg',quality:.95});
 return {...output,extension:output.blob.type==='image/jpeg'?'jpg':'png'};
}
