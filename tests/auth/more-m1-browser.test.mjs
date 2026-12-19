import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('M1 actual More markup: compact geometry, bilingual roles, date states and long names',{skip:!chrome,timeout:90000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-m1-'));
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 globalThis.__ROMANTIKA_VERSION__='synthetic-test';
 try{
  const {MorePage}=await vite.ssrLoadModule('/src/features/more/MorePage.tsx');
  const samples=[];
  for(const locale of ['en','ms'])for(const [name,role,partnerName,anniversary,weddingDate] of [
   ['connected','owner','Synthetic Companion','2025-03-28',null],
   ['pending-check','owner',null,null,null],
   ['partner','partner','Synthetic Owner','2025-03-28','2028-12-31'],
   ['long','owner','SyntheticCompanionWithAnExceptionallyLongName','1900-01-01','9999-12-31'],
   ['unavailable','partner',null,null,null]
  ]){
   const markup=renderToStaticMarkup(createElement(MorePage,{profileNotice:false,milestoneNotice:false,profile:{displayName:name==='long'?'SyntheticOwnerWithAnExceptionallyLongName':'Synthetic Owner',locale,completedChapters:3},workspace:{role,partnerName,anniversary,weddingDate},syncing:false,lastSynced:null,busy:false,problem:'',onOpen(){},onRefresh(){},onSignOut(){},returnFocus:null,returnScroll:0,onFocusRestored(){}}));
   assert.ok(markup.includes('id="more-workspace-edit"'));
   assert.ok(markup.includes(locale==='en'?'aria-label="Edit our dates"':'aria-label="Ubah tarikh kita"'));
   assert.equal(markup.includes('id="more-invitation"'),role==='owner'||!!partnerName);
   assert.ok(markup.includes(locale==='en'?'OUR MILESTONES':'DETIK PENTING KITA'));
   if(partnerName)assert.ok(markup.includes(partnerName));
   if(!weddingDate)assert.ok(markup.includes(locale==='en'?'Not set yet':'Belum ditetapkan'));
   samples.push({locale,name,markup});
  }
  const css=read('src/features/more/more.css'),marker='/* M1 — A Space for Us.';
  assert.ok(css.includes(marker));
  const shared=['src/styles/tokens.css','src/styles/base.css'].map(read).join('\n');
  const baseline=css.split(marker)[0],refinement=css.slice(css.indexOf(marker));
  const browserCode=`
const host=document.getElementById('host'),patch=document.getElementById('patch'),errors=[],metrics=[];
const r=e=>e.getBoundingClientRect(),round=n=>Math.round(n*100)/100;
const selectors=['.more-intro','.more-identity','.more-pair','.more-dates','.more-milestones'];
const measure=()=>selectors.map(s=>round(r(host.querySelector(s)).height));
const check=(v,m)=>{if(!v&&errors.length<30)errors.push(m)};
let cases=0;
for(const width of [280,335,390,560,760])for(const scale of [1,2])for(const theme of ['light','dark'])for(const s of samples){
 document.documentElement.style.fontSize=16*scale+'px';document.documentElement.dataset.theme=theme;document.documentElement.lang=s.locale;host.style.width=width+'px';host.innerHTML=s.markup;
 const context=[width,scale,theme,s.locale,s.name].join('/');
 patch.textContent='';const before=measure();const beforeSpan=round(r(host.querySelector('.more-milestones')).bottom-r(host.querySelector('.more-intro')).top);
 patch.textContent=refinement;const after=measure();const afterSpan=round(r(host.querySelector('.more-milestones')).bottom-r(host.querySelector('.more-intro')).top);
 for(const node of host.querySelectorAll('.more-intro,.more-identity,.more-pair,.more-person,.more-identity-foot,.more-dates,.more-date,.more-group-heading')){
  check(node.scrollWidth<=node.clientWidth+1,'horizontal overflow '+node.className+' '+context);
 }
 for(const node of host.querySelectorAll('.more-person strong,.more-person>span:last-child,.more-identity-copy h2,.more-identity-copy p,.more-date strong,.more-date span,.more-intro h1,.more-intro p')){
  const range=document.createRange();range.selectNodeContents(node);const t=range.getBoundingClientRect(),b=r(node);
  check(t.left>=b.left-1&&t.right<=b.right+1&&t.top>=b.top-2&&t.bottom<=b.bottom+2,'text containment '+node.className+' '+context);
 }
 for(const node of host.querySelectorAll('.more-manage,.more-text-button'))check(r(node).height>=44&&r(node).width>=44,'touch target '+context);
 check(getComputedStyle(host.querySelector('.more-identity')).animationName==='none','reduced motion '+context);
 if(width===390&&scale===1&&theme==='light'&&s.name==='connected'){
  metrics.push({locale:s.locale,before,after,beforeSpan,afterSpan});check(afterSpan<beforeSpan,'ordinary layout not compact '+context);
 }
 cases++;
}
document.getElementById('result').textContent=JSON.stringify({cases,errors,metrics});
`;
  const html='<!doctype html><meta charset="utf-8"><style>'+shared+'\n'+baseline+'\n:root{--font-ui:Arial,sans-serif;--font-display:Georgia,serif;--font-signature:cursive}body{margin:0}</style><style id="patch"></style><div id="host"></div><pre id="result">pending</pre><script>const samples='+JSON.stringify(samples).replaceAll('<','\\u003c')+';const refinement='+JSON.stringify(refinement)+';'+browserCode+'</script>';
  const file=join(dir,'m1.html');writeFileSync(file,html);
  const output=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--force-prefers-reduced-motion','--user-data-dir='+join(dir,'profile'),'--dump-dom','file://'+file],{encoding:'utf8',timeout:60000,maxBuffer:8*1024*1024,stdio:['ignore','pipe','ignore']});
  const result=JSON.parse(output.match(/<pre id="result">(.*?)<\/pre>/s)?.[1]??'null');
  assert.ok(result);console.log('M1 measured scenarios',result.cases);console.log('M1 metrics',JSON.stringify(result.metrics));assert.equal(result.cases,200);assert.deepEqual(result.errors,[],JSON.stringify(result.errors));
 }finally{delete globalThis.__ROMANTIKA_VERSION__;await vite.close();rmSync(dir,{recursive:true,force:true});}
});
