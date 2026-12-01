import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.ttf':'font/ttf', '.wasm':'application/wasm', '.cjs':'text/javascript', '.txt':'text/plain' };
const validId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const equal = (a,b) => crypto.timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
const json = (res, status, body) => { res.writeHead(status, { 'Content-Type':'application/json', 'Cache-Control':'no-store' }); res.end(JSON.stringify(body)); };
const statuses = ['pending','approved','hidden'];
const defaultSettings = { layout:'myx', photosPerPage:36, rotationSeconds:20, showNames:true, showCount:true, showRibbons:true };
function validateSettings(input) {
  if (!input || !['myx','gallery'].includes(input.layout) || ![24,36,48].includes(input.photosPerPage) || ![10,15,20,30].includes(input.rotationSeconds) || ['showNames','showCount','showRibbons'].some(key => typeof input[key] !== 'boolean')) return null;
  return Object.fromEntries(Object.keys(defaultSettings).map(key => [key,input[key]]));
}
function writeJson(file, value) { fs.writeFileSync(file+'.tmp',JSON.stringify(value)); fs.renameSync(file+'.tmp',file); }
async function readJson(req, limit = 12*1024*1024) {
  let size=0; const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if (size>limit) { const error=new Error('Request is too large.'); error.status=413; req.resume(); throw error; }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { const error=new Error('Invalid JSON.'); error.status=400; throw error; }
}
function imageData(value, maxBytes) {
  if (typeof value !== 'string') return null;
  const match=/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;
  const buffer=Buffer.from(match[2],'base64');
  const valid=match[1]==='jpeg' ? buffer[0]===255 && buffer[1]===216 && buffer[2]===255 : buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  return valid && buffer.length<=maxBytes ? { buffer, ext:match[1]==='jpeg'?'jpg':'png' } : null;
}

