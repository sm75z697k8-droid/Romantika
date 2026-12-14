// A self-contained test artifact. No production configuration file or live credentials.
import {build} from 'esbuild';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {brandPng} from '../pwa/brand-png.mjs';
const directory=fileURLToPath(new URL('./',import.meta.url));
const out=new URL('../../dist-pilot/',import.meta.url);
const common={absWorkingDir:directory,bundle:true,minify:true,legalComments:'none',write:false,target:'es2022'};
const {outputFiles}=await build({...common,entryPoints:['client.jsx'],outdir:'out',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
const assets={
 client:outputFiles.find(f=>f.path.endsWith('.js')).text,
 css:outputFiles.find(f=>f.path.endsWith('.css')).text,
 sw:await readFile(new URL('../../public/sw.js',import.meta.url),'utf8'),
 iconPng:Buffer.from(brandPng(192)).toString('base64'),
 manifest:JSON.stringify({name:'Duet Test',short_name:'Duet Test',id:'/app',display:'standalone',start_url:'/app',scope:'/',background_color:'#F8F3F7',theme_color:'#F8F3F7',icons:[{src:'/brand/app-icon-192.png',type:'image/png',sizes:'192x192'}]}),
 html:`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#F8F3F7"><meta name="robots" content="noindex,nofollow"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Duet Test"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/brand/app-icon-192.png"><link rel="stylesheet" href="/pilot.css"><title>Duet Test</title></head><body><div id="root"></div><script src="/pilot.js" defer></script></body></html>`
};
const result=await build({...common,entryPoints:['worker.mjs'],format:'esm',platform:'neutral',plugins:[{
 name:'pilot-assets',setup(b){
  b.onResolve({filter:/^\.\/assets\.mjs$/},()=>({path:'assets',namespace:'pilot'}));
  b.onLoad({filter:/.*/,namespace:'pilot'},()=>({contents:Object.entries(assets).map(([name,value])=>'export const '+name+'='+JSON.stringify(value)+';').join('\n')}));
 }
}]});
await mkdir(out,{recursive:true});
await writeFile(new URL('worker.mjs',out),result.outputFiles[0].contents);
