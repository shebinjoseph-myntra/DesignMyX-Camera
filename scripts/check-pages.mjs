import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root='pages-dist',base='/DesignMyX-Camera/';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const references=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match=>match[1]).filter(url=>url.startsWith('/'));
assert.ok(references.length>1);
for(const reference of references){assert.ok(reference.startsWith(base),`Wrong project base: ${reference}`);assert.ok(fs.existsSync(path.join(root,reference.slice(base.length))),`Missing asset: ${reference}`);}
const css=fs.readFileSync(path.join(root,'fonts/identity.css'),'utf8');
for(const match of css.matchAll(/url\(([^)]+)\)/g))assert.ok(fs.existsSync(path.resolve(root,'fonts',match[1])));
for(const forbidden of ['data','.moderator-key','server','.env','.git'])assert.equal(fs.existsSync(path.join(root,forbidden)),false,`Unexpected private/runtime output: ${forbidden}`);
console.log('Pages artifact verified: project assets and fonts resolve; no server, runtime photos or credentials are packaged.');
