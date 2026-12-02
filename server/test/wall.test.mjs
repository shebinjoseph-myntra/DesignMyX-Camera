import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createApp} from '../index.mjs';
import {prepareLaptopStorage} from '../laptop-storage.mjs';
import {listenLocal} from '../local-listener.mjs';
import {wallBatch,collageSlots} from '../../src/wallLayout.js';
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC0lEQVR42mP8/x8AAwMCAO+aRZkAAAAASUVORK5CYII=';
const access=crypto.randomBytes(18).toString('base64url');
async function fixture(maxPhotos=250) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'v5-review-')),distDir=path.join(root,'dist'),dataDir=path.join(root,'data');
  fs.mkdirSync(distDir);fs.writeFileSync(path.join(distDir,'index.html'),'<html>V5</html>');
  let server,base;
  const boot=async()=>{server=createApp({dataDir,distDir,maxPhotos,moderatorKey:access});await new Promise(resolve=>listenLocal(server,0,resolve));base=`http://127.0.0.1:${server.address().port}`;};
  const stop=()=>new Promise(resolve=>server.close(resolve));
  await boot();
  return {dataDir,address:()=>server.address(),request:(url,options)=>fetch(base+url,options),restart:async()=>{await stop();await boot();},cleanup:async()=>{await stop();fs.rmSync(root,{recursive:true,force:true});}};
}
const payload=(name='Sample attendee')=>({id:crypto.randomUUID(),token:crypto.randomUUID(),name,image,thumbnail:image});
const post=body=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
async function signIn(f) {
  const res=await f.request('/api/moderator/session',post({key:access}));assert.equal(res.status,200);
  const cookie=res.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);
  return cookie.split(';')[0];
}
const change=(cookie,status)=>({method:'PATCH',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({status})});

test('camera, moderation and wall entry URLs are served together without exposing runtime storage',async()=>{
  const f=await fixture();
  try{
    for(const route of ['/','/camera','/camera/','/wall','/wall/','/moderate','/moderate/']){
      const response=await f.request(route);
      assert.equal(response.status,200,route);assert.match(response.headers.get('content-type'),/text\/html/);
      assert.equal(await response.text(),'<html>V5</html>');
    }
    for(const route of ['/data/.moderator-key','/.env','/server/index.mjs'])assert.equal((await f.request(route)).status,404);
    assert.equal((await f.request('/api/moderator/attendees')).status,401);
  }finally{await f.cleanup();}
});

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


test('approval physically moves the complete attendee folder and restores it without losing the photo or name',async()=>{
  const f=await fixture(),entry=payload('Folder test attendee');
  const find=folder=>fs.readdirSync(path.join(f.dataDir,folder)).find(name=>name.endsWith(entry.id));
  try{
    const cookie=await signIn(f);
    assert.equal((await f.request('/api/attendees',post(entry))).status,201);
    const name=find('Pending');assert.ok(name);
    const pending=path.join(f.dataDir,'Pending',name);
    assert.ok(fs.existsSync(path.join(pending,'photo.png')));assert.ok(fs.existsSync(path.join(pending,'thumbnail.png')));
    assert.equal(JSON.parse(fs.readFileSync(path.join(pending,'details.json'))).name,entry.name);
    for(const [status,folder,previous] of [['approved','Approved','Pending'],['hidden','Hidden','Approved'],['pending','Pending','Hidden'],['approved','Approved','Pending']]){
      assert.equal((await f.request(`/api/moderator/attendees/${entry.id}`,change(cookie,status))).status,200);
      assert.equal(find(previous),undefined);assert.equal(find(folder),name);
      const directory=path.join(f.dataDir,folder,name),details=JSON.parse(fs.readFileSync(path.join(directory,'details.json')));
      assert.equal(details.status,status);assert.equal(details.name,entry.name);
      assert.deepEqual(fs.readFileSync(path.join(directory,'photo.png')),Buffer.from(image.split(',')[1],'base64'));
      assert.ok(fs.existsSync(path.join(directory,'thumbnail.png')));
    }
    await f.restart();assert.equal((await (await f.request('/api/attendees')).json()).photos[0].id,entry.id);
    assert.equal((await f.request(`/api/attendees/${entry.id}`,{method:'DELETE',headers:{Authorization:`Bearer ${entry.token}`}})).status,200);
    assert.equal(find('Approved'),undefined);
  }finally{await f.cleanup();}
});

