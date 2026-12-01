import test from 'node:test';
import assert from 'node:assert/strict';
import {captureDimensions} from '../src/engine/captureDimensions.js';
import {capturePhotoSource,cameraConstraints} from '../src/engine/photoSource.js';
import {polaroidLayout} from '../src/slotmachinev5/polaroidLayout.js';
import {createWorkerSegmenter} from '../src/engine/segmenterWorker.js';

const photoRequest={aspect:3/4,maxLongEdge:2592};
test('saved photo preserves source detail through portrait crop without repeated enlargement',()=>{
 for(const [source,expected] of [
  [{videoWidth:1280,videoHeight:720},{width:540,height:720}],
  [{videoWidth:1920,videoHeight:1080},{width:810,height:1080}],
  [{width:1440,height:1920},{width:1440,height:1920}],
  [{width:3000,height:4000},{width:1944,height:2592}]
 ]){
  const capture=captureDimensions(source,photoRequest);assert.deepEqual(capture,expected);
  const layout=polaroidLayout(capture);
  assert.ok(layout.photo.width<=capture.width&&layout.photo.height<=capture.height,'The print must not upscale the photo');
  assert.equal(layout.width/layout.height,2/3);assert.equal(layout.photo.width/layout.photo.height,3/4);
 }
 assert.equal(cameraConstraints(true).height.ideal,1920);
 assert.equal(cameraConstraints(false).width.ideal,1920);
 assert.equal(polaroidLayout({width:1944,height:2592}).width,2160);
});

test('native still capture requests full photo capabilities and releases decoded pixels',async()=>{
 const oldCapture=globalThis.ImageCapture,oldBitmap=globalThis.createImageBitmap;let selected,closed=0;
 const track={},bitmap={width:3000,height:4000,close(){closed++;}};
 globalThis.ImageCapture=class{constructor(value){assert.equal(value,track);}async getPhotoCapabilities(){return {imageWidth:{max:3000},imageHeight:{max:4000}};}async takePhoto(settings){selected=settings;return new Blob(['photo']);}};
 globalThis.createImageBitmap=async()=>bitmap;
 try{
  const result=await capturePhotoSource(track,{videoWidth:1280,videoHeight:720});
  assert.equal(result.still,true);assert.equal(result.source,bitmap);
  assert.deepEqual(selected,{imageWidth:3000,imageHeight:4000});result.close();assert.equal(closed,1);
 }finally{globalThis.ImageCapture=oldCapture;globalThis.createImageBitmap=oldBitmap;}
});

test('unsupported or failed native still capture falls back to source video pixels',async()=>{
 const oldCapture=globalThis.ImageCapture,oldBitmap=globalThis.createImageBitmap;
 const video={videoWidth:1920,videoHeight:1080};
 try{
  globalThis.ImageCapture=undefined;
  assert.equal((await capturePhotoSource({},video)).source,video);
  globalThis.createImageBitmap=async()=>{};
  globalThis.ImageCapture=class{async getPhotoCapabilities(){throw new Error('Unsupported');}async takePhoto(){throw new Error('Unsupported');}};
  const fallback=await capturePhotoSource({},video);assert.equal(fallback.still,false);assert.equal(fallback.source,video);
 }finally{globalThis.ImageCapture=oldCapture;globalThis.createImageBitmap=oldBitmap;}
});

test('timed-out still capture falls back and closes an image arriving late',async()=>{
 const oldCapture=globalThis.ImageCapture,oldBitmap=globalThis.createImageBitmap;let finish,closed=0;
 globalThis.ImageCapture=class{async getPhotoCapabilities(){return {};}takePhoto(){return new Promise(resolve=>finish=resolve);}};
 globalThis.createImageBitmap=async()=>({close(){closed++;}});
 try{
  const video={videoWidth:1920,videoHeight:1080};
  const result=await capturePhotoSource({},video,{timeoutMs:5});assert.equal(result.still,false);
  finish(new Blob(['late']));await new Promise(setImmediate);assert.equal(closed,1);
 }finally{globalThis.ImageCapture=oldCapture;globalThis.createImageBitmap=oldBitmap;}
});

test('still-photo segmentation waits for in-flight video and uses the still image crop',async()=>{
 const oldWorker=globalThis.Worker,oldBitmap=globalThis.createImageBitmap;let worker;
 globalThis.Worker=class{constructor(){worker=this;this.messages=[];}postMessage(message){this.messages.push(message);}terminate(){}};
 globalThis.createImageBitmap=async()=>({close(){}});
 let segmenter;
 try{
  const ready=createWorkerSegmenter({wasm:'test',models:['selfie'],inferenceEdge:256});worker.onmessage({data:{type:'ready',kind:'selfie',delegate:'GPU'}});segmenter=await ready;
  segmenter.segmentForVideo({videoWidth:1920,videoHeight:1080},1,()=>{});await Promise.resolve();
  const still=segmenter.segmentStill({width:3000,height:4000},2,3/4);
  assert.equal(segmenter.segmentForVideo({videoWidth:1920,videoHeight:1080},3,()=>{}),false);
  assert.equal(worker.messages.filter(message=>message.type==='frame').length,1);
  worker.onmessage({data:{type:'mask',width:1,height:1,alpha:new Uint8Array([255])}});await new Promise(setImmediate);
  const frame=worker.messages.at(-1);assert.equal(frame.resetHistory,true);
  assert.deepEqual(frame.region,{x:0,y:0,width:1,height:1});
  worker.onmessage({data:{type:'mask',width:1,height:1,alpha:new Uint8Array([255]),region:frame.region}});
  const result=await still;assert.equal(result.personAlpha[0],255);
  assert.equal(segmenter.segmentForVideo({videoWidth:1920,videoHeight:1080},performance.now()+10,()=>{}),true);
 }finally{segmenter?.close();globalThis.Worker=oldWorker;globalThis.createImageBitmap=oldBitmap;}
});

test('download encodes the final photo once with high JPEG quality',async()=>{
 const {exportCanvas}=await import('../src/slotbooth/capture.js');let calls=0;
 const canvas={width:2160,height:3240,toBlob(callback,type,quality){calls++;assert.equal(type,'image/jpeg');assert.equal(quality,.97);callback(new Blob(['jpeg'],{type}));}};
 const result=await exportCanvas(canvas);
 assert.equal(calls,1);assert.equal(result.width,2160);assert.equal(result.height,3240);URL.revokeObjectURL(result.url);
});
