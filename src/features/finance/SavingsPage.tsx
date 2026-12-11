import {useEffect,useRef,useState,type FormEvent,type MouseEvent,type RefObject} from 'react';
import {Plus,LockKeyhole,Target,ChevronRight,Eye,CheckCircle2} from 'lucide-react';
import {SavingsBalanceCard,GoalProgress,MoneyAmount,copy,type FinanceLocale} from './WeddingFundCard';
import {useBalancePrivacy,useFinanceSummary} from './useFinance';
import {parseAmount,formatSen,type FinanceSummary} from './finance-state.mjs';
import {ContributionEditor} from './ContributionEditor';
import './contributions.css';
import {SavingsOverviewSkeleton} from './FinanceSkeletons';
import {AccountManager} from './AccountManager';
import {GuidedSetup,SetupComplete} from './GuidedSetup';
import {SettingsSheet} from '../../components/SettingsEditor/SettingsEditor';
import {recoveryUrl} from '../auth/session-navigation';
const words={
 en:{title:'Every little step.',intro:'Build our future, one plan at a time.',setup:'Our first account',label:'Account name',placeholder:'e.g. Wedding ASB',opening:'Current recorded balance (RM)',accountNote:'Only include money designated for the wedding. Enter 0 if you are starting from zero. This account is visible to both partners.',create:'Create shared account',target:'Our savings target',targetLabel:'Wedding savings target (RM)',targetNote:'A shared target is optional. It does not change your recorded savings.',save:'Save target',remove:'Clear target',saving:'Saving…',failed:'We could not confirm the change. Refresh before trying again.',conflict:'The saved information changed elsewhere. Review the latest records before trying again.',load:'Use latest target',saved:'Change confirmed. Updating saved records.',invalid:'Enter a valid amount with up to two decimal places.',setupDone:'Your initial account is recorded. Additional accounts and transaction management will be introduced in Savings.',protected:'Reveal financial information to manage your plan.',coming:'Savings setup is not yet active. No financial records can be created from this screen until activation.',readOnly:'Refresh the verified records before making changes.'},
 ms:{title:'Setiap langkah kecil.',intro:'Bina masa depan kita, satu rancangan pada satu masa.',setup:'Akaun pertama kita',label:'Nama akaun',placeholder:'cth. ASB perkahwinan',opening:'Baki semasa yang direkodkan (RM)',accountNote:'Masukkan hanya wang untuk perkahwinan. Masukkan 0 jika bermula dari kosong. Akaun ini boleh dilihat oleh kedua-dua pasangan.',create:'Cipta akaun bersama',target:'Sasaran simpanan kita',targetLabel:'Sasaran simpanan perkahwinan (RM)',targetNote:'Sasaran bersama adalah pilihan. Ia tidak mengubah baki simpanan.',save:'Simpan sasaran',remove:'Padam sasaran',saving:'Menyimpan…',failed:'Perubahan tidak dapat disahkan. Muat semula sebelum mencuba lagi.',conflict:'Rekod telah berubah di tempat lain. Semak rekod terkini sebelum mencuba lagi.',load:'Guna sasaran terkini',saved:'Perubahan disahkan. Mengemas kini rekod.',invalid:'Masukkan amaun sah dengan maksimum dua tempat perpuluhan.',setupDone:'Akaun pertama telah direkodkan. Akaun tambahan dan pengurusan transaksi akan diperkenalkan dalam Simpanan.',protected:'Papar maklumat kewangan untuk mengurus rancangan.',coming:'Persediaan simpanan belum aktif. Rekod kewangan tidak boleh dicipta sehingga diaktifkan.',readOnly:'Muat semula rekod yang disahkan sebelum membuat perubahan.'}
};
const asInput=(n:number|null)=>n===null?'':(BigInt(n)/100n).toString()+'.'+String(BigInt(n)%100n).padStart(2,'0');
type SaveResult='saved'|'conflict'|'failed';
function useFinanceWrite(refresh:()=>Promise<void>){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState<SaveResult|null>(null);
 const active=useRef(true),request=useRef<AbortController|null>(null);
 useEffect(()=>{active.current=true;return()=>{active.current=false;request.current?.abort();};},[]);
 async function save(path:string,method:'POST'|'PATCH',body:object){
  if(request.current||!active.current)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setNotice(null);
  const timer=window.setTimeout(()=>controller.abort(),15000);
  try{
   const r=await fetch(path,{method,body:JSON.stringify(body),headers:{'content-type':'application/json'},credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(!active.current)return;
   if(r.status===401){window.location.replace(recoveryUrl('#savings'));return;}
   if(r.status===409){setNotice('conflict');await refresh();return;}
   if(!r.ok){setNotice('failed');await refresh();return;}
   const v=await r.json();
   if(method==='POST'?v.created!==true:!Number.isSafeInteger(v.revision))throw Error();
   if(active.current){setNotice('saved');await refresh();}
  }catch{if(active.current){setNotice('failed');await refresh();}}
  finally{window.clearTimeout(timer);if(request.current===controller)request.current=null;if(active.current)setBusy(false);}
 }
 return {busy,notice,save,setNotice};
}
function Notice({notice,locale}:{notice:SaveResult|null;locale:FinanceLocale}){const c=words[locale];return notice?<p className="finance-form-notice" role="status">{c[notice]}</p>:null;}
function TargetForm({summary,locale,ready,refresh,open,onClose,trigger}:{summary:FinanceSummary;locale:FinanceLocale;ready:boolean;refresh:()=>Promise<void>;open:boolean;onClose:()=>void;trigger:RefObject<HTMLElement|null>}){
 const c=words[locale],[draft,setDraft]=useState(()=>asInput(summary.targetSen)),[revision,setRevision]=useState(summary.revision);
 const {busy,notice,save,setNotice}=useFinanceWrite(refresh);
 const [requiresReview,setRequiresReview]=useState(false);
 useEffect(()=>{if(notice==='failed'||notice==='conflict')setRequiresReview(true);},[notice]);
 const [confirmClear,setConfirmClear]=useState(false),[discard,setDiscard]=useState(false);
 useEffect(()=>{if(open){setDraft(asInput(summary.targetSen));setRevision(summary.revision);setNotice(null);setRequiresReview(false);setConfirmClear(false);setDiscard(false);}},[open]);
 const parsed=parseAmount(draft),conflict=revision!==summary.revision,changed=parsed!==summary.targetSen,valid=parsed!==null&&parsed>0;
 useEffect(()=>{if(notice==='saved'&&revision!==summary.revision){setDraft(asInput(summary.targetSen));setRevision(summary.revision);}},[notice,revision,summary.revision,summary.targetSen]);
 function submit(e:FormEvent){e.preventDefault();if(open&&!discard&&!confirmClear&&ready&&!busy&&!conflict&&!requiresReview&&valid&&changed)void save('/api/finance/summary','PATCH',{targetSen:parsed,expectedRevision:revision});}
 function loadLatest(){setDraft(asInput(summary.targetSen));setRevision(summary.revision);setNotice(null);setRequiresReview(false);}
 function close(){if(busy)return;if(discard||confirmClear){setDiscard(false);setConfirmClear(false);return;}if(draft!==asInput(summary.targetSen)){setDiscard(true);return;}onClose();}
 const cancel=locale==='ms'?'Batal':'Cancel';
 return <SettingsSheet open={open} title={c.target} closeText={locale==='ms'?'Tutup':'Close'} onClose={close} trigger={trigger} id="finance-target-sheet"><form className="finance-form finance-target-form" onSubmit={submit}>
  {discard?<><p role="alert">{locale==='ms'?'Buang perubahan belum disimpan?':'Discard unsaved changes?'}</p><button type="button" className="finance-primary" onClick={()=>{setDiscard(false);onClose();}}>{locale==='ms'?'Buang perubahan':'Discard changes'}</button><button type="button" className="finance-secondary" onClick={()=>setDiscard(false)}>{locale==='ms'?'Teruskan mengedit':'Continue editing'}</button></>:confirmClear?<><p>{c.remove}? {c.targetNote}</p><button type="button" className="finance-primary" disabled={!ready||busy||conflict} onClick={()=>{setConfirmClear(false);void save('/api/finance/summary','PATCH',{targetSen:null,expectedRevision:revision});}}>{c.remove}</button><button type="button" className="finance-secondary" onClick={()=>setConfirmClear(false)}>{cancel}</button></>:<><p>{c.targetNote}</p>
  <label htmlFor="finance-target">{c.targetLabel}</label><input id="finance-target" placeholder="0.00" inputMode="decimal" autoComplete="off" maxLength={14} value={draft} onChange={e=>{setDraft(e.target.value);if(notice==='saved')setNotice(null);}} disabled={busy||!ready||conflict}/>
  {draft!==''&&!valid&&<p role="status">{c.invalid}</p>}
  <div className="finance-form-actions"><button className="finance-primary" disabled={busy||!ready||!valid||!changed||conflict||requiresReview}>{busy?c.saving:c.save}</button>{summary.targetSen!==null&&!conflict&&<button type="button" className="finance-secondary" disabled={busy||!ready||requiresReview} onClick={()=>setConfirmClear(true)}>{c.remove}</button>}</div>
  {(conflict||requiresReview)&&<><p role="status">{notice==='saved'?c.saved:c.conflict}</p><button type="button" className="finance-secondary" disabled={!ready||busy} onClick={loadLatest}>{c.load}</button></>}
  {!conflict&&<Notice notice={notice} locale={locale}/>}
  <button type="button" className="finance-secondary" disabled={busy} onClick={close}>{notice==='saved'?(locale==='ms'?'Selesai':'Done'):cancel}</button></>}
 </form></SettingsSheet>;
}
export function SavingsPage({locale}:{locale:FinanceLocale}){
 const c=words[locale],{view,refresh}=useFinanceSummary(),{hidden,toggle}=useBalancePrivacy(),s=view.summary;
 const ready=view.status==='ready';
 const [started,setStarted]=useState(false),[completed,setCompleted]=useState(false),[detailOpen,setDetailOpen]=useState(false),[recordOpen,setRecordOpen]=useState(false),[targetOpen,setTargetOpen]=useState(false);
 const recordTrigger=useRef<HTMLElement|null>(null),goalRef=useRef<HTMLElement|null>(null);
 useEffect(()=>{if(hidden||!s?.contributions||started||detailOpen)setRecordOpen(false);if(hidden||!s||started||detailOpen)setTargetOpen(false);},[hidden,!!s,!!s?.contributions,started,detailOpen]);
 const detailVisible=detailOpen&&!hidden&&!!s&&!started;
 useEffect(()=>{document.documentElement.classList.toggle('finance-contextual',detailVisible||started&&!hidden);return()=>document.documentElement.classList.remove('finance-contextual');},[detailVisible,started,hidden]);
 useEffect(()=>{if(hidden||!s)setDetailOpen(false);},[hidden,!!s]);
 // Avoid a floating navigation overlay while the software keyboard is active.
 useEffect(()=>{const viewport=window.visualViewport;const update=()=>{const focused=document.activeElement;const editing=focused instanceof HTMLInputElement&&focused.type!=='checkbox';document.documentElement.classList.toggle('finance-keyboard',!!editing&&!!viewport&&window.innerHeight-viewport.height>120);};viewport?.addEventListener('resize',update);document.addEventListener('focusin',update);document.addEventListener('focusout',update);return()=>{viewport?.removeEventListener('resize',update);document.removeEventListener('focusin',update);document.removeEventListener('focusout',update);document.documentElement.classList.remove('finance-keyboard');};},[]);
 useEffect(()=>{if(view.status==='denied'||view.status==='disabled'||hidden){setStarted(false);setCompleted(false);}},[view.status,hidden]);
 useEffect(()=>{const reset=()=>{setStarted(false);setCompleted(false);};const visible=()=>{if(document.visibilityState!=='visible')reset();};document.addEventListener('visibilitychange',visible);window.addEventListener('pagehide',reset);return()=>{document.removeEventListener('visibilitychange',visible);window.removeEventListener('pagehide',reset);};},[]);
 const initial=!!s&&s.balanceSen===null;
 const goal=s&&!hidden&&initial?<button className="finance-primary" disabled={!ready} onClick={()=>{setStarted(true);window.scrollTo(0,0);}}>{copy[locale].setup}</button>:s&&!hidden&&!initial?<SavingsGoal summary={s} locale={locale} ready={ready} onOpen={e=>{goalRef.current=e.currentTarget;setTargetOpen(true);}}/>:null;
 return <div className="finance-page" lang={locale}>
  {!detailVisible&&<><header className="finance-page-header"><span className="finance-eyebrow">{locale==='ms'?'SIMPANAN KITA':'OUR SAVINGS'}</span><h1 id="section-title" tabIndex={-1}>{c.title}</h1><p>{c.intro}</p></header>
  <SavingsBalanceCard view={view} locale={locale} hidden={hidden} onToggle={toggle} onRefresh={()=>void refresh()}/></>}
  {!hidden&&!s&&!started&&view.status==='loading'&&<SavingsOverviewSkeleton locale={locale}/>}
  {!hidden&&s&&!started&&!detailVisible&&!initial&&s.contributions&&<div className="finance-simple-actions content-reveal content-reveal-secondary"><button type="button" className="finance-primary finance-record-action" disabled={!ready} onClick={e=>{recordTrigger.current=e.currentTarget;setRecordOpen(true);}}><Plus size={19} aria-hidden="true"/>{locale==='ms'?'Rekod simpanan':'Record savings'}</button></div>}
  {!hidden&&s?.contributions&&!started&&!detailVisible&&!initial&&<ContributionEditor locale={locale} mode="record" open={recordOpen} ready={ready} refresh={refresh} onClose={()=>setRecordOpen(false)} trigger={recordTrigger}/>}
  {!hidden&&s&&!started&&!detailVisible&&!initial&&<TargetForm summary={s} locale={locale} ready={ready} refresh={refresh} open={targetOpen} onClose={()=>setTargetOpen(false)} trigger={goalRef}/>}
  {!hidden&&s&&!started&&<AccountManager locale={locale} summary={s} ready={ready} refresh={refresh} onDetailChange={setDetailOpen} onHide={toggle} goal={goal}/>}
  {!detailVisible&&(view.status==='disabled'?<p className="finance-page-note"><LockKeyhole size={17} aria-hidden="true"/>{c.coming}</p>:completed&&s&&s.balanceSen!==null&&ready?<SetupComplete locale={locale}/>:hidden&&s?<SavingsPrivacyPanel locale={locale} onReveal={toggle}/>:!hidden&&started&&(initial||!s)&&view.status!=='denied'?<GuidedSetup summary={s} locale={locale} ready={ready} refresh={refresh} onComplete={()=>{setCompleted(true);setStarted(false);}} onCancel={()=>setStarted(false)}/>:s&&!hidden?<>{!ready&&<p className="finance-page-note" role="status">{c.readOnly}</p>}</>:null)}
 </div>;
}

/** Display-only: the existing editor and server revision checks own all writes. */
export function SavingsGoal({summary:s,locale,ready,onOpen}:{summary:FinanceSummary;locale:FinanceLocale;ready:boolean;onOpen:(e:MouseEvent<HTMLButtonElement>)=>void}){
 const c=words[locale],set=s.targetSen!==null,achieved=s.state==='achieved',Icon=achieved?CheckCircle2:Target;
 const action=set?(locale==='ms'?'Ubah sasaran':'Edit target'):(locale==='ms'?'Tetapkan sasaran pertama':'Set our first target');
 return <section className="finance-goal-section finance-goal-panel savings-goal-panel" aria-label={c.target}>
  <button type="button" className="finance-goal-row" aria-label={set?c.target+': RM '+formatSen(s.targetSen!,locale)+'. '+action:undefined} disabled={!ready} onClick={onOpen}>
   <span className="finance-goal-emblem"><Icon size={20} aria-hidden="true"/></span>
   <span className="finance-goal-identity"><strong>{c.target}</strong>{set?<small><MoneyAmount sen={s.targetSen!} locale={locale}/></small>:<small>{action}</small>}</span>
   <ChevronRight size={16} aria-hidden="true"/>
  </button>
  {s.progressTenths!==null&&s.remainingSen!==null&&<div className="finance-simple-progress"><GoalProgress summary={s} locale={locale}/><div className="savings-goal-remainder"><span>{s.surplusSen?copy[locale].above:copy[locale].remaining}</span><MoneyAmount sen={s.surplusSen||s.remainingSen} locale={locale}/></div>{achieved&&<p className="savings-goal-achieved">{copy[locale].achieved}</p>}</div>}
 </section>;
}
export function SavingsPrivacyPanel({locale,onReveal}:{locale:FinanceLocale;onReveal:()=>void}){
 return <section className="savings-privacy-panel" aria-labelledby="savings-private-title">
  <div className="savings-private-intro"><span className="savings-private-emblem"><LockKeyhole size={20} aria-hidden="true"/></span><div><h2 id="savings-private-title">{locale==='ms'?'Simpanan anda kekal peribadi.':'Your savings, kept private.'}</h2><p>{words[locale].protected}</p></div></div>
  <button type="button" className="finance-secondary" onClick={onReveal}><Eye size={18} aria-hidden="true"/>{copy[locale].show}</button>
 </section>;
}
