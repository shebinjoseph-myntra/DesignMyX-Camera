import test from 'node:test';
import assert from 'node:assert/strict';
import {waitForShutter} from '../src/engine/shutterClock.js';
import {TIMER_OPTIONS,validTimer} from '../src/slotmachine/shared/scenePreferences.js';
import {nextDelay,delayReadout} from '../src/slotmachinev5/delayState.js';
import {normalizeMomentCaption,drawMomentCaption} from '../src/slotmachinev5/momentCaption.js';
import {momentTimestamp} from '../src/slotmachinev5/momentBrand.js';
import {renderMomentCard} from '../src/slotmachinev5/momentCard.js';
import {polaroidLayout} from '../src/slotmachinev5/polaroidLayout.js';

test('zero delay is a real option and reaches the shutter without sleeping',async()=>{
 assert.equal(validTimer(0),0);assert.equal(TIMER_OPTIONS[0],0);assert.equal(nextDelay(0),1);
 let sleeps=0;const ticks=[];
 assert.equal(await waitForShutter({seconds:0,onTick:n=>ticks.push(n),sleep:async()=>sleeps++}),true);
 assert.equal(sleeps,0);assert.deepEqual(ticks,[0]);assert.equal(delayReadout({seconds:0,countdown:true}).mode,'ready');
});

test('countdown uses the deadline rather than accumulating delayed timer callbacks',async()=>{
 let time=0,first=true;const ticks=[];
 await waitForShutter({seconds:3,now:()=>time,onTick:n=>ticks.push(n),sleep:async ms=>{time+=ms+(first?800:0);first=false;}});
 assert.equal(time,3000);assert.deepEqual(ticks,[3,2,1,0]);
});

test('countdown skips missed ticks instead of extending capture, and respects cancellation',async()=>{
 let time=0,first=true;const ticks=[];
 await waitForShutter({seconds:3,now:()=>time,onTick:n=>ticks.push(n),sleep:async ms=>{time+=ms+(first?1500:0);first=false;}});
 assert.equal(time,3000);assert.deepEqual(ticks,[3,1,0]);
 assert.equal(await waitForShutter({seconds:3,isActive:()=>false,sleep:()=>{throw new Error('Must not sleep');}}),false);
});

function context(){
 const images=[],words=[],transforms=[];
 const ctx={images,words,transforms,setTransform(...args){transforms.push(args);},drawImage(...args){images.push(args);},save(){},restore(){},translate(){},rotate(){},beginPath(){},roundRect(){},fill(){},fillRect(){},fillText(text){words.push(text);},measureText(text){const size=parseFloat(this.font?.split(' ')[1])||10;return {width:text.length*size*.5};}};
 return ctx;
}
test('custom caption uses the same display font, left alignment and only guest words',()=>{
 const ctx=context();drawMomentCaption(ctx,{width:1440,top:1500,bottom:400,caption:'Wow moment'});
 assert.deepEqual(ctx.words,['Wow moment']);assert.match(ctx.font,/Booth Display/);assert.equal(ctx.textAlign,'left');
 assert.equal(ctx.words.some(word=>/designmyx|myntra|attending/i.test(word)),false);
 const blank=context();drawMomentCaption(blank,{width:1440,top:1500,bottom:400,caption:''});assert.deepEqual(blank.words,[]);
 assert.equal(normalizeMomentCaption('  My\n happy  moment  '),'My happy moment');
 assert.equal(Array.from(normalizeMomentCaption('🙂'.repeat(150))).length,120);
});

test('caption preview and download use the same source and caption; only the display copy is scaled',()=>{
 const source={width:3840,height:2160},native=context(),preview=context();
 const full={getContext:()=>native},small={getContext:()=>preview};
 const options={capturedAt:Date.UTC(2026,11,1,12,42)};
 renderMomentCard(full,source,'A moment to remember',undefined,options);renderMomentCard(small,source,'A moment to remember',640,options);
 const layout=polaroidLayout(source,{footerRatio:.34});
 assert.equal(full.width,layout.width);assert.equal(full.height,layout.height);assert.equal(small.width,640);
 assert.deepEqual(native.images,[[source,layout.photo.x,layout.photo.y]]);
 assert.deepEqual(preview.images,native.images);assert.deepEqual(preview.words,native.words);
 assert.deepEqual(native.transforms,[[1,0,0,1,0,0]]);assert.ok(preview.transforms[0][0]<1);
 assert.equal(source.width,3840);assert.equal(source.height,2160);
});

