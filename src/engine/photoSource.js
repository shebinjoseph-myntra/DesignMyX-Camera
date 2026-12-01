export const sourceSize=source=>({width:source.videoWidth||source.naturalWidth||source.width,height:source.videoHeight||source.naturalHeight||source.height});
/** Ideals select the camera's best available mode without fixing an aspect ratio or requiring a size. */
export function cameraConstraints(facing="user",strict=false){
 return {facingMode:strict?{exact:facing}:facing,width:{ideal:8192},height:{ideal:8192},resizeMode:{ideal:'none'},frameRate:{ideal:30}};
}
/** Camera capability limits, not app export limits; keep the working mode if negotiation fails. */
export async function maximizeCameraResolution(track){
 if(!track?.getCapabilities||!track?.applyConstraints)return;
 try{
  const capabilities=track.getCapabilities()||{},settings=track.getSettings?.()||{};
  const width=capabilities.width?.max,height=capabilities.height?.max;
  if(!width||!height||width<=settings.width&&height<=settings.height)return;
  const constraints={width:{ideal:width},height:{ideal:height},frameRate:{ideal:30}};
  if(capabilities.resizeMode?.includes('none'))constraints.resizeMode='none';
  await track.applyConstraints(constraints);
 }catch{}
}
/** Only the display copy is smaller. The source and exported photograph keep native pixels. */
export function previewDimensions(source,maxEdge){
 const native=sourceSize(source),scale=Math.min(1,maxEdge/Math.max(native.width,native.height));
 return {width:Math.max(1,Math.round(native.width*scale)),height:Math.max(1,Math.round(native.height*scale))};
}
/** Fit the complete image in the pod; never use a different crop for the frozen photo. */
export function containRect(sourceWidth,sourceHeight,width,height){
 const scale=Math.min(width/sourceWidth,height/sourceHeight),dw=sourceWidth*scale,dh=sourceHeight*scale;
 return {dx:(width-dw)/2,dy:(height-dh)/2,dw,dh};
}
