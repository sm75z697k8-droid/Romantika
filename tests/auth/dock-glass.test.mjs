import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
test('dock frost preserves geometry, sharp labels and contrast in both themes',{skip:!chrome},()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-dock-'));
 try{
 const css=readFileSync(new URL('../../src/components/BottomNavigation/bottom-navigation.css',import.meta.url),'utf8');
 const html=`<!doctype html><style>*{box-sizing:border-box}body{font:16px Arial;margin:0} ${css}</style><nav class="bottom-nav"><div class="bottom-nav-track" style="--active-index:1"><div class="bottom-nav-indicator"><span></span></div>${['Home','Savings','Wedding','Journey','More'].map((x,i)=>'<a class="bottom-nav-link" '+(i===1?'aria-current="page"':'')+'><span class="bottom-nav-icon"></span><span class="bottom-nav-label">'+x+'</span></a>').join('')}</div></nav><pre id="result">pending</pre><script>
 const dock=document.querySelector('nav'),label=dock.querySelector('.bottom-nav-label'),links=[...dock.querySelectorAll('a')],errors=[];
 const rgb=s=>s.match(/[\\d.]+/g).map(Number);
 const luminance=c=>c.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
 const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
 const dims=()=>[dock.offsetWidth,dock.offsetHeight,...links.map(x=>x.offsetWidth),...links.map(x=>x.offsetHeight)];
 for(const theme of ['light','dark']){
 document.documentElement.dataset.theme=theme;const s=getComputedStyle(dock),bg=rgb(s.backgroundColor),fg=rgb(getComputedStyle(label).color),size=dims();
 if(!s.backdropFilter.includes('blur(1.6px)')||bg.length!==4||bg[3] !== (theme==='light' ? .61 : .67))errors.push(theme+' frost');
 if(getComputedStyle(label).filter!=='none'||s.filter!=='none')errors.push(theme+' foreground blur');
 for(const base of [0,255]){const mixed=bg.slice(0,3).map(x=>x*bg[3]+base*(1-bg[3]));if(contrast(fg,mixed)<4.5)errors.push(theme+' contrast '+contrast(fg,mixed));}
 dock.style.background='var(--dock-surface)';dock.style.backdropFilter='none';if(JSON.stringify(size)!==JSON.stringify(dims()))errors.push(theme+' geometry');dock.style.removeProperty('background');dock.style.removeProperty('backdrop-filter');
 if(links.some(x=>x.offsetHeight<44))errors.push(theme+' touch targets');
 }
 document.getElementById('result').textContent=errors.length?errors.join(';'):'DOCK_PASS';
 </script>`;
 const file=join(dir,'test.html');writeFileSync(file,html);
 const result=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--user-data-dir='+join(dir,'profile'),'--dump-dom','file://'+file],{encoding:'utf8',timeout:25000,maxBuffer:2*1024*1024,stdio:['ignore','pipe','ignore']});
 assert.match(result,/<pre id="result">DOCK_PASS<\/pre>/,result.match(/<pre id="result">.*?<\/pre>/s)?.[0]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