test('long captions stay inside the border and cannot paint over the photograph',()=>{
 const top=1080,bottom=356,positions=[];
 const ctx=context();ctx.fillText=function(text,x,y){positions.push({y,size:parseFloat(this.font.split(' ')[1])});};
 drawMomentCaption(ctx,{width:1422,top,bottom,caption:'This is a wonderful moment with all of my favourite people and memories that I will always want to keep close forever.'});
 assert.ok(positions.length<=3);
 for(const {y,size}of positions){assert.ok(y-size*.6>top);assert.ok(y+size*.6<top+bottom);}
});


test('portrait and landscape exports keep native pixels and reserve separate caption and signature areas',()=>{
 for(const source of [{width:3024,height:4032},{width:3840,height:2160},{width:720,height:1280}]){
  const ctx=context(),positions=[],canvas={getContext:()=>ctx},logo={width:715,height:149};
  ctx.fillText=function(text,x,y){positions.push({text,x,y,size:parseFloat(this.font.split(' ')[1])});};
  const capturedAt=Date.UTC(2026,11,1,12,42);
  renderMomentCard(canvas,source,'A lovely moment '.repeat(8),undefined,{capturedAt,logo});
  const layout=polaroidLayout(source,{footerRatio:.34}),top=layout.pad+source.height;
  assert.deepEqual(ctx.images[0],[source,layout.pad,layout.pad]);
  assert.equal(ctx.images[1][0],logo);
  const signature=positions.slice(-2),caption=positions.slice(0,-2);
  assert.equal(signature[0].text,'TAKEN AT DESIGNMYX');
  assert.equal(signature[1].text,momentTimestamp(capturedAt));
  for(const item of caption){assert.ok(item.x<canvas.width*.1);assert.ok(item.y-item.size*.6>top);assert.ok(item.y+item.size*.6<signature[0].y-signature[0].size);}
  assert.ok(signature[1].y+signature[1].size<canvas.height);
 }
});

test('capture time is deterministic across edits and invalid timestamps never become download time',()=>{
 const capturedAt=Date.UTC(2026,11,1,12,42),ctx=context(),canvas={getContext:()=>ctx},source={width:1440,height:1920};
 renderMomentCard(canvas,source,'First caption',640,{capturedAt});const first=ctx.words.at(-1);
 renderMomentCard(canvas,source,'Another caption',640,{capturedAt});assert.equal(ctx.words.at(-1),first);
 assert.match(first,/1 DEC 2026/);assert.equal(momentTimestamp(undefined),'');
});

test('phone tilt is relative, bounded and rotates with screen orientation',async()=>{
 const {mapDeviceTilt}=await import('../src/components/deviceTilt.js');
 const first=mapDeviceTilt({beta:72,gamma:4},null,0);assert.equal(first.x,.5);assert.equal(first.y,.5);
 const moved=mapDeviceTilt({beta:82,gamma:14},first.origin,0);assert.ok(moved.x>.5&&moved.y>.5);
 const capped=mapDeviceTilt({beta:-90,gamma:100},first.origin,0);assert.ok(capped.x<=1&&capped.y>=0);
 assert.equal(mapDeviceTilt({beta:null,gamma:0},null),null);
 const rotated=mapDeviceTilt({beta:82,gamma:14},first.origin,90);assert.equal(rotated.x,.5);assert.equal(rotated.y,.5);
 const sideways=mapDeviceTilt({beta:92,gamma:14},rotated.origin,90);assert.ok(sideways.x>.5);assert.ok(Math.abs(sideways.y-.5)<.001);
 const wrap=mapDeviceTilt({beta:-175,gamma:0},{beta:175,gamma:0,angle:0});assert.ok(wrap.y>.5&&wrap.y<1);
});

test('sensor permission is requested only explicitly and denial falls back safely',async()=>{
 const {requestMotionAccess,motionPermissionNeeded}=await import('../src/components/deviceTilt.js');
 let requests=0;const env={DeviceOrientationEvent:{requestPermission:async()=>{requests++;return 'denied';}}};
 assert.equal(motionPermissionNeeded(env),true);assert.equal(requests,0);
 assert.equal(await requestMotionAccess(env),false);assert.equal(requests,1);
 assert.equal(await requestMotionAccess({}),true);
 assert.equal(await requestMotionAccess({DeviceOrientationEvent:{requestPermission:async()=>{throw new Error('Denied');}}}),false);
});

test('native photo sharing is feature-detected and passes the actual photo file without a target URL',async()=>{
 const {canShareMoment,shareMoment,momentFile}=await import('../src/slotmachinev5/momentSharing.js');
 const file=momentFile({blob:new Blob(['photo'],{type:'image/jpeg'}),extension:'jpg'},123);
 assert.equal(file.name,'my-moment-123.jpg');assert.equal(file.type,'image/jpeg');
 let shared;const nav={canShare:data=>data.files[0]===file,share:async data=>{shared=data;}};
 assert.equal(canShareMoment(file,nav),true);assert.equal(shared,undefined);
 await shareMoment(file,nav);assert.deepEqual(shared,{files:[file]});
 assert.equal(canShareMoment(file,{}),false);
 assert.equal(canShareMoment(file,{share(){},canShare(){throw new Error('Blocked');}}),false);
});