test('folder location is recovered after a restart if a move completed before metadata was updated',async()=>{
  const f=await fixture(),entry=payload();
  try{
    await f.request('/api/attendees',post(entry));
    const name=fs.readdirSync(path.join(f.dataDir,'Pending'))[0];
    fs.renameSync(path.join(f.dataDir,'Pending',name),path.join(f.dataDir,'Approved',name));
    await f.restart();
    assert.equal((await (await f.request('/api/attendees')).json()).photos[0].id,entry.id);
    assert.equal(JSON.parse(fs.readFileSync(path.join(f.dataDir,'Approved',name,'details.json'))).status,'approved');
  }finally{await f.cleanup();}
});


test('first laptop launch copies existing data and access code without overwriting an existing Desktop event',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'v5-laptop-import-'));
  try{
    const legacy=path.join(root,'old'),destination=path.join(root,'Desktop','DesignMYX Photos'),entry=payload();
    fs.mkdirSync(legacy);fs.writeFileSync(path.join(legacy,'.moderator-key'),access);
    fs.writeFileSync(path.join(legacy,entry.id+'.json'),JSON.stringify({id:entry.id,name:entry.name,ext:'png',status:'pending'}));
    fs.writeFileSync(path.join(legacy,entry.id+'.png'),Buffer.from(image.split(',')[1],'base64'));
    fs.writeFileSync(path.join(legacy,'unrelated.txt'),'not event data');
    assert.equal(prepareLaptopStorage(legacy,destination),true);
    assert.equal(fs.readFileSync(path.join(destination,'.moderator-key'),'utf8'),access);
    assert.ok(fs.existsSync(path.join(destination,entry.id+'.png')));
    assert.ok(fs.existsSync(path.join(legacy,entry.id+'.png')),'previous storage remains a backup');
    assert.equal(fs.existsSync(path.join(destination,'unrelated.txt')),false);
    fs.writeFileSync(path.join(destination,'.moderator-key'),'keep-existing-code');
    assert.equal(prepareLaptopStorage(legacy,destination),false);
    assert.equal(fs.readFileSync(path.join(destination,'.moderator-key'),'utf8'),'keep-existing-code');
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});


test('laptop listener binds only to the loopback interface',async()=>{
  const f=await fixture();
  try{assert.equal(f.address().address,'127.0.0.1');assert.notEqual(f.address().address,'0.0.0.0');assert.equal((await f.request('/api/health')).status,200);}
  finally{await f.cleanup();}
});

test('Floating MYX cycles every approved photo across a 503-person roster and keeps the centre clear',()=>{
  const photos=Array.from({length:503},(_,index)=>({id:String(index)}));
  for(const size of [24,36,48]){
    const settings={photosPerPage:size},seen=[];
    const pages=Math.ceil(photos.length/size);
    for(let page=0;page<pages;page++){
      const batch=wallBatch(photos,page,'myx',settings);
      seen.push(...batch.photos.map(photo=>photo.id));
      const slots=collageSlots(batch.photos.length);
      assert.equal(slots.length,batch.photos.length);
      assert.ok(slots.every(([x,y])=>!(x>39&&x<61&&y>30&&y<70)));
    }
    assert.equal(new Set(seen).size,503);
    assert.equal(seen.length,503);
    assert.deepEqual(wallBatch(photos,pages,'myx',settings).photos,wallBatch(photos,0,'myx',settings).photos);
  }
});
