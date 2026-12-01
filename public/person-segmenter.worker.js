/* Classic worker: MediaPipe 0.10.x loads its WASM runtime with importScripts. */
self.exports={};
importScripts('./vendor/mediapipe-vision.cjs','./person-mask-core.js');
const {ImageSegmenter,FilesetResolver}=self.exports;
let segmenter,kind,history=null,lastRegion="";
self.onmessage=async({data})=>{
 if(data.type==='init'){
  try{
   const vision=await FilesetResolver.forVisionTasks(data.wasm);
   let lastError;
   for(const delegate of ['GPU','CPU']){
    const candidates=delegate==='CPU'?[...data.models].reverse():data.models;
    for(const url of candidates){
     try{
      segmenter=await ImageSegmenter.createFromOptions(vision,{baseOptions:{modelAssetPath:url,delegate},runningMode:'VIDEO',outputConfidenceMasks:true,outputCategoryMask:false});
      kind=url.includes('multiclass')?'multi':'selfie';self.postMessage({type:'ready',kind,delegate});return;
     }catch(error){lastError=error;}
    }
   }
   throw lastError;
  }catch(error){self.postMessage({type:'error',message:String(error?.message||error)});}
 }else if(data.type==='reset'){history=null;lastRegion='';
 }else if(data.type==='frame'){
  try{
   segmenter.segmentForVideo(data.frame,data.time,result=>{
    const mask=result.confidenceMasks[0];
    const regionKey=JSON.stringify(data.region);if(regionKey!==lastRegion){history=null;lastRegion=regionKey;}
    const refined=BoothPersonMask.personMask(BoothPersonMask.readConfidenceMask(mask),mask.width,mask.height,kind,history);history=refined.history;
    self.postMessage({type:'mask',width:mask.width,height:mask.height,alpha:refined.alpha,region:data.region,capturedAt:data.time},[refined.alpha.buffer]);
   });
  }catch(error){self.postMessage({type:'error',message:String(error?.message||error)});}
  finally{data.frame.close();}
 }
};