test('native capture freezes, prints, then opens review while retaining the untouched source',async()=>{
 const {completeNativeCapture}=await import('../src/slotbooth/nativeCaptureFlow.js');
 const {flowReducer,initialFlow}=await import('../src/slotbooth/logic.js');
 const {PRINT_MOTION,printPhase}=await import('../src/slotmachinev5/printMotion.js');
 const source={width:3024,height:4032},canvas={width:900,height:1400},events=[],photos=[];
 let state=['START','TICK','CAPTURE'].reduce((s,type)=>flowReducer(s,{type}),initialFlow);
 await completeNativeCapture({source,width:3024,height:4032},{...PRINT_MOTION,renderPrint:(original,time)=>{assert.equal(original,source);assert.ok(Number.isFinite(time));events.push('render');return canvas;},onSound:sound=>events.push(sound)},{alive(){},wait:async ms=>{events.push(ms);if(ms===PRINT_MOTION.printMs)assert.equal(state.state,'developing');},onPhoto:photo=>photos.push(photo),onStage:type=>{events.push(type);state=flowReducer(state,{type});}});
 assert.deepEqual(events,[PRINT_MOTION.freezeMs,'render','CAPTURED','print',PRINT_MOTION.printMs,'DONE']);
 assert.equal(state.state,'done');assert.equal(photos.length,2);
 assert.equal(photos[0].source,source);assert.equal(photos[1].source,source);assert.equal(photos[1].canvas,canvas);
 assert.equal(photos[1].width,3024);assert.equal(photos[1].height,4032);assert.equal(photos[0].capturedAt,photos[1].capturedAt);
 assert.equal(photos[1].blob,undefined);assert.equal(photos[1].url,undefined);
 // The renderer's feed/release timeline completes before the editor is opened.
 assert.equal(printPhase(0).feed,0);assert.equal(printPhase(.7).released,false);
 const completed=printPhase(PRINT_MOTION.printMs/1000-PRINT_MOTION.delay);
 assert.equal(completed.feed,1);assert.equal(completed.release,1);
});

test('cancelling during freeze or paper feed cannot reopen the caption editor',async()=>{
 const {completeNativeCapture}=await import('../src/slotbooth/nativeCaptureFlow.js');
 for(const cancelOnWait of [1,2]){
  let active=true,waits=0;const stages=[];
  await assert.rejects(completeNativeCapture({source:{width:1920,height:1080},width:1920,height:1080},{freezeMs:280,printMs:2700,renderPrint:()=>({width:900,height:500})},{wait:async()=>{if(++waits===cancelOnWait)active=false;},alive(){if(!active)throw new Error('Cancelled');},onPhoto(){},onStage:stage=>stages.push(stage)}),/Cancelled/);
  assert.equal(stages.includes('DONE'),false);
  assert.deepEqual(stages,cancelOnWait===1?[]:['CAPTURED']);
 }
});

test('native direct review remains immediate when a flow has no print renderer',async()=>{
 const {completeNativeCapture}=await import('../src/slotbooth/nativeCaptureFlow.js');const stages=[];
 await completeNativeCapture({source:{width:640,height:480},width:640,height:480},{},{alive(){},wait:()=>{throw new Error('Unexpected delay');},onPhoto(){},onStage:stage=>stages.push(stage)});
 assert.deepEqual(stages,['CAPTURED','DONE']);
});

test('short-phone review reserves measured actions and only scales the display photo',async()=>{
 const {reviewPrintWidth}=await import('../src/slotmachinev5/reviewFit.js');
 for(const viewportHeight of [480,568,600,650,740,844])for(const aspect of [.52,.67,1.5]){
  const occupiedHeight=300,contentWidth=288;
  const width=reviewPrintWidth({viewportHeight,contentWidth,occupiedHeight,aspect});
  assert.ok(width<=contentWidth);assert.ok(width/aspect+occupiedHeight<=viewportHeight-8+.01);
 }
 const common={viewportHeight:568,contentWidth:288,aspect:.6};
 const normal=reviewPrintWidth({...common,occupiedHeight:280});
 const wrapped=reviewPrintWidth({...common,occupiedHeight:360});
 assert.ok(wrapped<normal,'Wrapped text/status reserves more room rather than hiding actions');
 assert.equal(reviewPrintWidth({...common,occupiedHeight:600}),0);
});
