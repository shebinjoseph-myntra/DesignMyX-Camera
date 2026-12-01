import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createApp} from '../index.mjs';
import {wallBatch,collageSlots} from '../../src/wallLayout.js';
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC0lEQVR42mP8/x8AAwMCAO+aRZkAAAAASUVORK5CYII=';
const access=crypto.randomBytes(18).toString('base64url');
async function fixture(maxPhotos=250) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'v5-review-')),distDir=path.join(root,'dist'),dataDir=path.join(root,'data');
  fs.mkdirSync(distDir);fs.writeFileSync(path.join(distDir,'index.html'),'<html>V5</html>');
  let server,base;
  const boot=async()=>{server=createApp({dataDir,distDir,maxPhotos,moderatorKey:access});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base=`http://127.0.0.1:${server.address().port}`;};
  const stop=()=>new Promise(resolve=>server.close(resolve));
  await boot();
  return {dataDir,request:(url,options)=>fetch(base+url,options),restart:async()=>{await stop();await boot();},cleanup:async()=>{await stop();fs.rmSync(root,{recursive:true,force:true});}};
}
const payload=(name='Sample attendee')=>({id:crypto.randomUUID(),token:crypto.randomUUID(),name,image,thumbnail:image});
const post=body=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
async function signIn(f) {
  const res=await f.request('/api/moderator/session',post({key:access}));assert.equal(res.status,200);
  const cookie=res.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);
  return cookie.split(';')[0];
}
const change=(cookie,status)=>({method:'PATCH',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({status})});

test('moderation gates metadata and originals/thumbnails, persists decisions, and protects moderator routes',async()=>{
  const f=await fixture(1),submission=payload();
  try{
    assert.equal((await f.request('/moderate')).status,200);
    assert.equal((await f.request('/api/moderator/attendees')).status,401);
    assert.equal((await f.request('/api/moderator/session',post({key:'wrong'}))).status,401);
    const cookie=await signIn(f);
    assert.equal((await f.request('/api/attendees',post({...submission,name:' '}))).status,400);
    assert.equal((await f.request('/api/attendees',post({...submission,thumbnail:'data:image/png;base64,YmFk'}))).status,400);
    const upload=await f.request('/api/attendees',post(submission));assert.equal(upload.status,201);assert.equal((await upload.json()).status,'pending');
    assert.equal((await f.request('/api/attendees',post(submission))).status,200);
    assert.equal((await f.request('/api/attendees',post({...submission,token:crypto.randomUUID()}))).status,409);
    assert.equal((await f.request('/api/attendees',post(payload()))).status,507);
    assert.equal((await (await f.request('/api/attendees')).json()).photos.length,0);
    for(const suffix of ['.png','.thumb.png'])assert.equal((await f.request(`/photos/${submission.id}${suffix}`)).status,404);
    assert.equal((await f.request(`/api/moderator/photos/${submission.id}`)).status,401);
    assert.equal((await f.request(`/api/moderator/photos/${submission.id}`,{headers:{Cookie:cookie}})).status,200);
    const list=await (await f.request('/api/moderator/attendees',{headers:{Cookie:cookie}})).json();
    assert.deepEqual(list.counts,{pending:1,approved:0,hidden:0});assert.equal(list.photos[0].tokenHash,undefined);assert.equal(list.photos[0].token,undefined);
    assert.equal((await f.request(`/api/moderator/attendees/${submission.id}`,change('','approved'))).status,401);
    assert.equal((await f.request(`/api/moderator/attendees/${submission.id}`,change(cookie,'unknown'))).status,400);
    assert.equal((await f.request(`/api/moderator/attendees/${submission.id}`,{...change(cookie,'approved'),headers:{...change(cookie,'approved').headers,'Sec-Fetch-Site':'cross-site'}})).status,403);
    assert.equal((await f.request(`/api/moderator/attendees/${submission.id}`,change(cookie,'approved'))).status,200);
    const wall=await (await f.request('/api/attendees')).json();assert.equal(wall.photos.length,1);assert.match(wall.photos[0].url,/\.thumb\.png$/);assert.equal(wall.photos[0].tokenHash,undefined);
    assert.equal((await f.request(wall.photos[0].url)).status,200);assert.equal((await f.request(wall.photos[0].fullUrl)).status,200);
    await f.restart();assert.equal((await (await f.request('/api/attendees')).json()).photos.length,1);
    assert.equal((await f.request('/api/moderator/attendees',{headers:{Cookie:cookie}})).status,401,'restart invalidates sessions');
    const secondCookie=await signIn(f);
    assert.equal((await f.request(`/api/moderator/attendees/${submission.id}`,change(secondCookie,'hidden'))).status,200);
    assert.equal((await (await f.request('/api/attendees')).json()).photos.length,0);
    assert.equal((await f.request(wall.photos[0].url)).status,404);assert.equal((await f.request(wall.photos[0].fullUrl)).status,404);
    await f.restart();assert.equal((await (await f.request('/api/attendees')).json()).photos.length,0);
    assert.equal((await f.request(`/api/attendees/${submission.id}`,{method:'DELETE'})).status,403);
    assert.equal((await f.request(`/api/attendees/${submission.id}`,{method:'DELETE',headers:{Authorization:`Bearer ${submission.token}`}})).status,200);
    assert.equal(fs.readdirSync(f.dataDir).filter(n=>n.startsWith(submission.id)).length,0);
    assert.equal((await f.request('/data/'+submission.id+'.json')).status,404);
  }finally{await f.cleanup();}
});

