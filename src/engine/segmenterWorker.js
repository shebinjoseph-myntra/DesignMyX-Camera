import {sourceSize} from "./photoSource.js";
import {inferenceFrame} from "./inferenceFrame.js";
/** One frame in flight; newer camera frames are never queued behind old inference. */
export function createWorkerSegmenter({wasm,models,inferenceEdge=512}){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(`${import.meta.env?.BASE_URL||"/"}person-segmenter.worker.js`);
  let pending=null,closed=false,ready=false,aspect=null,warned=false,stillRequested=false;
  const idleWaiters=new Set();
  const wakeIdle=()=>{for(const wake of idleWaiters)wake();idleWaiters.clear();};
  const timeout=setTimeout(()=>fail(new Error('Person worker initialization timed out')),20000);
  function fail(error){
   if(!warned){console.warn("Person tracking worker:",error.message);warned=true;}
   clearTimeout(timeout);
   if(!ready){closed=true;worker.terminate();reject(error);}
   else{const callback=pending;pending=null;callback?.({});wakeIdle();}
  }
  worker.onerror=event=>fail(new Error(event.message||'Person worker failed'));
  worker.onmessage=({data})=>{
   if(closed)return;
   if(data.type==='ready'){
    clearTimeout(timeout);ready=true;
    resolve({kind:data.kind,delegate:data.delegate,worker:true,
     setFrameAspect(value){aspect=value;},
     segmentForVideo(video,time,callback){
      if(closed||pending||stillRequested)return false;
      sendFrame(video,time,callback,aspect);return true;
     },
     async segmentStill(source,time,frameAspect){
      stillRequested=true;let timer,wake,cancelled=false;
      try{
       const operation=(async()=>{
        if(pending)await new Promise(resolve=>{wake=resolve;idleWaiters.add(resolve);});
        if(closed||cancelled)throw new Error('Still tracking cancelled');
        return new Promise((resolve,reject)=>sendFrame(source,Math.max(time,performance.now()),result=>result.personAlpha?resolve(result):reject(new Error('Still mask unavailable')),frameAspect,true));
       })();
       return await Promise.race([operation,new Promise((_,reject)=>{timer=setTimeout(()=>{cancelled=true;reject(new Error('Still tracking timed out'));},2000);})]);
      }finally{clearTimeout(timer);if(cancelled&&wake){idleWaiters.delete(wake);wake();}stillRequested=false;}
     },
     close(){closed=true;clearTimeout(timeout);worker.terminate();const callback=pending;pending=null;callback?.({});wakeIdle();}
    });
   }else if(data.type==='mask'){
    const callback=pending;pending=null;
    callback?.(data.alpha?{personAlpha:data.alpha,width:data.width,height:data.height,region:data.region,capturedAt:data.capturedAt}:{confidenceMasks:[{width:data.width,height:data.height,getAsFloat32Array:()=>data.values,close(){}}]});
    wakeIdle();
   }else if(data.type==='error')fail(new Error(data.message));
  };
  function sendFrame(source,time,callback,frameAspect,resetHistory=false){
   pending=callback;
   const size=sourceSize(source);
   const {sx,sy,sw,sh,width,height,region}=inferenceFrame(size.width,size.height,frameAspect||size.width/size.height,inferenceEdge);
   createImageBitmap(source,sx,sy,sw,sh,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'}).then(frame=>{
    if(closed){frame.close();return;}
    worker.postMessage({type:'frame',frame,time,region,resetHistory},[frame]);
   }).catch(fail);
  }
  worker.postMessage({type:'init',wasm,models});
 });
}
