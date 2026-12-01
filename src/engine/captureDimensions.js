/** Versions opt into a capture frame; all existing callers keep native webcam dimensions. */
export function captureDimensions(video, requested){
  const width=requested?.width,height=requested?.height;
  if(Number.isInteger(width)&&Number.isInteger(height)&&width>=64&&height>=64&&width<=4096&&height<=4096)return {width,height};
  return {width:video.videoWidth||1280,height:video.videoHeight||720};
}
