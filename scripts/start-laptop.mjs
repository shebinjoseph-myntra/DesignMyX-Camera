import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareLaptopStorage} from '../server/laptop-storage.mjs';
const project=fileURLToPath(new URL('../',import.meta.url));
const destination=path.resolve(process.env.DATA_DIR || path.join(os.homedir(),'Desktop','DesignMYX Photos'));
const old=path.join(project,'data');
prepareLaptopStorage(old,destination);
process.env.DATA_DIR=destination;
console.log(`\nYour event photo folders: ${destination}\nPending → Approved → Hidden\nKeep this process running while guests submit photos.\n`);
await import('../server/index.mjs').then(({createApp})=>{
  const port=Number(process.env.PORT || 8080),server=createApp();server.requestTimeout=30000;
  server.on('error',error=>{console.error(error.code==='EADDRINUSE'?`Port ${port} is already in use. Stop the other server or use a different PORT.`:error.message);process.exitCode=1;});
  server.listen(port,'0.0.0.0',()=>console.log(`Camera: http://localhost:${port}/\nModeration: http://localhost:${port}/moderate\nWall: http://localhost:${port}/wall\nModerator code: ${path.join(destination,'.moderator-key')}\n`));
});
