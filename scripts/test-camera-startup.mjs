import test from 'node:test';
import assert from 'node:assert/strict';
import {createBooth} from '../src/engine/boothEngine.js';
import {canCaptureVideo} from '../src/engine/cameraState.js';

function harness(lightweight=true){
 const globals=['ImageCapture','createImageBitmap','window','document','navigator','requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout','Worker'];
 const saved=globals.map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
 const frames=new Map(),timers=new Map();let serial=0,draws=0,stops=0,worker;
 const sources=[];
 const context=new Proxy({drawImage(source){draws++;sources.push(source);}},{get:(target,key)=>target[key]||(()=>{})});
 const element=()=>({style:{},dataset:{},toDataURL(){return `data:image/png;${this.width}x${this.height}`;},addEventListener(){},getContext:()=>context,getBoundingClientRect:()=>({width:540,height:720,left:0,top:0}),clientWidth:540,clientHeight:720});
 const track={readyState:'live',enabled:true,muted:false,stop(){stops++;}};
 const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
 const states=[],status=[],captured=[];
 Object.assign(globalThis,{window:{isSecureContext:true,devicePixelRatio:1,addEventListener(){},removeEventListener(){}},document:{hidden:false,fonts:{ready:new Promise(()=>{})},createElement:element},requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},cancelAnimationFrame:id=>frames.delete(id),setTimeout:(fn,delay)=>{timers.set(++serial,{fn,delay});return serial;},clearTimeout:id=>timers.delete(id),Worker:class{constructor(){worker=this;}postMessage(){}terminate(){this.closed=true;}}});
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgentData:{mobile:true},mediaDevices:{getUserMedia:async()=>stream}}});
 const video={...element(),readyState:2,videoWidth:1280,videoHeight:720,currentTime:1,paused:true,async play(){this.paused=false;}};
 const els=Object.fromEntries(['stage','scene','overlay','ribbonCanvas','count','countNum','flash','nameEditor','nameInput','cap'].map(key=>[key,element()]));els.video=video;
 const booth=createBooth(els,{state:state=>states.push(state),status:(state,text)=>status.push(state),isAudience:()=>true,nativeFrame:()=>true,lightweightAR:()=>lightweight,getEvent:()=>"Test event",showCornerLogo:()=>false,fpsCap:()=>0,flashEnabled:()=>false,countFrom:()=>1,captured:photo=>captured.push(photo)});
 return {booth,video,states,status,frames,timers,captured,sources,get draws(){return draws;},get stops(){return stops;},get worker(){return worker;},restore(){booth.destroy();for(const [key,descriptor]of saved){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}};
}

test('first camera frame and shutter are ready while fonts and tracking are still unresolved',async()=>{
 const h=harness();try{
  await h.booth.start();
  assert.deepEqual(h.states.at(-1),{running:true,busy:false,starting:false});
  assert.equal(canCaptureVideo(h.video,h.states.at(-1)),true);
  const callbacks=[...h.frames.values()];h.frames.clear();
  callbacks[0]();assert.ok(h.draws>0,'Live video must be composited before tracking starts');
  callbacks[1]();const timer=[...h.timers.values()].find(timer=>timer.delay===0);timer.fn();
  assert.ok(h.worker,'Tracking initializes after the first frame');
  assert.equal(h.status.at(-1),'live');
  // Fail the optional tracking download: the working camera remains available.
  h.worker.onerror({message:'Offline'});await new Promise(setImmediate);await new Promise(setImmediate);
  assert.equal(canCaptureVideo(h.video,h.states.at(-1)),true);
  assert.equal(h.status.at(-1),'live');
  void h.booth.capture();
  assert.ok([...h.timers.values()].some(timer=>timer.delay===1000),'The shutter countdown must not wait for unrelated fonts');
 }finally{h.restore();}
});

test('stopping after camera opens cancels deferred tracking startup',async()=>{
 const h=harness();try{
  await h.booth.start();h.booth.stop();
  assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.worker,undefined);
  assert.equal(h.states.at(-1).running,false);assert.equal(h.stops,1);
 }finally{h.restore();}
});

test('cancelled permission startup cannot reopen the camera after stop',async()=>{
 const h=harness();try{
  const original=navigator.mediaDevices.getUserMedia;let resolve;
  navigator.mediaDevices.getUserMedia=()=>new Promise(done=>{resolve=done;});
  const opening=h.booth.start();h.booth.stop();resolve(await original());await opening;
  assert.equal(h.states.at(-1).running,false);assert.equal(h.stops,1);
  assert.equal(h.frames.size,0);assert.equal(h.worker,undefined);
 }finally{h.restore();}
});

test('capture keeps full stream dimensions and never opens a separate still-photo camera',async()=>{
 const h=harness();let stillCalls=0;
 globalThis.ImageCapture=class{constructor(){stillCalls++;throw new Error('Must not be used');}};
 try{
  await h.booth.start();h.booth.selectFrame('none');
  const capture=h.booth.capture();[...h.timers.values()].find(timer=>timer.delay===1000).fn();
  assert.equal(await capture,true);
  assert.equal(h.captured[0].url,'data:image/png;1280x720');
  assert.ok(h.sources.includes(h.video));assert.equal(stillCalls,0);
  assert.equal(h.states.at(-1).busy,false);
 }finally{h.restore();}
});

test('capture keeps a portrait source native too, without the previous fixed export cap',async()=>{
 const h=harness();try{
  h.video.videoWidth=3024;h.video.videoHeight=4032;
  await h.booth.start();h.booth.selectFrame('none');
  const capture=h.booth.capture();[...h.timers.values()].find(timer=>timer.delay===1000).fn();
  assert.equal(await capture,true);assert.equal(h.captured[0].url,'data:image/png;3024x4032');
 }finally{h.restore();}
});

test('classic opt-out still starts camera without waiting for tracking',async()=>{
 const h=harness(false);try{
  await h.booth.start();assert.equal(canCaptureVideo(h.video,h.states.at(-1)),true);
  [...h.frames.values()][0]();assert.ok(h.draws>0);
 }finally{h.restore();}
});
