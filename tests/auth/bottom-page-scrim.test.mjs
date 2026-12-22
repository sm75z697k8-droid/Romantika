import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('page-edge scrim is decorative, separate from the dock and responsive',{skip:!chrome},()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-bottom-edge-'));
 try{
 const css=['src/styles/tokens.css','src/styles/base.css','src/app/shell.css','src/components/BottomNavigation/bottom-navigation.css','src/features/finance/finance.css','src/features/home/home.css'].map(read).join('\n');
 assert.match(read('src/app/App.tsx'),/<\/main><div className="bottom-page-scrim" aria-hidden="true"\/><BottomNavigation/);
 const fixture='<!doctype html><style>'+css+'\n#under{position:fixed;bottom:0;left:0;width:12px;height:8px;z-index:1}</style><div class="app-shell"><main class="preview-stage home-stage"><div style="height:1200px"></div><button id="last">Last action</button></main><div class="bottom-page-scrim" aria-hidden="true"></div><nav class="bottom-nav"><div class="bottom-nav-track"><a class="bottom-nav-link">Home</a></div></nav><button id="under">x</button></div>';
 const html='<!doctype html><iframe id="frame" style="width:390px;height:650px;border:0"></iframe><pre id="result">pending</pre><script>const fixture='+JSON.stringify(fixture).replaceAll('<','\\u003c')+';const frame=document.getElementById("frame");frame.onload=()=>{try{const w=frame.contentWindow,d=w.document,root=d.documentElement,s=d.querySelector(".bottom-page-scrim"),nav=d.querySelector("nav"),last=d.getElementById("last"),style=()=>w.getComputedStyle(s),errors=[];const check=(v,m)=>{if(!v)errors.push(m)};const rect=()=>s.getBoundingClientRect();for(const theme of ["light","dark"]){root.dataset.theme=theme;check(style().display==="block",theme+" hidden");check(style().position==="fixed"&&style().pointerEvents==="none",theme+" noninteractive");check(rect().bottom===w.innerHeight&&rect().height===100&&rect().width===root.clientWidth,theme+" extent");check(Number(style().zIndex)<Number(w.getComputedStyle(nav).zIndex),theme+" stacking");check(style().backgroundImage.includes("linear-gradient"),theme+" gradient");const before=w.getComputedStyle(s,"::before");check(before.backdropFilter.includes("blur(1px)")&&before.maskImage.includes("linear-gradient"),theme+" masked blur");check(w.getComputedStyle(nav).backdropFilter.includes("blur(1.6px)"),theme+" dock changed");check(d.elementFromPoint(4,w.innerHeight-3)?.id==="under",theme+" hit test");w.scrollTo(0,root.scrollHeight);check(last.getBoundingClientRect().bottom<=rect().top,theme+" last action obstructed");}for(const c of ["finance-contextual","finance-keyboard"]){root.classList.add(c);check(style().display==="none",c+" scrim visible");root.classList.remove(c);}frame.style.width="1100px";check(style().display==="none"&&w.getComputedStyle(nav).display==="none","desktop visibility");document.getElementById("result").textContent=errors.length?errors.join(";"):"EDGE_PASS";}catch(e){document.getElementById("result").textContent="ERROR: "+e.message}};frame.srcdoc=fixture;</script>';
 const file=join(dir,'test.html');writeFileSync(file,html);
 const result=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--user-data-dir='+join(dir,'profile'),'--virtual-time-budget=5000','--dump-dom','file://'+file],{encoding:'utf8',timeout:25000,maxBuffer:4*1024*1024,stdio:['ignore','pipe','ignore']});
 assert.match(result,/<pre id="result">EDGE_PASS<\/pre>/,result.match(/<pre id="result">.*?<\/pre>/s)?.[0]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
