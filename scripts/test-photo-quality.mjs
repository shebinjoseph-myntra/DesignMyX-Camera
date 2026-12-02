import test from 'node:test';
import assert from 'node:assert/strict';
import {captureDimensions} from '../src/engine/captureDimensions.js';
import {cameraConstraints,maximizeCameraResolution,previewDimensions,containRect} from '../src/engine/photoSource.js';
import {polaroidLayout} from '../src/slotmachinev5/polaroidLayout.js';
import {composePolaroid} from '../src/slotmachinev5/polaroid.js';

test('every source pixel and native aspect survive inside the adaptive Polaroid border',()=>{
 for(const source of [{width:1280,height:720},{width:1920,height:1080},{width:1440,height:1920},{width:3024,height:4032},{width:7680,height:4320}]){
  assert.deepEqual(captureDimensions(source),source);
  const layout=polaroidLayout(source);
  assert.equal(layout.photo.width,source.width);assert.equal(layout.photo.height,source.height);
  assert.equal(layout.photo.width/layout.photo.height,source.width/source.height);
  assert.equal(layout.width,source.width+layout.pad*2);
  assert.equal(layout.height,source.height+layout.pad+layout.bottom);
 }
 const requested=cameraConstraints();assert.equal(requested.resizeMode.ideal,'none');
 assert.equal(requested.aspectRatio,undefined);assert.equal(requested.width.exact,undefined);
});

test('maximum source mode is negotiated from device capabilities with graceful fallback',async()=>{
 let selected;
 const track={getSettings:()=>({width:1920,height:1080}),getCapabilities:()=>({width:{max:3840},height:{max:2160},resizeMode:['none','crop-and-scale']}),applyConstraints:async constraints=>{selected=constraints;}};
 await maximizeCameraResolution(track);assert.equal(selected.width.ideal,3840);assert.equal(selected.height.ideal,2160);assert.equal(selected.resizeMode,'none');
 await maximizeCameraResolution({...track,applyConstraints:async()=>{throw new Error('Unavailable');}});
 await maximizeCameraResolution({...track,getCapabilities(){throw new Error('Unavailable');}});
});

test('live and frozen images fit in the pod with the same full framing',()=>{
 for(const source of [{width:1920,height:1080},{width:1080,height:1920},{width:4032,height:3024}]){
  const preview=previewDimensions(source,720);
  assert.ok(Math.max(preview.width,preview.height)<=720);
  const live=containRect(preview.width,preview.height,540,720);
  const frozen=containRect(source.width,source.height,540,720);
  // Rounding the display-only copy must not change framing by a visible pixel.
  for(const key of ['dx','dy','dw','dh'])assert.ok(Math.abs(live[key]-frozen[key])<1);
  assert.ok(frozen.dx>=0&&frozen.dy>=0&&frozen.dw<=540&&frozen.dh<=720);
 }
});

test('Polaroid compositor copies the photo at 1:1 with no recrop, rescale or filter',async()=>{
 const oldDocument=globalThis.document;const calls=[];
 const source={width:1920,height:1080};
 const context=new Proxy({drawImage(...args){calls.push(args);},createLinearGradient(){return {addColorStop(){}};},measureText(){return {width:100};}},{get:(target,key)=>target[key]||(()=>{})});
 const canvas={getContext:()=>context};
 globalThis.document={createElement:()=>canvas};
 try{
  const result=await composePolaroid(source);
  const layout=polaroidLayout(source);
  assert.deepEqual(calls,[[source,layout.pad,layout.pad]]);
  assert.equal(result.width,layout.width);assert.equal(result.height,layout.height);
  assert.equal(Object.hasOwn(context,'filter'),false);
 }finally{globalThis.document=oldDocument;}
});

test('lossless download preserves final dimensions without JPEG recompression',async()=>{
 const {exportCanvas}=await import('../src/slotbooth/capture.js');let calls=0;
 const canvas={width:2134,height:1720,toBlob(callback,type){calls++;assert.equal(type,'image/png');callback(new Blob(['png'],{type}));}};
 const result=await exportCanvas(canvas,{type:'image/png'});
 assert.equal(calls,1);assert.equal(result.width,2134);assert.equal(result.height,1720);assert.equal(result.blob.type,'image/png');URL.revokeObjectURL(result.url);
});


test('moments default to high-quality JPEG with native dimensions and one encoding pass',async()=>{
 const {exportMomentCard}=await import('../src/slotmachinev5/momentExport.js');let calls=0;
 const canvas={width:4480,height:6200,toBlob(callback,type,quality){calls++;assert.equal(type,'image/jpeg');assert.equal(quality,.95);callback(new Blob(['jpg'],{type}));}};
 const result=await exportMomentCard(canvas);
 assert.equal(calls,1);assert.equal(result.width,4480);assert.equal(result.height,6200);assert.equal(result.extension,'jpg');assert.equal(result.blob.type,'image/jpeg');URL.revokeObjectURL(result.url);
});

test('legacy format arguments cannot switch moments away from full-resolution JPEG',async()=>{
 const {exportMomentCard}=await import('../src/slotmachinev5/momentExport.js');
 const canvas={width:4480,height:6200,toBlob(callback,type,quality){assert.equal(type,'image/jpeg');assert.equal(quality,.95);callback(new Blob(['jpg'],{type}));}};
 const result=await exportMomentCard(canvas,'png');
 assert.equal(result.width,4480);assert.equal(result.height,6200);assert.equal(result.extension,'jpg');assert.equal(result.blob.type,'image/jpeg');URL.revokeObjectURL(result.url);
});
