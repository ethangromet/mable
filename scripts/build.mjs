#!/usr/bin/env node
// Build the Grok Bot App (default), ChatGPT Site or Claude artifact from the shared UI plus a host adapter.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const target=process.argv[2]||'grok';
if(!['grok','claude','chatgpt'].includes(target))throw Error('Unknown host');
const hostDir=path.join(root,'hosts',target);
const out=path.join(root,{claude:'dist',grok:'public',chatgpt:'.sites-client'}[target]);

function listJs(dir){
  if(!fs.existsSync(dir))return [];
  return fs.readdirSync(dir).filter(f=>f.endsWith('.js')).sort().map(f=>path.join(dir,f));
}

const hostJs=listJs(path.join(hostDir,'js'));
const sharedJs=listJs(path.join(root,'src/js'));
const first=hostJs.filter(f=>path.basename(f)==='0-host.js');
const restHost=hostJs.filter(f=>path.basename(f)!=='0-host.js');
const web=target==='claude'?[]:listJs(path.join(root,'hosts/web'));
const files=[...first,...sharedJs,...web,...restHost];

// A previous Sites build leaves server code and its project manifest in dist.
if(target==='claude'){
  for(const file of ['server/index.js','.openai/hosting.json'])fs.rmSync(path.join(out,file),{force:true});
}
fs.mkdirSync(out,{recursive:true});
const parts=["(function(){'use strict';\n"];
for(const f of files){
  parts.push(`\n// ---- ${path.relative(root,f)} ----\n`);
  parts.push(fs.readFileSync(f,'utf8'));
}
parts.push('\n})();\n');
fs.writeFileSync(path.join(out,'app.js'),parts.join(''));

let css=fs.readFileSync(path.join(root,'src/app.css'),'utf8');
const extraCss=path.join(hostDir,'app.css');
if(fs.existsSync(extraCss))css+='\n'+fs.readFileSync(extraCss,'utf8');
fs.writeFileSync(path.join(out,'app.css'),css);
fs.copyFileSync(path.join(root,'src/template.json'),path.join(out,'template.json'));
fs.copyFileSync(path.join(root,'src/thumb.jpg'),path.join(out,'thumb.jpg'));
fs.rmSync(path.join(out,'demo'),{recursive:true,force:true});
fs.cpSync(path.join(root,'src/demo'),path.join(out,'demo'),{recursive:true});
const html=fs.readFileSync(path.join(hostDir,'index.html'),'utf8').replaceAll('__V__',String(Date.now()/1000|0));
fs.writeFileSync(path.join(out,'index.html'),html);

const check=spawnSync(process.execPath,['--check',path.join(out,'app.js')],{stdio:'inherit'});
if(check.status)process.exit(check.status);

if(target==='grok'){
  const dist=path.join(root,'dist');
  fs.rmSync(dist,{recursive:true,force:true});
  fs.cpSync(out,dist,{recursive:true});
}

const bytes=fs.statSync(path.join(out,'app.js')).size;
console.log(`built ${path.relative(root,out)}/app.js (${bytes} bytes) for ${target}`);
