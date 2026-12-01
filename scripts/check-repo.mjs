import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// This is a focused guard for common accidental leaks, not a complete security scanner.
const staged=process.argv.includes('--staged');
const files=execFileSync('git',['ls-files','--cached','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
if(!files.length){console.log('Repository guard: no tracked files yet.');process.exit(0);}
const failures=[];
const forbidden=/(^|\/)(node_modules|dist|pages-dist|data|uploads|photos|backups|\.local)(\/|$)|(^|\/)server\/(shared|outbox)(\/|$)|(^|\/)\.moderator-key$|\.(?:pem|key|p12|pfx|sqlite3?|db|zip|log)$/i;
const patterns=[
  ['private key',/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['GitHub token',/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,})\b/],
  ['AWS access key',/\bAKIA[0-9A-Z]{16}\b/],
  ['API secret',/\bsk-(?:proj-)?[A-Za-z0-9_-]{30,}\b/],
  ['Slack token',/\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
  ['credential in a URL',/https?:\/\/[^\s/:@]+:[^\s/@]+@/],
  ['hardcoded access code',/\b(?:MODERATOR_KEY|moderatorKey|apiKey|api_key|password|accessCode)\s*[:=]\s*['"][^'"\r\n]{12,}['"]/],
];
const localSecrets=[];
for(const directory of ['data',process.env.DATA_DIR,path.join(os.homedir(),'Desktop','DesignMYX Photos')].filter(Boolean)){
  const file=path.join(directory,'.moderator-key');
  if(fs.existsSync(file))localSecrets.push(fs.readFileSync(file,'utf8').trim());
}
if(process.env.MODERATOR_KEY)localSecrets.push(process.env.MODERATOR_KEY);
for(const file of files){
  if(forbidden.test(file) || /(^|\/)\.env(?:\..*)?$/.test(file) && !file.endsWith('.env.example'))failures.push(`${file}: runtime data, build output or secret file`);
  const bytes=staged?execFileSync('git',['show',`:${file}`],{maxBuffer:16*1024*1024}):fs.readFileSync(file);
  if(bytes.includes(0))continue;
  const content=bytes.toString('utf8');
  for(const [label,pattern] of patterns)if(pattern.test(content))failures.push(`${file}: possible ${label}`);
  if(localSecrets.some(value=>value.length>=12 && content.includes(value)))failures.push(`${file}: contains a configured moderator access code`);
}
if(failures.length){console.error('Repository guard stopped the commit/check:\n'+failures.map(item=>' - '+item).join('\n'));process.exit(1);}
console.log(`Repository guard passed for ${files.length} tracked files. Runtime photos and access codes are excluded.`);
