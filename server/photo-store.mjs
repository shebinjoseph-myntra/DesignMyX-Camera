import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const PHOTO_FOLDERS={pending:'Pending',approved:'Approved',hidden:'Hidden'};
const validId=value=>typeof value==='string' && /^[a-f0-9-]{36}$/.test(value);
const writeJson=(file,value)=>{fs.writeFileSync(file+'.tmp',JSON.stringify(value,null,2)+'\n');fs.renameSync(file+'.tmp',file);};
const folderName=record=>`${String(record.name).normalize('NFKC').replace(/[<>:"/\\|?*\x00-\x1f]/g,'').replace(/\s+/g,' ').replace(/^[. ]+|[. ]+$/g,'').slice(0,48) || 'Attendee'} - ${record.id}`;

/** A submission is one directory: moving that directory moves its photo and details atomically. */
export function createPhotoStore(root){
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  for(const folder of Object.values(PHOTO_FOLDERS))fs.mkdirSync(path.join(root,folder),{recursive:true,mode:0o700});
  const records=new Map(),locations=new Map();
  function register(directory,record,status){
    if(!validId(record.id) || !['jpg','png'].includes(record.ext) || !fs.existsSync(path.join(directory,`photo.${record.ext}`)))throw new Error(`Incomplete photo folder: ${directory}`);
    if(records.has(record.id))throw new Error(`Duplicate photo ID in storage: ${record.id}`);
    const updated={...record,status,...(status==='approved' && !record.approvedAt?{approvedAt:Date.now()}:{})};
    if(record.status!==status || updated.approvedAt!==record.approvedAt)writeJson(path.join(directory,'details.json'),updated);
    records.set(record.id,updated);locations.set(record.id,directory);
  }
  for(const [status,folder] of Object.entries(PHOTO_FOLDERS)){
    for(const entry of fs.readdirSync(path.join(root,folder),{withFileTypes:true})){
      if(!entry.isDirectory())continue;
      const directory=path.join(root,folder,entry.name),file=path.join(directory,'details.json');
      if(fs.existsSync(file))register(directory,JSON.parse(fs.readFileSync(file,'utf8')),status);
    }
  }
  function add(record,image,thumbnail){
    if(records.has(record.id))throw new Error('Photo already exists.');
    const incoming=path.join(root,'.incoming');fs.mkdirSync(incoming,{recursive:true,mode:0o700});
    const temporary=fs.mkdtempSync(path.join(incoming,record.id+'-'));
    const destination=path.join(root,PHOTO_FOLDERS[record.status],folderName(record));
    try{
      fs.writeFileSync(path.join(temporary,`photo.${record.ext}`),image,{flag:'wx'});
      if(thumbnail)fs.writeFileSync(path.join(temporary,`thumbnail.${record.thumbExt}`),thumbnail,{flag:'wx'});
      writeJson(path.join(temporary,'details.json'),record);
      fs.renameSync(temporary,destination);
    }catch(error){fs.rmSync(temporary,{recursive:true,force:true});throw error;}
    records.set(record.id,record);locations.set(record.id,destination);return record;
  }
  // Upgrade the old flat layout. Keep originals in a hidden migration backup.
  for(const file of fs.readdirSync(root).filter(name=>/^[a-f0-9-]{36}\.json$/.test(name))){
    const record=JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
    if(!validId(record.id) || !['jpg','png'].includes(record.ext))continue;
    const original=path.join(root,`${record.id}.${record.ext}`);
    if(!fs.existsSync(original))continue;
    if(!records.has(record.id)){
      const status=Object.hasOwn(PHOTO_FOLDERS,record.status)?record.status:'pending';
      const thumbnail=record.thumbExt?fs.readFileSync(path.join(root,`${record.id}.thumb.${record.thumbExt}`)):null;
      add({...record,status},fs.readFileSync(original),thumbnail);
    }
    const backup=path.join(root,'.legacy-backup');fs.mkdirSync(backup,{recursive:true,mode:0o700});
    for(const name of [file,`${record.id}.${record.ext}`,...(record.thumbExt?[`${record.id}.thumb.${record.thumbExt}`]:[])]){
      const source=path.join(root,name),target=path.join(backup,name);
      if(fs.existsSync(source) && !fs.existsSync(target))fs.renameSync(source,target);
    }
  }
  function update(record,patch){
    const next={...record,...patch},source=locations.get(record.id);
    if(!Object.hasOwn(PHOTO_FOLDERS,next.status))throw new Error('Unknown photo status.');
    const destination=path.join(root,PHOTO_FOLDERS[next.status],path.basename(source));
    if(source!==destination)fs.renameSync(source,destination);
    try{writeJson(path.join(destination,'details.json'),next);}
    catch(error){if(source!==destination)fs.renameSync(destination,source);throw error;}
    records.set(next.id,next);locations.set(next.id,destination);return next;
  }
  function remove(record){
    const source=locations.get(record.id),trash=path.join(root,'.withdrawing');fs.mkdirSync(trash,{recursive:true,mode:0o700});
    const destination=path.join(trash,`${record.id}-${crypto.randomUUID()}`);
    fs.renameSync(source,destination);records.delete(record.id);locations.delete(record.id);
    fs.rmSync(destination,{recursive:true,force:true});
  }
  return {
    records,add,update,remove,
    file:(record,thumbnail=false)=>path.join(locations.get(record.id),`${thumbnail && record.thumbExt?'thumbnail':'photo'}.${thumbnail && record.thumbExt?record.thumbExt:record.ext}`),
  };
}
