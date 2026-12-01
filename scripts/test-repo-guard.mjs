import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const guard=fileURLToPath(new URL('./check-repo.mjs',import.meta.url));
function fixture(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'myx-git-guard-'));
  execFileSync('git',['init','--quiet'],{cwd:root});
  const write=(file,content)=>{fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});fs.writeFileSync(path.join(root,file),content);};
  return {write,add:file=>execFileSync('git',['add','--',file],{cwd:root}),check:()=>spawnSync(process.execPath,[guard,'--staged'],{cwd:root,encoding:'utf8'}),cleanup:()=>fs.rmSync(root,{recursive:true,force:true})};
}
test('repository guard permits an empty environment template and bundled binary artwork',()=>{
  const f=fixture();try{f.write('.env.example','MODERATOR_KEY=\n');f.write('public/brand/example.png',Buffer.from([0,1,2]));f.add('.env.example');f.add('public/brand/example.png');assert.equal(f.check().status,0);}finally{f.cleanup();}
});
test('repository guard rejects staged runtime photos and private environment files',()=>{
  for(const file of ['data/guest.jpg','.env.production']){
    const f=fixture();try{f.write(file,'not real data');f.add(file);const result=f.check();assert.equal(result.status,1);assert.match(result.stderr,/runtime data/);}finally{f.cleanup();}
  }
});
test('repository guard reads staged contents even when the working copy was cleaned',()=>{
  const f=fixture();try{
    const fakeToken='gh'+'p_'+'A'.repeat(36);f.write('example.js',fakeToken);f.add('example.js');f.write('example.js','clean working copy');
    const result=f.check();assert.equal(result.status,1);assert.match(result.stderr,/GitHub token/);assert.ok(!result.stderr.includes(fakeToken));
  }finally{f.cleanup();}
});
test('repository guard detects a configured moderator code copied into source without printing it',()=>{
  const f=fixture();try{
    const code=crypto.randomBytes(18).toString('base64url');f.write('data/.moderator-key',code);f.write('example.js',`const note = '${code}';`);f.add('example.js');
    const result=f.check();assert.equal(result.status,1);assert.match(result.stderr,/configured moderator/);assert.ok(!result.stderr.includes(code));
  }finally{f.cleanup();}
});
