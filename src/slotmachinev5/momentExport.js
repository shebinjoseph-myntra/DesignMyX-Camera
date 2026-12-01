import {exportCanvas} from '../slotbooth/capture.js';
/** Encode only on download. Both options preserve every output pixel's dimensions. */
export async function exportMomentCard(canvas,format='jpeg'){
 const lossless=format==='png';
 const output=await exportCanvas(canvas,lossless?{type:'image/png'}:{type:'image/jpeg',quality:.95});
 return {...output,extension:output.blob.type==='image/jpeg'?'jpg':'png'};
}