test('200 submissions remain private until approved; every approved photo rotates without duplicates or missing slots',async()=>{
  const f=await fixture();
  try{
    const cookie=await signIn(f);
    for(let i=0;i<200;i++) {
      const entry=payload(`Attendee ${i+1}`);assert.equal((await f.request('/api/attendees',post(entry))).status,201);
      assert.equal((await f.request(`/api/moderator/attendees/${entry.id}`,change(cookie,'approved'))).status,200);
    }
    const wall=await (await f.request('/api/attendees')).json();assert.equal(wall.photos.length,200);
    const queue=await (await f.request('/api/moderator/attendees',{headers:{Cookie:cookie}})).json();assert.equal(queue.counts.approved,200);
    for(const size of [24,36,48]) {
      const settings={...wall.settings,photosPerPage:size},seen=[];
      for(let page=0;page<Math.ceil(200/size);page++) {
        const batch=wallBatch(wall.photos,page,'myx',settings);assert.ok(batch.photos.length<=size);seen.push(...batch.photos.map(p=>p.id));
        const positions=collageSlots(batch.photos.length);assert.equal(positions.length,batch.photos.length);
        assert.equal(new Set(positions.map(p=>p.slice(0,2).join(','))).size,positions.length);
        assert.ok(positions.every(([x,y,tilt])=>Number.isFinite(tilt) && x>2 && x<98 && y>8 && y<92));
      }
      assert.equal(seen.length,200);assert.equal(new Set(seen).size,200);
    }
    const settings={layout:'gallery',photosPerPage:48,rotationSeconds:10,showNames:false,showCount:false,showRibbons:false};
    assert.equal((await f.request('/api/moderator/settings',{method:'PATCH',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(settings)})).status,200);
    await f.restart();assert.deepEqual((await (await f.request('/api/attendees')).json()).settings,settings);
    assert.equal(wallBatch(wall.photos,0,'gallery',settings).photos.length,24);
  }finally{await f.cleanup();}
});

test('unmoderated legacy records migrate to pending without losing images; config files are not treated as photos',async()=>{
  const f=await fixture();
  try{
    const entry=payload();fs.writeFileSync(path.join(f.dataDir,entry.id+'.png'),Buffer.from(image.split(',')[1],'base64'));
    fs.writeFileSync(path.join(f.dataDir,entry.id+'.json'),JSON.stringify({id:entry.id,name:entry.name,ext:'png',createdAt:Date.now(),tokenHash:crypto.createHash('sha256').update(entry.token).digest('hex')}));
    await f.restart();assert.equal((await (await f.request('/api/attendees')).json()).photos.length,0);
    const cookie=await signIn(f),queue=await (await f.request('/api/moderator/attendees',{headers:{Cookie:cookie}})).json();assert.equal(queue.counts.pending,1);
    assert.equal((await f.request(`/api/moderator/photos/${entry.id}`,{headers:{Cookie:cookie}})).status,200);
  }finally{await f.cleanup();}
});
