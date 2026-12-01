import test from 'node:test';
import assert from 'node:assert/strict';
import {createRibbonPreviewCache,drawOccludedRibbon,lightweightRibbonsEnabled} from '../src/engine/ribbonPreview.js';

test('cached ribbons update at 15 fps while every 30 fps camera frame remains available',()=>{
 const cache=createRibbonPreviewCache(15);let cameraFrames=0,ribbonFrames=0;
 for(let frame=0;frame<300;frame++){
  cameraFrames++;
  if(cache.shouldRender(frame*1000/30))ribbonFrames++;
 }
 assert.equal(cameraFrames,300);assert.equal(ribbonFrames,150);
});

test('config/resize invalidation and still-photo capture bypass the ribbon cache',()=>{
 const cache=createRibbonPreviewCache(15);
 assert.equal(cache.shouldRender(0),true);assert.equal(cache.shouldRender(20),false);
 cache.invalidate();assert.equal(cache.shouldRender(21),true);
 assert.equal(cache.shouldRender(22,true),true);
 assert.equal(cache.shouldRender(40),false);
 assert.equal(cache.shouldRender(90),true);
});

test('classic comparison link opts out without changing camera preferences',()=>{
 assert.equal(lightweightRibbonsEnabled(''),true);
 assert.equal(lightweightRibbonsEnabled('?release=trial'),true);
 assert.equal(lightweightRibbonsEnabled('?ar=classic'),false);
 assert.equal(lightweightRibbonsEnabled('?ar=classic&diagnostics=1'),false);
});

// A one-pixel Canvas2D reference with premultiplied channels, including feathered edges.
function pixelContext(){
 return {pixel:[0,0,0,0],globalCompositeOperation:'source-over',stack:[],
  clearRect(){this.pixel=[0,0,0,0];},
  save(){this.stack.push(this.globalCompositeOperation);},
  restore(){this.globalCompositeOperation=this.stack.pop();},
  drawImage(image){
   const src=image.pixel,keep=1-src[3];
   this.pixel=this.pixel.map((value,index)=>this.globalCompositeOperation==='destination-out'?value*keep:src[index]+value*keep);
  }
 };
}
const pixel=(red,green,blue,alpha=1)=>({pixel:[red*alpha,green*alpha,blue*alpha,alpha]});
test('masking cached ribbons matches the previous person-over-ribbon result at soft edges',()=>{
 const video=pixel(.2,.45,.8);
 for(const ribbonAlpha of [0,.1,.5,1])for(const maskAlpha of [0,.15,.5,.85,1]){
  const ribbon=pixel(1,.05,.6,ribbonAlpha),mask=pixel(1,1,1,maskAlpha);
  const clipped=pixelContext();drawOccludedRibbon(clipped,ribbon,mask,1,1);
  assert.equal(clipped.globalCompositeOperation,'source-over');
  const lightweight=pixelContext();lightweight.drawImage(video);lightweight.drawImage(clipped);
  const classic=pixelContext();classic.drawImage(video);classic.drawImage(ribbon);classic.drawImage(pixel(.2,.45,.8,maskAlpha));
  for(let channel=0;channel<4;channel++)assert.ok(Math.abs(lightweight.pixel[channel]-classic.pixel[channel])<1e-12);
 }
});
