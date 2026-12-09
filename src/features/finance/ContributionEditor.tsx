import {useEffect,useRef,useState,type FormEvent,type RefObject} from 'react';
import {CheckCircle2,Plus,RotateCcw,ShieldCheck} from 'lucide-react';
import {SettingsSheet} from '../../components/SettingsEditor/SettingsEditor';
import {MoneyAmount,type FinanceLocale} from './WeddingFundCard';
import {parseAmount,formatSen} from './finance-state.mjs';
import {activityDay,activityTime} from './account-presentation.mjs';
import {contributionKey,isContributionData,matchesContributionReceipt,canRecordContribution,type ContributionData,type ContributionActivity,type PendingContribution,type ContributionReceipt} from './contribution-client.mjs';
import {ActivitySkeleton} from './FinanceSkeletons';
import {useContributionSession} from './ContributionSession';
import {recoveryUrl} from '../auth/session-navigation';
const copy={
 en:{record:'Record contribution',history:'Contribution history',title:'A little step forward.',intro:'Record money you have already set aside for our wedding. This does not transfer money.',account:'To savings account',amount:'Amount (RM)',by:'Contributed by you',review:'Review contribution',confirm:'Confirm record',cancel:'Cancel',close:'Close',back:'Back',saving:'Saving…',loading:'Checking verified records…',failed:'Could not load records. Try again.',refresh:'Refresh records',noAccount:'Set up a shared wedding account in Savings first.',invalid:'Enter a positive amount with up to two decimals, within the account balance limit.',estimate:'Estimated account balance after recording',reverse:'Reverse contribution',reverseNote:'This creates a full linked correction, not a withdrawal. The original record remains in history. Only your own eligible contribution can be reversed.',confirmReverse:'Confirm reversal',done:'Contribution recorded',reversedDone:'Contribution reversed',replay:'Previously confirmed record recovered.',receipt:'Transaction reference',date:'Recorded',none:'No contribution activity yet.',latest:'Latest 100 contribution and reversal records',you:'You',partner:'Partner',unallocated:'Unallocated',reversed:'Reversed',entry:'Contribution',undoEntry:'Contribution reversed',blocked:'Reversal unavailable: already reversed, not yours, archived or insufficient balance.',conflict:'This operation is no longer eligible or the request conflicts. Review the latest records before trying again.',uncertain:'The result is not confirmed. Retry the same request to avoid recording it twice. Do not create another contribution for this money.',retry:'Retry same request',pending:'Unconfirmed request',discard:'Discard unsaved contribution?',stay:'Continue editing',discardYes:'Discard changes',readOnly:'Refresh verified records before making changes.',returnHistory:'View history',doneClose:'Done',savingNote:'Keep this screen open while the record is confirmed.',reloadWarning:'If you reload or sign out before confirmation, check history before recording the same money again.'},
 ms:{record:'Rekod sumbangan',history:'Sejarah sumbangan',title:'Satu langkah kecil.',intro:'Rekod wang yang telah anda asingkan untuk perkahwinan. Ini tidak memindahkan wang.',account:'Ke akaun simpanan',amount:'Amaun (RM)',by:'Disumbangkan oleh anda',review:'Semak sumbangan',confirm:'Sahkan rekod',cancel:'Batal',close:'Tutup',back:'Kembali',saving:'Menyimpan…',loading:'Menyemak rekod disahkan…',failed:'Rekod tidak dapat dimuatkan. Cuba lagi.',refresh:'Muat semula rekod',noAccount:'Sediakan akaun perkahwinan bersama dalam Simpanan dahulu.',invalid:'Masukkan amaun positif dengan maksimum dua perpuluhan, dalam had baki akaun.',estimate:'Anggaran baki akaun selepas direkodkan',reverse:'Songsangkan sumbangan',reverseNote:'Ini mencipta pembetulan penuh yang dipautkan, bukan pengeluaran. Rekod asal dikekalkan. Hanya sumbangan anda yang layak boleh disongsangkan.',confirmReverse:'Sahkan songsangan',done:'Sumbangan direkodkan',reversedDone:'Sumbangan disongsangkan',replay:'Rekod yang telah disahkan dipulihkan.',receipt:'Rujukan transaksi',date:'Direkodkan',none:'Tiada aktiviti sumbangan lagi.',latest:'100 rekod sumbangan dan songsangan terkini',you:'Anda',partner:'Pasangan',unallocated:'Belum diperuntukkan',reversed:'Disongsangkan',entry:'Sumbangan',undoEntry:'Sumbangan disongsangkan',blocked:'Songsangan tidak tersedia: sudah disongsangkan, bukan milik anda, diarkibkan atau baki tidak mencukupi.',conflict:'Operasi tidak lagi layak atau permintaan bercanggah. Semak rekod terkini sebelum mencuba lagi.',uncertain:'Keputusan belum disahkan. Cuba semula permintaan yang sama untuk mengelakkan rekod berganda. Jangan cipta sumbangan lain untuk wang ini.',retry:'Cuba semula permintaan sama',pending:'Permintaan belum disahkan',discard:'Buang sumbangan belum disimpan?',stay:'Teruskan mengedit',discardYes:'Buang perubahan',readOnly:'Muat semula rekod disahkan sebelum membuat perubahan.',returnHistory:'Lihat sejarah',doneClose:'Selesai',savingNote:'Kekalkan skrin ini semasa rekod disahkan.',reloadWarning:'Jika anda memuat semula atau log keluar sebelum pengesahan, semak sejarah sebelum merekodkan wang yang sama.'}
};
export type ContributionMode='record'|'history';
type Step='edit'|'review'|'history'|'reverse'|'receipt'|'uncertain'|'discard';
export function ContributionEditor({locale,mode,open,ready,refresh,onClose,trigger}:{locale:FinanceLocale;mode:ContributionMode;open:boolean;ready:boolean;refresh:()=>Promise<void>;onClose:()=>void;trigger:RefObject<HTMLElement|null>}){
 const c=copy[locale],session=useContributionSession();
 const [data,setData]=useState<ContributionData|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(false),[step,setStep]=useState<Step>('edit'),[amount,setAmount]=useState(''),[accountId,setAccountId]=useState(''),[selected,setSelected]=useState<ContributionActivity|null>(null),[receipt,setReceipt]=useState<ContributionReceipt|null>(null),[replay,setReplay]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(false);
 const alive=useRef(true),read=useRef<AbortController|null>(null),write=useRef<AbortController|null>(null),wasOpen=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;read.current?.abort();write.current?.abort();};},[]);
 async function load(){
  read.current?.abort();const ac=new AbortController();read.current=ac;setLoading(true);setError(false);setData(null);
  const timer=window.setTimeout(()=>ac.abort(),15000);
  try{
   const r=await fetch('/api/finance/contributions',{credentials:'same-origin',cache:'no-store',signal:ac.signal});
   if(!alive.current||read.current!==ac)return;
   if(r.status===401){window.location.replace(recoveryUrl());return;}
   if(!r.ok)throw Error();const d=await r.json();
   if(!isContributionData(d))throw Error();
   if(alive.current&&read.current===ac){setData(d);setAccountId(old=>d.accounts.some(x=>x.id===old)?old:d.accounts[0]?.id??'');}
  }catch{if(alive.current&&read.current===ac)setError(true);}
  finally{window.clearTimeout(timer);if(alive.current&&read.current===ac){setLoading(false);read.current=null;}}
 }
 useEffect(()=>{
  if(open&&!wasOpen.current){setStep(session.current.pending?'uncertain':mode==='record'?'edit':'history');setAmount('');setAccountId('');setSelected(null);setReceipt(null);setReplay(false);setNotice(false);void load();}
  if(!open&&wasOpen.current){read.current?.abort();read.current=null;setData(null);setAmount('');setAccountId('');setSelected(null);setReceipt(null);}
  wasOpen.current=open;
 },[open,mode]);
 const account=data?.accounts.find(a=>a.id===accountId),parsed=parseAmount(amount),valid=canRecordContribution(account,parsed);
 const eligible=!!selected&&!!data?.activity.some(x=>x.eventId===selected.eventId&&x.canReverse===1);
 function close(){
  if(busy)return;
  if(step==='discard'){setStep('edit');return;}
  if((step==='edit'&&amount.trim())||step==='review'){setStep('discard');return;}
  onClose();
 }
 function review(e:FormEvent){e.preventDefault();if(ready&&!busy&&!loading&&valid)setStep('review');}
 async function submit(pending:PendingContribution){
  if(!ready||session.current.inFlight||write.current)return;
  session.current.pending=pending;session.current.inFlight=true;setBusy(true);setNotice(false);
  const ac=new AbortController();write.current=ac;const timer=window.setTimeout(()=>ac.abort(),15000);
  try{
   const r=await fetch('/api/finance/contributions',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(pending.payload),credentials:'same-origin',cache:'no-store',signal:ac.signal});
   if(!alive.current||write.current!==ac)return;
   if(r.status===401){window.location.replace(recoveryUrl());return;}
   if(r.status===409||r.status===400){session.current.pending=null;setNotice(true);setStep('history');await Promise.all([refresh(),load()]);return;}
   if(!r.ok)throw Error();
   const result=await r.json();if(!matchesContributionReceipt(result,pending))throw Error();
   if(!alive.current||write.current!==ac)return;
   session.current.pending=null;setReceipt(result.receipt);setReplay(result.replayed);setAmount('');setSelected(null);setStep('receipt');await Promise.all([refresh(),load()]);
  }catch{if(alive.current&&write.current===ac)setStep('uncertain');}
  finally{window.clearTimeout(timer);session.current.inFlight=false;if(write.current===ac)write.current=null;if(alive.current)setBusy(false);}
 }
 function confirmRecord(){if(!valid||!account||parsed===null||!ready||loading||busy)return;void submit({payload:{action:'record',requestKey:contributionKey(),accountId:account.id,amountSen:parsed},amountSen:parsed,accountId:account.id});}
 function confirmReverse(){if(!selected||!eligible||!ready||loading||busy)return;void submit({payload:{action:'reverse',requestKey:contributionKey(),eventId:selected.eventId},amountSen:selected.amountSen,accountId:selected.accountId});}
 const canWrite=ready&&!loading&&!busy&&!session.current.pending&&!session.current.inFlight;
 const pending=session.current.pending;
 const title=step==='history'?c.history:step==='reverse'?c.reverse:step==='receipt'?(receipt?.kind==='reversal'?c.reversedDone:c.done):step==='uncertain'?c.pending:step==='discard'?c.discard:step==='review'?c.review:c.title;
 return <SettingsSheet open={open} title={title} closeText={c.close} onClose={close} trigger={trigger} id="contribution-editor-title">
  <div className="contribution-editor">
   {busy?<p role="status">{c.saving} {c.savingNote}</p>:null}
   {!ready&&!busy&&<p role="status">{c.readOnly}</p>}
   {notice&&<p role="alert">{c.conflict}</p>}
   {step==='uncertain'?<><p role="alert">{c.uncertain}</p>{pending&&<MoneyAmount sen={pending.amountSen} locale={locale} large/>}<p>{c.reloadWarning}</p><button type="button" className="finance-primary" disabled={!ready||busy||!pending} onClick={()=>{if(pending)void submit(pending);}}>{c.retry}</button><button type="button" className="finance-secondary" disabled={busy} onClick={onClose}>{c.close}</button></>:
   step==='discard'?<><p>{c.discard}</p><button type="button" className="finance-primary" onClick={()=>{setAmount('');onClose();}}>{c.discardYes}</button><button type="button" className="finance-secondary" onClick={()=>setStep('edit')}>{c.stay}</button></>:
   step==='receipt'&&receipt?<><div className="contribution-receipt" role="status"><CheckCircle2 size={30} aria-hidden="true"/><MoneyAmount sen={receipt.amountSen} locale={locale} large/><p>{replay?c.replay:receipt.kind==='reversal'?c.reversedDone:c.done}</p><small>{c.date}: {activityDay(receipt.createdAt,locale)} · {activityTime(receipt.createdAt,locale)}</small><small>{c.receipt}: <code>{receipt.eventId.slice(0,12)}</code></small></div><button type="button" className="finance-primary" disabled={busy} onClick={onClose}>{c.doneClose}</button><button type="button" className="finance-secondary" disabled={busy} onClick={()=>setStep('history')}>{c.returnHistory}</button></>:
   step==='review'&&account&&parsed!==null?<><div className="contribution-review"><MoneyAmount sen={parsed} locale={locale} large/><strong>{account.label}</strong><p><ShieldCheck size={16} aria-hidden="true"/> {c.by}</p><p>{c.estimate}</p><MoneyAmount sen={account.balanceSen+parsed} locale={locale}/><p>{c.intro}</p></div><button type="button" className="finance-primary" disabled={!canWrite||!valid} onClick={confirmRecord}>{c.confirm}</button><button type="button" className="finance-secondary" disabled={busy} onClick={()=>setStep('edit')}>{c.back}</button></>:
   step==='reverse'&&selected?<><div className="contribution-review"><MoneyAmount sen={selected.amountSen} locale={locale} large/><strong>{selected.label}</strong><small>{activityDay(selected.createdAt,locale)} · {activityTime(selected.createdAt,locale)}</small><p>{c.reverseNote}</p>{!eligible&&<p role="status">{c.blocked}</p>}</div><button type="button" className="finance-primary" disabled={!canWrite||!eligible} onClick={confirmReverse}>{c.confirmReverse}</button><button type="button" className="finance-secondary" disabled={busy} onClick={()=>setStep('history')}>{c.back}</button></>:
   <>{loading?<ActivitySkeleton locale={locale} label={c.loading}/>:error?<><p role="alert">{c.failed}</p><button type="button" className="finance-secondary" onClick={()=>void load()}>{c.refresh}</button></>:data&&step==='history'?<><p>{c.latest}</p>{data.activity.length===0?<p>{c.none}</p>:<div className="contribution-history">{data.activity.map(x=><div className="contribution-history-row" key={x.eventId}><div className="contribution-history-top"><span><strong>{x.kind==='reversal'?c.undoEntry:c.entry}</strong><small>{x.label} · {c[x.actor]}</small><small>{activityDay(x.createdAt,locale)} · {activityTime(x.createdAt,locale)}{x.kind==='contribution'&&x.reversed?' · '+c.reversed:''}</small></span><span className="contribution-delta">{x.kind==='reversal'?'−':'+'}RM {formatSen(x.amountSen,locale)}</span></div>{x.kind==='contribution'&&x.actor==='you'&&!x.reversed&&<button type="button" className="contribution-reverse" disabled={!canWrite||!x.canReverse} onClick={()=>{setSelected(x);setStep('reverse');}}><RotateCcw size={15} aria-hidden="true"/>{c.reverse}</button>}{x.kind==='contribution'&&x.actor==='you'&&!x.reversed&&!x.canReverse&&<small>{c.blocked}</small>}</div>)}</div>}<button type="button" className="finance-secondary" disabled={!canWrite||!data.accounts.length} onClick={()=>{setAmount('');setStep('edit');}}><Plus size={17} aria-hidden="true"/> {c.record}</button></>:data&&data.accounts.length?<form className="contribution-form" onSubmit={review}><p>{c.intro}</p><label htmlFor="contribution-amount">{c.amount}</label><input id="contribution-amount" inputMode="decimal" autoComplete="off" maxLength={14} value={amount} onChange={e=>setAmount(e.target.value)} disabled={busy}/>{data.accounts.length>1&&<><label htmlFor="contribution-account">{c.account}</label><select id="contribution-account" value={accountId} onChange={e=>setAccountId(e.target.value)} disabled={busy}>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></>}<p><ShieldCheck size={16} aria-hidden="true"/> {c.by}</p>{amount!==''&&!valid&&<p role="status">{c.invalid}</p>}<button className="finance-primary" disabled={!canWrite||!valid}>{c.review}</button></form>:data?<><p>{c.noAccount}</p><a className="finance-secondary" href="#savings" onClick={onClose}>{locale==='ms'?'Ke Simpanan':'Go to Savings'}</a></>:null}
   <button type="button" className="finance-secondary" disabled={busy} onClick={close}>{c.cancel}</button></>}
  </div>
 </SettingsSheet>;
}
