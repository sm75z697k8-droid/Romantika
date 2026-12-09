import {useEffect,useRef,useState} from 'react';
import {CheckCircle2,HeartHandshake,Target,Wallet,Users} from 'lucide-react';
import {SettingsSheet} from '../../components/SettingsEditor/SettingsEditor';
import {MoneyAmount,type FinanceLocale} from './WeddingFundCard';
import {defaultSavingsName,resolveSavingsName} from './simple-savings.mjs';
import {parseAmount,type FinanceSummary} from './finance-state.mjs';
import {recoveryUrl} from '../auth/session-navigation';
const words={
 en:{steps:['A dream to work towards.','Every little step counts.','Our first little step.'],target:'Wedding savings target (RM)',targetNote:'Choose a target together, or leave it for later.',account:'Savings name (optional)',fundName:'Savings name',opening:'How much have we saved so far? (RM)',note:'Include existing wedding savings only. Opening savings are not attributed to either partner. Zero is a valid beginning.',next:'Continue',skip:'Set a target later',back:'Back',review:'Review our plan',confirm:'Create our wedding fund',edit:'Continue editing',close:'Close',unset:'Not set',shared:'Visible to both authorized partners',saving:'Creating…',failed:'Creation could not be confirmed. Refresh and review the saved plan before retrying.',conflict:'The saved plan changed. Review the latest target before retrying.',latest:'Use latest target',done:'Our future begins here.',doneNote:'Our wedding fund has been created and confirmed by the server.',home:'Return to Home',keep:'Keep existing target',step:'Step',locked:'Refresh verified records before continuing.'},
 ms:{steps:['Impian untuk dicapai.','Setiap langkah bermakna.','Langkah pertama kita.'],target:'Sasaran simpanan perkahwinan (RM)',targetNote:'Pilih sasaran bersama atau tetapkan kemudian.',account:'Nama simpanan (pilihan)',fundName:'Nama simpanan',opening:'Berapa banyak telah kita simpan? (RM)',note:'Masukkan simpanan perkahwinan sedia ada sahaja. Baki permulaan tidak dikira sebagai sumbangan pasangan. Bermula dengan sifar juga sah.',next:'Teruskan',skip:'Tetapkan kemudian',back:'Kembali',review:'Semak rancangan',confirm:'Cipta tabung perkahwinan',edit:'Teruskan mengedit',close:'Tutup',unset:'Belum ditetapkan',shared:'Boleh dilihat oleh kedua-dua pasangan yang dibenarkan',saving:'Mencipta…',failed:'Penciptaan tidak dapat disahkan. Muat semula dan semak rekod sebelum mencuba lagi.',conflict:'Rancangan telah berubah. Semak sasaran terkini sebelum mencuba lagi.',latest:'Guna sasaran terkini',done:'Masa depan kita bermula di sini.',doneNote:'Tabung perkahwinan telah dicipta dan disahkan oleh pelayan.',home:'Kembali ke Utama',keep:'Kekalkan sasaran sedia ada',step:'Langkah',locked:'Muat semula rekod sebelum meneruskan.'}
};
const input=(n:number|null)=>n===null?'':String(BigInt(n)/100n)+'.'+String(BigInt(n)%100n).padStart(2,'0');
export function GuidedSetup({summary,locale,ready,refresh,onComplete,onCancel}:{summary:FinanceSummary|null;locale:FinanceLocale;ready:boolean;refresh:()=>Promise<void>;onComplete:()=>void;onCancel:()=>void}){
 const c=words[locale],[step,setStep]=useState(0),[target,setTarget]=useState(()=>input(summary?.targetSen??null)),[revision,setRevision]=useState(summary?.revision??0),[label,setLabel]=useState(''),[opening,setOpening]=useState('0'),[custom,setCustom]=useState(false),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[blocked,setBlocked]=useState(false);
 const trigger=useRef<HTMLElement|null>(null),request=useRef<AbortController|null>(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current?.abort();};},[]);
 const conflict=!!summary&&summary.revision!==revision,existing=!!summary&&summary.balanceSen!==null;
 const t=parseAmount(target),b=parseAmount(opening),validTarget=target===''||(t!==null&&t>0),resolvedLabel=resolveSavingsName(label),validAccount=resolvedLabel!==null&&b!==null;
 const allowed=ready&&!!summary&&!existing&&!conflict&&!busy&&!blocked;
 function close(){if(!request.current)setOpen(false);}
 function latest(){if(!summary||!ready)return;setRevision(summary.revision);setTarget(input(summary.targetSen));setStep(0);setBlocked(false);setNotice('');}
 async function save(){
  if(!allowed||!validTarget||!validAccount||request.current)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setNotice('');
  const timer=window.setTimeout(()=>controller.abort(),15000);
  try{
   const r=await fetch('/api/finance/setup',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},signal:controller.signal,body:JSON.stringify({label:resolvedLabel,openingSen:b,targetSen:t,expectedRevision:revision})});
   if(!alive.current)return;
   if(r.status===401){window.location.replace(recoveryUrl('#savings'));return;}
   if(r.status===403){setBlocked(true);setOpen(false);await refresh();return;}
   if(r.status===409){setNotice(c.conflict);setBlocked(true);setOpen(false);await refresh();return;}
   if(!r.ok||(await r.json()).created!==true)throw Error();
   if(alive.current){setOpen(false);onComplete();await refresh();}
  }catch{if(alive.current){setNotice(c.failed);setBlocked(true);setOpen(false);await refresh();}}
  finally{clearTimeout(timer);request.current=null;if(alive.current)setBusy(false);}
 }
 const Icon=[Target,Wallet,HeartHandshake][step];
 const [cancel,setCancel]=useState(false);
 const dirty=!!label.trim()||opening!=='0'||target!==input(summary?.targetSen??null);
 const cancelText=locale==='ms'?'Batal':'Cancel';
 return <section className="finance-form finance-wizard" aria-label={c.steps[step]}>
  <button type="button" className="finance-secondary" disabled={busy} onClick={e=>{trigger.current=e.currentTarget;if(dirty)setCancel(true);else onCancel();}}>{cancelText}</button><div className="finance-step-label">{c.step} {step+1} / 3</div><div className="finance-step-track" aria-hidden="true">{[0,1,2].map(i=><span key={i} data-active={i<=step}/>)}</div>
  <div className="finance-wizard-step" key={step}><Icon size={25} aria-hidden="true"/><h2>{c.steps[step]}</h2>
  {step===0?<><p>{c.targetNote}</p><label htmlFor="wizard-target">{c.target}</label><input id="wizard-target" inputMode="decimal" autoComplete="off" value={target} maxLength={14} disabled={!allowed} onChange={e=>setTarget(e.target.value)}/><button className="finance-primary" disabled={!allowed||!validTarget} onClick={()=>setStep(1)}>{c.next}</button><button className="finance-secondary" disabled={!allowed} onClick={()=>{setTarget(input(summary?.targetSen??null));setStep(1);}}>{summary?.targetSen!==null&&summary?.targetSen!==undefined?c.keep:c.skip}</button></>:step===1?<><p>{c.note}</p><label htmlFor="wizard-opening">{c.opening}</label><input id="wizard-opening" inputMode="decimal" autoComplete="off" maxLength={14} value={opening} disabled={!allowed} onChange={e=>setOpening(e.target.value)}/><details className="finance-setup-options" open={custom} onToggle={e=>setCustom(e.currentTarget.open)}><summary>{locale==='ms'?'Pilihan tambahan':'Additional options'}</summary><label htmlFor="wizard-label">{c.account}</label><input id="wizard-label" autoComplete="off" maxLength={80} placeholder={defaultSavingsName} value={label} disabled={!allowed} onChange={e=>setLabel(e.target.value)}/><p>{locale==='ms'?'Biarkan kosong untuk nama lalai. Anda boleh menamakan semula kemudian.':'Leave blank for Wedding Savings. You can rename it later.'}</p></details><button className="finance-primary" disabled={!allowed||!validAccount} onClick={()=>setStep(2)}>{c.review}</button></>:<><Review locale={locale} label={resolvedLabel??defaultSavingsName} opening={b} target={t??summary?.targetSen??null}/><button className="finance-primary" disabled={!allowed||!validTarget||!validAccount} onClick={e=>{trigger.current=e.currentTarget;setOpen(true);}}>{busy?c.saving:c.confirm}</button></>}
  {step>0&&<button className="finance-secondary" disabled={busy} onClick={()=>setStep(v=>v-1)}>{c.back}</button>}</div>
  {(notice||conflict||!ready)&&<p role="status">{notice||(conflict?c.conflict:c.locked)}</p>}
  {(blocked||conflict)&&!existing&&<button className="finance-secondary" disabled={!ready||busy} onClick={latest}>{c.latest}</button>}
  <SettingsSheet open={open&&!!summary&&!existing&&!conflict&&(ready||busy)} title={c.steps[2]} closeText={c.close} onClose={close} trigger={trigger} id="finance-create-confirm"><Review locale={locale} label={resolvedLabel??defaultSavingsName} opening={b} target={t??summary?.targetSen??null}/><button type="button" className="finance-primary" disabled={!allowed} onClick={()=>void save()}>{busy?c.saving:c.confirm}</button><button type="button" className="finance-secondary" disabled={busy} onClick={close}>{c.edit}</button></SettingsSheet>
 <SettingsSheet open={cancel} title={locale==='ms'?'Buang draf?':'Discard setup draft?'} closeText={c.close} trigger={trigger} id="finance-setup-cancel" onClose={()=>setCancel(false)}><button className="finance-primary" onClick={onCancel}>{cancelText}</button><button className="finance-secondary" onClick={()=>setCancel(false)}>{c.edit}</button></SettingsSheet>
 </section>;
}
function Review({locale,label,opening,target}:{locale:FinanceLocale;label:string;opening:number|null;target:number|null}){const c=words[locale];return <div className="finance-review"><span>{c.target}</span>{target===null?<strong>{c.unset}</strong>:<MoneyAmount sen={target} locale={locale}/>}<span>{c.fundName}</span><strong>{label}</strong><span>{c.opening}</span>{opening!==null&&<MoneyAmount sen={opening} locale={locale} large/>}<p><Users size={16} aria-hidden="true"/>{c.shared}</p></div>;}
export function SetupComplete({locale}:{locale:FinanceLocale}){const c=words[locale];return <section className="finance-form finance-complete" role="status"><CheckCircle2 size={44} aria-hidden="true"/><h2>{c.done}</h2><p>{c.doneNote}</p><a className="finance-primary" href="#home">{c.home}</a></section>;}
