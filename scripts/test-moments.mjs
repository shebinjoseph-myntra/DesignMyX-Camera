import test from 'node:test';
import assert from 'node:assert/strict';
import {waitForShutter} from '../src/engine/shutterClock.js';
import {TIMER_OPTIONS,validTimer} from '../src/slotmachine/shared/scenePreferences.js';
import {nextDelay,delayReadout} from '../src/slotmachinev5/delayState.js';
import {normalizeMomentCaption,drawMomentCaption} from '../src/slotmachinev5/momentCaption.js';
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
 const ctx={images,words,transforms,setTransform(...args){transforms.push(args);},drawImage(...args){images.push(args);},save(){},restore(){},fillRect(){},fillText(text){words.push(text);},measureText(text){const size=parseFloat(this.font?.split(' ')[1])||10;return {width:text.length*size*.5};}};
 return ctx;
}
test('custom caption uses the same display font and introduces no event branding',()=>{
 const ctx=context();drawMomentCaption(ctx,{width:1440,top:1500,bottom:400,caption:'Wow moment'});
 assert.deepEqual(ctx.words,['Wow moment']);assert.match(ctx.font,/Booth Display/);
 assert.equal(ctx.words.some(word=>/designmyx|myntra|attending/i.test(word)),false);
 const blank=context();drawMomentCaption(blank,{width:1440,top:1500,bottom:400,caption:''});assert.deepEqual(blank.words,[]);
 assert.equal(normalizeMomentCaption('  My\n happy  moment  '),'My happy moment');
 assert.equal(Array.from(normalizeMomentCaption('🙂'.repeat(150))).length,120);
});

test('caption preview and download use the same source and caption; only the display copy is scaled',()=>{
 const source={width:3840,height:2160},native=context(),preview=context();
 const full={getContext:()=>native},small={getContext:()=>preview};
 renderMomentCard(full,source,'A moment to remember');renderMomentCard(small,source,'A moment to remember',640);
 const layout=polaroidLayout(source);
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