export function createApp({ dataDir=process.env.DATA_DIR || path.join(project,'data'), distDir=path.join(project,'dist'), maxPhotos=Number(process.env.MAX_PHOTOS || 2000), moderatorKey=process.env.MODERATOR_KEY }={}) {
  fs.mkdirSync(dataDir,{recursive:true});
  const keyPath=path.join(dataDir,'.moderator-key');
  if (!moderatorKey) {
    if (!fs.existsSync(keyPath)) fs.writeFileSync(keyPath,crypto.randomBytes(18).toString('base64url'),{mode:0o600,flag:'wx'});
    moderatorKey=fs.readFileSync(keyPath,'utf8').trim();
  }
  if (moderatorKey.length<12) throw new Error('MODERATOR_KEY must contain at least 12 characters.');
  const sessions=new Map(), attempts=new Map();
  const photos=new Map();
  for (const file of fs.readdirSync(dataDir).filter(f=>/^[a-f0-9-]{36}\.json$/.test(f))) {
    const record=JSON.parse(fs.readFileSync(path.join(dataDir,file),'utf8'));
    if (!validId(record.id) || !['jpg','png'].includes(record.ext) || !fs.existsSync(path.join(dataDir,`${record.id}.${record.ext}`))) continue;
    // Previously published files are retained, but require approval for the new moderated wall.
    if (!statuses.includes(record.status)) { record.status='pending'; writeJson(path.join(dataDir,file),record); }
    photos.set(record.id,record);
  }
  const settingsPath=path.join(dataDir,'wall-settings.json');
  let settings=fs.existsSync(settingsPath) ? validateSettings(JSON.parse(fs.readFileSync(settingsPath,'utf8'))) || {...defaultSettings} : {...defaultSettings};
  const sessionToken=req => /(?:^|;\s*)myx_moderator=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  const authorized=req => {
    const token=sessionToken(req), expires=token && sessions.get(hash(token));
    if (!expires) return false;
    if (expires<Date.now()) { sessions.delete(hash(token)); return false; }
    return true;
  };
  const publicPhoto=record=>({ id:record.id, name:record.name, createdAt:record.createdAt, approvedAt:record.approvedAt,
    url:`/photos/${record.id}${record.thumbExt?'.thumb':''}.${record.thumbExt || record.ext}`, fullUrl:`/photos/${record.id}.${record.ext}` });
  const moderatorPhoto=record=>({ id:record.id,name:record.name,createdAt:record.createdAt,status:record.status,
    url:`/api/moderator/photos/${record.id}?size=thumb`,fullUrl:`/api/moderator/photos/${record.id}` });
  const updateRecord=(record,patch)=>{ const updated={...record,...patch};writeJson(path.join(dataDir,`${record.id}.json`),updated);photos.set(record.id,updated);return updated; };
  function serveFile(req,res,file) {
    fs.stat(file,(error,stat)=>{
      if (error || !stat.isFile()) return json(res,404,{message:'Not found.'});
      res.writeHead(200,{'Content-Type':mime[path.extname(file)] || 'application/octet-stream','Content-Length':stat.size,'Cache-Control':'no-store'});
      if (req.method==='HEAD') return res.end();
      const stream=fs.createReadStream(file);stream.on('error',()=>res.destroy());stream.pipe(res);
    });
  }
  return http.createServer(async (req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Permissions-Policy','camera=(self)');
    try {
      const url=new URL(req.url,'http://localhost'), pathname=url.pathname;
      if (['POST','PATCH','DELETE'].includes(req.method) && req.headers['sec-fetch-site']==='cross-site') return json(res,403,{message:'Use the event website for this action.'});
      if (pathname==='/api/health' && req.method==='GET') return json(res,200,{ok:true});
      if (pathname==='/api/moderator/session') {
        if (req.method==='GET') return json(res,authorized(req)?200:401,{authenticated:authorized(req)});
        if (req.method==='DELETE') {
          const token=sessionToken(req);if(token)sessions.delete(hash(token));
          res.setHeader('Set-Cookie','myx_moderator=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return json(res,200,{ok:true});
        }
        if (req.method==='POST') {
          const ip=req.socket.remoteAddress || 'local', now=Date.now();
          for(const [key,value] of attempts)if(value.until<now)attempts.delete(key);
          const attempt=attempts.get(ip);
          if(attempt && attempt.count>=10)return json(res,429,{message:'Too many attempts. Try again in 15 minutes.'});
          const body=await readJson(req,2048);
          if(typeof body?.key!=='string' || body.key.length>256 || !equal(body.key,moderatorKey)) {
            attempts.set(ip,{count:(attempt?.count || 0)+1,until:attempt?.until || now+15*60*1000});
            return json(res,401,{message:'The access code is incorrect.'});
          }
          attempts.delete(ip);
          for(const [key,expires] of sessions)if(expires<now)sessions.delete(key);
          if(sessions.size>=1000)return json(res,503,{message:'Too many active moderator sessions.'});
          const token=crypto.randomBytes(32).toString('hex');sessions.set(hash(token),now+12*3600*1000);
          const secure=req.socket.encrypted || req.headers['x-forwarded-proto']==='https';
          res.setHeader('Set-Cookie',`myx_moderator=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secure?'; Secure':''}`);
          return json(res,200,{authenticated:true});
        }
        return json(res,405,{message:'Method not allowed.'});
      }
      if (pathname.startsWith('/api/moderator/')) {
        if(!authorized(req))return json(res,401,{message:'Sign in with the event moderator access code.'});
        if(pathname==='/api/moderator/attendees' && req.method==='GET') {
          const counts={pending:0,approved:0,hidden:0};for(const photo of photos.values())counts[photo.status]++;
          return json(res,200,{photos:[...photos.values()].sort((a,b)=>b.createdAt-a.createdAt).map(moderatorPhoto),counts,settings});
        }
        if(pathname==='/api/moderator/settings' && req.method==='PATCH') {
          const value=validateSettings(await readJson(req,4096));
          if(!value)return json(res,400,{message:'Invalid wall settings.'});
          writeJson(settingsPath,value);settings=value;return json(res,200,{settings});
        }
        const photoMatch=/^\/api\/moderator\/photos\/([a-f0-9-]{36})$/.exec(pathname);
        if(photoMatch && ['GET','HEAD'].includes(req.method)) {
          const record=photos.get(photoMatch[1]);if(!record)return json(res,404,{message:'Photo not found.'});
          const thumb=url.searchParams.get('size')==='thumb' && record.thumbExt;
          return serveFile(req,res,path.join(dataDir,`${record.id}${thumb?'.thumb':''}.${thumb?record.thumbExt:record.ext}`));
        }
        const match=/^\/api\/moderator\/attendees\/([a-f0-9-]{36})$/.exec(pathname);
        if(match && req.method==='PATCH') {
          const record=photos.get(match[1]);if(!record)return json(res,404,{message:'Photo not found.'});
          const body=await readJson(req,2048);
          if(!statuses.includes(body?.status))return json(res,400,{message:'Choose pending, approved or hidden.'});
          const photo=updateRecord(record,{status:body.status,...(body.status==='approved' && !record.approvedAt?{approvedAt:Date.now()}:{})});
          return json(res,200,{photo:moderatorPhoto(photo)});
        }
        return json(res,404,{message:'Endpoint not found.'});
      }
      if (pathname==='/api/attendees' && req.method==='GET') {
        const approved=[...photos.values()].filter(photo=>photo.status==='approved').sort((a,b)=>(a.approvedAt || a.createdAt)-(b.approvedAt || b.createdAt) || a.id.localeCompare(b.id));
        return json(res,200,{photos:approved.map(publicPhoto),settings});
      }
      if (pathname==='/api/attendees' && req.method==='POST') {
        if(!String(req.headers['content-type']).startsWith('application/json'))return json(res,415,{message:'Send JSON.'});
        const body=await readJson(req);
        if(!body || !validId(body.id) || !validId(body.token) || typeof body.name!=='string' || !body.name.trim() || body.name.trim().length>60 || /[\u0000-\u001f]/.test(body.name))return json(res,400,{message:'Enter a name of 1–60 characters and a valid photo.'});
        const existing=photos.get(body.id);
        if(existing) {
          if(!crypto.timingSafeEqual(Buffer.from(hash(body.token)),Buffer.from(existing.tokenHash)))return json(res,409,{message:'Submission already exists.'});
          return json(res,200,{id:existing.id,status:existing.status,token:body.token});
        }
        if(photos.size>=maxPhotos)return json(res,507,{message:'The wall is full. Please contact the event team.'});
        const image=imageData(body.image,8*1024*1024), thumbnail=body.thumbnail?imageData(body.thumbnail,512*1024):null;
        if(!image || (body.thumbnail && !thumbnail))return json(res,400,{message:'Invalid photo (maximum 8 MB) or thumbnail (maximum 512 KB).'});
        const record={id:body.id,name:body.name.trim(),createdAt:Date.now(),ext:image.ext,tokenHash:hash(body.token),status:'pending',...(thumbnail?{thumbExt:thumbnail.ext}:{})};
        const files=[path.join(dataDir,`${record.id}.${record.ext}`),...(thumbnail?[path.join(dataDir,`${record.id}.thumb.${thumbnail.ext}`)]:[])];
        try {
          fs.writeFileSync(files[0],image.buffer,{flag:'wx'});if(thumbnail)fs.writeFileSync(files[1],thumbnail.buffer,{flag:'wx'});
          writeJson(path.join(dataDir,`${record.id}.json`),record);
        } catch(error) {for(const file of files)fs.rmSync(file,{force:true});throw error;}
        photos.set(record.id,record);return json(res,201,{id:record.id,status:'pending',token:body.token});
      }
      if (pathname.startsWith('/api/attendees/') && req.method==='DELETE') {
        const id=pathname.slice('/api/attendees/'.length),record=photos.get(id);
        if(!record)return json(res,404,{message:'Photo not found.'});
        const token=String(req.headers.authorization || '').replace(/^Bearer /,'');
        if(!validId(token) || hash(token)!==record.tokenHash)return json(res,403,{message:'Only the person who submitted this photo can remove it.'});
        fs.rmSync(path.join(dataDir,`${id}.json`),{force:true});photos.delete(id);
        fs.rmSync(path.join(dataDir,`${id}.${record.ext}`),{force:true});if(record.thumbExt)fs.rmSync(path.join(dataDir,`${id}.thumb.${record.thumbExt}`),{force:true});
        return json(res,200,{ok:true});
      }
      if(pathname.startsWith('/api/'))return json(res,404,{message:'Endpoint not found.'});
      if(!['GET','HEAD'].includes(req.method))return json(res,405,{message:'Method not allowed.'});
      if(pathname.startsWith('/photos/')) {
        const match=/^\/photos\/([a-f0-9-]{36})(\.thumb)?\.(jpg|png)$/.exec(pathname),record=match && photos.get(match[1]);
        if(!record || record.status!=='approved' || (match[2]?record.thumbExt:record.ext)!==match[3])return json(res,404,{message:'Photo not found.'});
        return serveFile(req,res,path.join(dataDir,`${record.id}${match[2]?'.thumb':''}.${match[3]}`));
      }
      if(['/', '/wall','/wall/','/moderate','/moderate/'].includes(pathname))return serveFile(req,res,path.join(distDir,'index.html'));
      const file=path.resolve(distDir,'.'+decodeURIComponent(pathname));
      if(!file.startsWith(path.resolve(distDir)+path.sep))return json(res,404,{message:'Not found.'});
      return serveFile(req,res,file);
    } catch(error) {
      if(!error.status)console.error(error);
      if(!res.headersSent)json(res,error.status || 500,{message:error.status?error.message:'Couldn’t save or load the photo. Please try again.'});else res.destroy();
    }
  });
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.PORT || 8080),server=createApp();server.requestTimeout=30000;
  server.listen(port,'0.0.0.0',()=>console.log(`V5 booth: http://localhost:${port}/ · Wall: /wall · Moderation: /moderate\nSet MODERATOR_KEY on the host, or read the generated access code in DATA_DIR/.moderator-key.`));
}
