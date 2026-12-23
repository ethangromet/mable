// Package the existing app and sample images as a self-contained Sites Worker.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';

const manifest={d1:'DB',r2:'BUCKET',capabilities:['mcp']};
const source='.openai/hosting.json';
if(fs.existsSync(source))Object.assign(manifest,JSON.parse(fs.readFileSync(source)));
const assets={};
for(const file of ['index.html','app.css','app.js','thumb.jpg',...fs.readdirSync('.sites-client/demo').filter(f=>f.endsWith('.jpg')).map(f=>'demo/'+f)]){
  const type={jpg:'image/jpeg',html:'text/html',css:'text/css',js:'text/javascript'}[file.split('.').pop()];
  assets['/'+file]=[type,fs.readFileSync('.sites-client/'+file).toString(type==='image/jpeg'?'base64':'utf8')];
}
const worker=[
  'const assets='+JSON.stringify(assets)+';',
  'const template='+fs.readFileSync('src/template.json','utf8')+';',
  ...['server/template.mjs','hosts/chatgpt/store.mjs','hosts/chatgpt/workspace.mjs','hosts/chatgpt/tools.mjs','hosts/chatgpt/worker.mjs'].map(f=>fs.readFileSync(f,'utf8'))
].join('\n');
// The Grok build also writes dist. Never include its static output in a Site.
fs.rmSync('dist',{recursive:true,force:true});
fs.mkdirSync('dist/server',{recursive:true});
fs.mkdirSync('dist/.openai',{recursive:true});
fs.writeFileSync('dist/server/index.js',worker);
fs.writeFileSync('dist/.openai/hosting.json',JSON.stringify(manifest));
execFileSync(process.execPath,['--check','dist/server/index.js']);
