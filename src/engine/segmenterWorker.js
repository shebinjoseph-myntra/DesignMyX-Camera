import {inferenceFrame} from "./inferenceFrame.js";
/** One frame in flight; newer camera frames are never queued behind old inference. */
export function createWorkerSegmenter({wasm,models,inferenceEdge=512}){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(`${import.meta.env?.BASE_URL||"/"}person-segmenter.worker.js`);
  let pending=null,closed=false,ready=false,aspect=null,warned=false;
  const timeout=setTimeout(()=>fail(new Error('Person worker initialization timed out')),20000);
  function fail(error){
   if(!warned){console.warn("Person tracking worker:",error.message);warned=true;}
   clearTimeout(timeout);
   if(!ready){closed=true;worker.terminate();reject(error);}
   else{const callback=pending;pending=null;callback?.({});}
  }
  worker.onerror=event=>fail(new Error(event.message||'Person worker failed'));
  worker.onmessage=({data})=>{
   if(closed)return;
   if(data.type==='ready'){
    clearTimeout(timeout);ready=true;
    resolve({kind:data.kind,delegate:data.delegate,worker:true,
     setFrameAspect(value){aspect=value;},
     reset(){worker.postMessage({type:"reset"});},
     segmentForVideo(video,time,callback){
      if(closed||pending)return;
      pending=callback;
      const {sx,sy,sw,sh,width,height,region}=inferenceFrame(video.videoWidth,video.videoHeight,aspect||video.videoWidth/video.videoHeight,inferenceEdge);
      createImageBitmap(video,sx,sy,sw,sh,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'}).then(frame=>{
       if(closed){frame.close();return;}
       worker.postMessage({type:'frame',frame,time,region},[frame]);
      }).catch(error=>{fail(error);});
     },
     close(){closed=true;clearTimeout(timeout);worker.terminate();pending=null;}
    });
   }else if(data.type==='mask'){
    const callback=pending;pending=null;
    callback?.(data.alpha?{personAlpha:data.alpha,width:data.width,height:data.height,region:data.region,capturedAt:data.capturedAt}:{confidenceMasks:[{width:data.width,height:data.height,getAsFloat32Array:()=>data.values,close(){}}]});
   }else if(data.type==='error')fail(new Error(data.message));
  };
  worker.postMessage({type:'init',wasm,models});
 });
}
