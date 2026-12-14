// Run after the release build. Keep the compiled app modules and service worker intact.
import {build} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('./',import.meta.url)),base=dir+'../../dist/',out=dir+'../../dist-inbox-check/';
const files={};
for(const path of ['sw.js',...['assets','brand'].flatMap(d=>readdirSync(base+d).map(n=>d+'/'+n))]){
 const ext=extname(path),type={'.js':'application/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.css':'text/css'}[ext];
 if(!type)throw Error('Unexpected asset');
 files['/'+path]=[type,readFileSync(base+path,ext==='.png'?'base64':'utf8')];
}
const title='Duet Check';
const manifest=JSON.parse(readFileSync(base+'manifest.webmanifest','utf8'));
files['/manifest.webmanifest']=['application/manifest+json',JSON.stringify({...manifest,name:title,short_name:title,description:'Temporary test with sample data only'})];
files['/check.js']=['application/javascript; charset=utf-8',readFileSync(dir+'check.js','utf8')];
files['/check.css']=['text/css',readFileSync(dir+'check.css','utf8')];
const panel='<aside id="check" aria-label="Isolated test"><div><strong>Duet Check</strong><p role="status">Sample data only. Never enter a real password.</p><button type="button" hidden>Schedule RM1.00 test</button><small>Test ends 16 Dec 2026, 11:20 AM MYT</small></div></aside>';
const extra='<meta name="apple-mobile-web-app-title" content="Duet Check"><meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="/check.css"><script defer src="/check.js"></script>';
const html=readFileSync(base+'index.html','utf8').replace(/<link [^>]*https:\/\/fonts\.[^>]+>/g,'').replace('<title>Romantika</title>','<title>Duet Check</title>').replace('</head>',extra+'</head>').replace('<body>','<body>'+panel);
if(html.includes('https://')||!html.includes('id="check"'))throw Error('Unexpected HTML');
files['/index.html']=['text/html; charset=utf-8',html];
files['/']=['text/html; charset=utf-8','<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Duet Check</title><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/brand/app-icon-180.png">'+extra+'</head><body>'+panel+'</body></html>'];
const result=await build({absWorkingDir:dir,entryPoints:['worker.mjs'],bundle:true,write:false,format:'esm',minify:true,target:'es2022',platform:'neutral',legalComments:'none',plugins:[{
 name:'check-assets',setup(b){
  b.onResolve({filter:/^\.\/embedded\.mjs$/},()=>({path:'embedded',namespace:'check'}));
  b.onLoad({filter:/.*/,namespace:'check'},()=>({contents:'export const files='+JSON.stringify(files)}));
 }
}]});
mkdirSync(out,{recursive:true});const bytes=result.outputFiles[0].contents;
writeFileSync(out+'worker.mjs',bytes);console.log('Worker size',bytes.length,'SHA-256',createHash('sha256').update(bytes).digest('hex'));

const fixture=await build({absWorkingDir:dir,entryPoints:['fixture-worker.mjs'],bundle:true,write:false,format:'esm',minify:true,target:'es2022',platform:'neutral',legalComments:'none'});
const timer=fixture.outputFiles[0].contents;
writeFileSync(out+'fixture.mjs',timer);
console.log('Fixture size',timer.length,'SHA-256',createHash('sha256').update(timer).digest('hex'));
