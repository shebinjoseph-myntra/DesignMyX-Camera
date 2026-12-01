import fs from 'node:fs';
import path from 'node:path';

// Never merge over an existing event folder. Stage a first-time import beside it,
// then rename the whole directory so an interrupted copy can be retried safely.
export function prepareLaptopStorage(legacy,destination){
  if(fs.existsSync(destination))return false;
  const parent=path.dirname(destination);fs.mkdirSync(parent,{recursive:true});
  const temporary=fs.mkdtempSync(path.join(parent,'.designmyx-import-'));
  try{
    if(fs.existsSync(legacy))for(const name of fs.readdirSync(legacy)){
      if(['.moderator-key','wall-settings.json','Pending','Approved','Hidden'].includes(name) || /^[a-f0-9-]{36}(?:\.thumb)?\.(?:json|jpg|png)$/.test(name))fs.cpSync(path.join(legacy,name),path.join(temporary,name),{recursive:true,errorOnExist:true,force:false});
    }
    fs.renameSync(temporary,destination);
  }catch(error){fs.rmSync(temporary,{recursive:true,force:true});throw error;}
  return true;
}
