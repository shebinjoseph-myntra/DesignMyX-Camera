/** Native still capture where supported; otherwise use the original video, never the small preview canvas. */
export async function capturePhotoSource(track,video,{timeoutMs=3000}={}){
 if(typeof globalThis.ImageCapture!=='function'||typeof globalThis.createImageBitmap!=='function')return {source:video,still:false,close(){}};
 let expired=false,timer;
 const operation=(async()=>{
  const camera=new ImageCapture(track);
  let settings;
  try{
   const capabilities=await camera.getPhotoCapabilities();
   const width=capabilities.imageWidth?.max,height=capabilities.imageHeight?.max;
   if(width>0&&height>0){
    const scale=Math.min(1,4096/Math.max(width,height));
    settings={imageWidth:Math.round(width*scale),imageHeight:Math.round(height*scale)};
   }
  }catch{}
  if(expired)return null;
  let blob;
  try{blob=await camera.takePhoto(settings);}
  catch(error){if(expired)return null;if(!settings)throw error;blob=await camera.takePhoto();}
  const bitmap=await createImageBitmap(blob);
  if(expired){bitmap.close();return null;}
  return {source:bitmap,still:true,close(){bitmap.close();}};
 })();
 try{
  return await Promise.race([operation,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(new Error('Still camera timed out'));},timeoutMs);})]);
 }catch{return {source:video,still:false,close(){}};}
 finally{clearTimeout(timer);}
}
export const sourceSize=source=>({width:source.videoWidth||source.naturalWidth||source.width,height:source.videoHeight||source.naturalHeight||source.height});
/** Ask for a detailed source stream; live display and AI processing remain independently bounded. */
export function cameraConstraints(portrait=false){
 return {facingMode:'user',width:{ideal:portrait?1440:1920},height:{ideal:portrait?1920:1440},frameRate:{ideal:30,max:30}};
}
