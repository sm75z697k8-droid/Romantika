import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MorePage} from '../../../src/features/more/MorePage';
import {setAppearance} from '../../../src/features/appearance/appearance';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
let config,actions=[],refreshes=0,signouts=0;
const host=document.getElementById('root'),result=window.parent.document.getElementById('result');
const check=(v,m)=>{if(!v)throw Error(m)},pause=()=>new Promise(r=>setTimeout(r,25));
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],rect=e=>e.getBoundingClientRect(),round=n=>Math.round(n*100)/100;
async function wait(fn,msg){for(let i=0;i<100;i++){const v=fn();if(v)return v;await pause()}throw Error(msg)}
function App(){
 const [state,setState]=useState({locale:'en',name:'Synthetic Owner',role:'owner',busy:false,syncing:false,problem:'',lastSynced:1797000000000});config=setState;
 return <MorePage profileNotice={false} milestoneNotice={false} profile={{displayName:state.name,locale:state.locale,completedChapters:3}} workspace={{role:state.role,partnerName:'Synthetic Companion',anniversary:'2025-03-28',weddingDate:null}} syncing={state.syncing} lastSynced={state.lastSynced} busy={state.busy} problem={state.problem} signOutProblem={state.signOutProblem} onOpen={(d,f)=>actions.push([d,f])} onRefresh={()=>refreshes++} onSignOut={()=>signouts++} returnFocus={null} returnScroll={0} onFocusRestored={()=>{}}/>;
}
window.fetch=async()=>{throw Error('unexpected network request')};
createRoot(host).render(<App/>);
const row=i=>all('.more-row')[i];
async function sheet(i,title){const trigger=row(i);q('#section-title').focus();trigger.click();await wait(()=>q('dialog[open]'),'sheet missing');check(q('#more-dialog-title').textContent===title,'wrong sheet '+title);check(document.activeElement===q('#more-dialog-title'),'initial focus');q('dialog[open] .more-dialog-close').click();await wait(()=>!q('dialog[open]'),'sheet retained');check(document.activeElement===trigger,'trigger focus not restored '+title)}
function measure(context){
 const rows=all('.more-row');check(rows.length===6,'row count');
 for(const panel of all('.more-personal>.more-panel,.more-security>.more-panel')){
  const b=rect(panel);check(panel.scrollWidth<=panel.clientWidth+1,'panel overflow '+context);
  const rs=[...panel.querySelectorAll('.more-row')],x=rect(rs[0].querySelector('.more-row-icon')).left,tail=rect(rs[0].lastElementChild).right;
  for(const e of rs){
   const box=rect(e);check(box.width>=44&&box.height>=44,'tap target '+context);
   check(Math.abs(rect(e.querySelector('.more-row-icon')).left-x)<1,'icon alignment '+context);
   check(Math.abs(rect(e.lastElementChild).right-tail)<2,'tail alignment '+context);
   check(e.scrollWidth<=e.clientWidth+1,'row overflow '+context);
   for(const el of e.querySelectorAll('.more-row-copy strong,.more-row-copy>span,.more-value')){
    const range=document.createRange();range.selectNodeContents(el);const t=range.getBoundingClientRect(),a=rect(el);
    check(t.left>=a.left-1&&t.right<=a.right+1&&t.top>=a.top-2&&t.bottom<=a.bottom+2,'text containment '+context+' '+el.textContent);
    check(a.left>=b.left-1&&a.right<=b.right+1,'panel containment '+context);
   }
  }
 }
 check(getComputedStyle(row(0)).touchAction==='manipulation','touch action');
 check(getComputedStyle(row(0)).transitionDuration==='0s','reduced motion');
}
async function run(){
 await wait(()=>row(5),'rows missing');
 row(0).click();row(1).click();check(JSON.stringify(actions)===JSON.stringify([['edit',null],['edit','language']]),'profile and language callbacks');
 await sheet(2,'Appearance');await sheet(3,'Your account.');await sheet(4,'Private by nature.');
 row(2).click();await wait(()=>q('dialog[open]'),'appearance missing');q('.more-theme-options button:nth-child(2)').click();await wait(()=>q('.more-theme-options button:nth-child(2)')?.getAttribute('aria-pressed')==='true','dark selection committed');q('.more-dialog-out').click();await wait(()=>!q('dialog[open]')&&row(2).textContent.includes('Midnight'),'theme apply');
 check(document.activeElement===row(2),'theme apply focus');check(row(2).querySelector('.lucide-moon'),'theme icon');
 check(row(5).querySelectorAll('.lucide-refresh-cw').length===1,'one refresh symbol');
 check(q('.more-footer').querySelectorAll('button').length===1,'single release link');
 q('.more-footer button').click();await wait(()=>q('dialog[open]')?.textContent.includes('Journey'),'current release');
 q('.more-dialog-close').click();await wait(()=>!q('dialog[open]'),'release closed');
 q('.more-signout').click();await wait(()=>q('dialog[open]'),'sign-out confirmation');
 config(s=>({...s,signOutProblem:'Synthetic sign-out failure'}));
 await wait(()=>q('dialog[open] [role=alert]')?.textContent==='Synthetic sign-out failure','sign-out error in sheet');
 check(row(5).textContent.includes('Last checked'),'sign-out failure preserves refresh state');
 q('.more-dialog-stay').click();await wait(()=>!q('dialog[open]'),'cancel sign-out');
 config(s=>({...s,signOutProblem:''}));await pause();
 row(5).click();check(refreshes===1,'refresh callback');
 config(s=>({...s,syncing:true}));await wait(()=>row(5).disabled,'sync disabled');row(5).click();check(refreshes===1,'disabled refresh executed');check(row(5).querySelector('[role=status]').textContent==='Checking securely…','sync status');
 config(s=>({...s,syncing:false,problem:'Synthetic unavailable'}));await wait(()=>!row(5).disabled,'sync recovered');check(row(5).querySelector('[role=status]').textContent==='Connection status unavailable','error state');
 config(s=>({...s,problem:'',busy:true}));await wait(()=>all('.more-row').every(e=>e.disabled),'busy rows');row(0).click();check(actions.length===2,'disabled profile action');
 config(s=>({...s,busy:false}));await wait(()=>!row(0).disabled,'busy reset');
 let cases=0;const metrics=[];
 const style=document.createElement('style');document.head.append(style);
 // Compare original M1 row layout with M2 at the same markup and width.
 const baseline='.more-personal>.more-panel,.more-security>.more-panel{padding-inline:14px;container:none}.more-row,.more-row[data-has-value=true]{display:flex;gap:12px;min-height:56px;padding:12px 2px}.more-value{max-width:40%;text-align:end;line-height:1.5}.more-row-copy{gap:3px}';
 for(const locale of ['en','ms'])for(const name of ['Synthetic Owner','SyntheticOwnerWithAnExceptionallyLongUnbrokenName'])for(const role of ['owner','partner']){
  config(s=>({...s,locale,name,role}));await pause();
  for(const width of [280,335,390,560,760]){
   host.style.width=width+'px';
   for(const scale of [1,2])for(const theme of ['light','dark']){
    document.documentElement.style.fontSize=16*scale+'px';setAppearance(theme);await pause();
    measure([locale,name,role,width,scale,theme].join('/'));cases++;
    if(width===390&&scale===1&&theme==='light'&&name==='Synthetic Owner'&&role==='owner'){
     const panels=()=>all('.more-personal>.more-panel,.more-security>.more-panel').map(e=>round(rect(e).height));const after=panels();style.textContent=baseline;const before=panels();style.textContent='';metrics.push({locale,before,after});check(after[0]<before[0]&&after[1]<before[1],'ordinary panel not compact');
    }
   }
  }
 }
 document.documentElement.style.fontSize='';host.style.width='390px';row(0).focus();check(document.activeElement===row(0),'keyboard focus');check(getComputedStyle(row(0)).outlineWidth==='2px','focus ring');
 check(signouts===0&&refreshes===1&&actions.length===2,'unexpected actions');
 result.textContent='M2_PASS '+JSON.stringify({cases,metrics});
}
run().catch(e=>{result.textContent='ERROR: '+e.message});
