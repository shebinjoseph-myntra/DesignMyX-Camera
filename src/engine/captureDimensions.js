import {sourceSize} from "./photoSource.js";
import {cropRect} from "../slotbooth/logic.js";
/** Versions opt into a capture frame; all existing callers keep native webcam dimensions. */
export function captureDimensions(video, requested){
  const native=sourceSize(video);
  if(requested?.aspect>0){
    const crop=cropRect(native.width,native.height,requested.aspect);
    const scale=Math.min(1,(requested.maxLongEdge||4096)/Math.max(crop.sw,crop.sh));
    return {width:Math.max(1,Math.floor(crop.sw*scale)),height:Math.max(1,Math.floor(crop.sh*scale))};
  }
  const width=requested?.width,height=requested?.height;
  if(Number.isInteger(width)&&Number.isInteger(height)&&width>=64&&height>=64&&width<=4096&&height<=4096)return {width,height};
  return {width:native.width||1280,height:native.height||720};
}
