import test from 'node:test';
import assert from 'node:assert/strict';
import {livePerformance,screenStamp,screenChanged,modelDrawingSize} from '../src/engine/livePerformance.js';
import {inferenceFrame} from '../src/engine/inferenceFrame.js';
import {CAMERA_FRAME} from '../src/slotmachinev5/polaroidLayout.js';
import {createWorkerSegmenter} from '../src/engine/segmenterWorker.js';

test('mobile preview reduces texture traffic without reducing photo export dimensions',()=>{
 const mobile=livePerformance(true),desktop=livePerformance(false);
 assert.ok(mobile.screenWidth*mobile.screenHeight*mobile.fps<=1080*1440*60/8);
 assert.equal(mobile.shadows,false);
 assert.equal(mobile.previewWidth/mobile.previewHeight,CAMERA_FRAME.width/CAMERA_FRAME.height);
 assert.deepEqual(CAMERA_FRAME,{width:1080,height:1440});
 for(const profile of [mobile,desktop]){
  const frame=inferenceFrame(1280,720,3/4,profile.inferenceEdge);
  assert.equal(frame.height,profile.inferenceEdge);
  assert.equal(frame.width/frame.height,3/4);
  assert.ok(frame.sx>=0&&frame.sx+frame.sw<=1280);
 }
});

test('screen uploads follow new camera frames, source switches and frozen photo changes',()=>{
 const source={boothFrame:1},first=screenStamp(source,null);
 assert.equal(screenChanged(null,first),true);
 assert.equal(screenChanged(first,screenStamp(source,null)),false);
 source.boothFrame++;
 assert.equal(screenChanged(first,screenStamp(source,null)),true);
 assert.equal(screenChanged(first,screenStamp({boothFrame:1},null)),true);
 assert.equal(screenChanged(first,screenStamp(source,{})),true);
 const idle={width:1080},frozen={};
 assert.equal(screenChanged(screenStamp(idle,frozen),screenStamp(idle,frozen)),false);
});

test('slow segmentation never queues camera frames and releases a bitmap when stopped',async()=>{
 const oldWorker=globalThis.Worker,oldBitmap=globalThis.createImageBitmap;
 let worker,resolveBitmap,closed=0,bitmapCalls=0,options;
 class FakeWorker{
  constructor(){worker=this;this.messages=[];}
  postMessage(message){this.messages.push(message);}
  terminate(){this.terminated=true;}
 }
 globalThis.Worker=FakeWorker;
 globalThis.createImageBitmap=(...args)=>{bitmapCalls++;options=args.at(-1);return new Promise(resolve=>{resolveBitmap=resolve;});};
 let segmenter;
 try{
  const ready=createWorkerSegmenter({wasm:'test',models:['selfie'],inferenceEdge:256});
  worker.onmessage({data:{type:'ready',kind:'selfie',delegate:'CPU'}});
  segmenter=await ready;segmenter.setFrameAspect(3/4);
  const video={videoWidth:1280,videoHeight:720};let received=0;
  segmenter.segmentForVideo(video,100,()=>received++);
  segmenter.segmentForVideo(video,133,()=>received++);
  assert.equal(bitmapCalls,1);assert.equal(options.resizeHeight,256);
  resolveBitmap({close(){closed++;}});await Promise.resolve();
  assert.equal(worker.messages.filter(message=>message.type==='frame').length,1);
  segmenter.segmentForVideo(video,166,()=>received++);assert.equal(bitmapCalls,1);
  worker.onmessage({data:{type:'mask',width:1,height:1,alpha:new Uint8Array([255]),capturedAt:100}});
  assert.equal(received,1);
  segmenter.segmentForVideo(video,200,()=>received++);assert.equal(bitmapCalls,2);
  segmenter.close();resolveBitmap({close(){closed++;}});await Promise.resolve();
  assert.equal(closed,1);assert.equal(worker.terminated,true);
 }finally{segmenter?.close();globalThis.Worker=oldWorker;globalThis.createImageBitmap=oldBitmap;}
});

test('3D model uses native physical phone pixels independently of the smaller video preview',()=>{
 // A 360 CSS-pixel Android display at 3x needs a 1080px model canvas.
 assert.deepEqual(modelDrawingSize(360,696,3),{width:1080,height:2088});
 assert.deepEqual(modelDrawingSize(393,780,2.75),{width:1081,height:2145});
 assert.deepEqual(modelDrawingSize(780,393,2.75),{width:2145,height:1081});
 assert.deepEqual(modelDrawingSize(360,696,1),{width:360,height:696});
 const limited=modelDrawingSize(1024,2048,4,4096);
 assert.deepEqual(limited,{width:2048,height:4096});
 assert.ok(livePerformance(true).previewWidth<modelDrawingSize(360,696,3).width);
});
