import {slideBack} from '../../app/slide-back';
import {GlassButton} from '../../components/GlassButton';
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode,type Ref,type MouseEvent} from 'react';
import {ArrowLeft,Archive,ArrowDownLeft,ChevronRight,CheckCircle2,History,Pencil,RotateCcw,Wallet,Landmark,LockKeyhole,Eye,ChevronDown,FileClock,Banknote,ChartNoAxesCombined,SlidersHorizontal,ArchiveRestore} from 'lucide-react';
import {ActivitySkeleton,AccountsSkeleton} from './FinanceSkeletons';
import {SavingsDisclosure} from './SavingsDisclosure';
import {accountActivity,actionEligibility,activityDay,activityTime,accountIconKind,archivedAt,type ActivityRow} from './account-presentation.mjs';
import {SettingsSheet} from '../../components/SettingsEditor/SettingsEditor';
import {MoneyAmount,type FinanceLocale} from './WeddingFundCard';
import {parseAmount,formatSen,type FinanceSummary} from './finance-state.mjs';
import {isContributionActivity,type ContributionActivity} from './contribution-client.mjs';
import {recoveryUrl} from '../auth/session-navigation';
type Action='rename'|'correct'|'reset'|'archive'|'restore';
type Account={id:string;label:string;archived:number;revision:number;balanceSen:number;openingOnly:number;createdAt:number};
type Receipt={requestKey:string;accountId:string;action:Action;revision:number;label:string;beforeSen:number;afterSen:number;createdAt:number;actor?:string};
type Data={accounts:Account[];changes:Receipt[];openings:{id:string;accountId:string;amountSen:number;createdAt:number;actor:string}[];contributions?:ContributionActivity[]};
const words={
 en:{accounts:'Our accounts',shared:'Shared wedding account',manage:'Manage account',balance:'Recorded balance',rename:'Rename account',correct:'Correct opening balance',reset:'Undo initial setup',archive:'Archive account',restore:'Restore account',history:'Recent activity',settings:'Fund settings',archived:'Archived accounts',back:'Back to accounts',cancel:'Cancel',close:'Close',review:'Review change',confirm:'Confirm change',saving:'Saving…',name:'Account name',opening:'Correct opening balance (RM)',adjust:'Adjustment',before:'Previous balance',after:'New balance',keep:'Keep our existing savings target',resetNote:'Reverse the opening balance and archive this account. Original records and other profile information are preserved.',archiveNote:'Only a reconciled zero-balance account can be archived.',restoreNote:'Restore this account with its current zero balance. Previous money is not recreated.',blocked:'Unavailable for this account’s financial history.',failed:'Change not confirmed. Refresh and review the latest records before trying again.',done:'Change confirmed',refresh:'Refresh records',empty:'No active account',none:'No recorded activity',you:'You',partner:'Partner',discard:'Discard unsaved changes?',stay:'Continue editing',notConfigured:'Not configured',noTarget:'No target set',readOnly:'Refresh verified records to manage accounts.',openingEvent:'Opening balance',loading:'Checking accounts…',more:'Latest 100 records per activity type',goal:'Our goal',resetWarning:'This is a correction of recorded savings, not a withdrawal or contribution.'},
 ms:{accounts:'Akaun kita',shared:'Akaun perkahwinan bersama',manage:'Urus akaun',balance:'Baki direkodkan',rename:'Namakan semula akaun',correct:'Betulkan baki permulaan',reset:'Buat asal persediaan',archive:'Arkibkan akaun',restore:'Pulihkan akaun',history:'Aktiviti terkini',settings:'Tetapan tabung',archived:'Akaun diarkibkan',back:'Kembali ke akaun',cancel:'Batal',close:'Tutup',review:'Semak perubahan',confirm:'Sahkan perubahan',saving:'Menyimpan…',name:'Nama akaun',opening:'Baki permulaan betul (RM)',adjust:'Pelarasan',before:'Baki sebelum',after:'Baki baharu',keep:'Kekalkan sasaran simpanan',resetNote:'Songsangkan baki permulaan dan arkibkan akaun. Rekod asal dan profil dikekalkan.',archiveNote:'Hanya akaun baki sifar yang boleh diarkibkan.',restoreNote:'Pulihkan akaun dengan baki sifar. Wang terdahulu tidak dicipta semula.',blocked:'Tidak tersedia untuk sejarah kewangan akaun ini.',failed:'Perubahan belum disahkan. Muat semula dan semak rekod terkini.',done:'Perubahan disahkan',refresh:'Muat semula rekod',empty:'Tiada akaun aktif',none:'Tiada aktiviti direkodkan',you:'Anda',partner:'Pasangan',discard:'Buang perubahan belum disimpan?',stay:'Teruskan mengedit',notConfigured:'Belum disediakan',noTarget:'Tiada sasaran',readOnly:'Muat semula rekod disahkan untuk mengurus akaun.',openingEvent:'Baki permulaan',loading:'Menyemak akaun…',more:'100 rekod terkini setiap jenis aktiviti',goal:'Sasaran kita',resetWarning:'Ini pembetulan rekod simpanan, bukan pengeluaran atau sumbangan.'}
};
const key=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const date=(n:number,l:FinanceLocale)=>new Intl.DateTimeFormat(l==='ms'?'ms-MY':'en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'}).format(n*1000);
const input=(n:number)=>String(BigInt(n)/100n)+'.'+String(BigInt(n)%100n).padStart(2,'0');
const AccountIcon=({label,size=22}:{label:string;size?:number})=>{const Icon={investment:ChartNoAxesCombined,bank:Landmark,cash:Banknote,wallet:Wallet}[accountIconKind(label)];return <Icon size={size} aria-hidden="true"/>;};
export function AccountManager({locale,summary,ready,refresh,onDetailChange,onHide,goal}:{locale:FinanceLocale;summary:FinanceSummary;ready:boolean;refresh:()=>Promise<void>;onDetailChange:(open:boolean)=>void;onHide:()=>void;goal?:ReactNode}){
 const c=words[locale],[data,setData]=useState<Data|null>(null),[error,setError]=useState(false),[selected,setSelected]=useState<string|null>(null),[action,setAction]=useState<Action|null>(null),[draft,setDraft]=useState(''),[keep,setKeep]=useState(true),[confirm,setConfirm]=useState(false),[discard,setDiscard]=useState(false),[busy,setBusy]=useState(false),[receipt,setReceipt]=useState<Receipt|null>(null),[notice,setNotice]=useState(false),[revision,setRevision]=useState(0),[goalRevision,setGoalRevision]=useState(0);
 const [historyOpen,setHistoryOpen]=useState(false),[archiveOpen,setArchiveOpen]=useState(false),[manageOpen,setManageOpen]=useState(false),[loading,setLoading]=useState(true),[activityExpanded,setActivityExpanded]=useState(false);
 const restoreAccountFocus=useRef(false),accountsRoot=useRef<HTMLElement>(null),heading=useRef<HTMLHeadingElement>(null),returnButton=useRef<string|null>(null),returnY=useRef(0);
 const alive=useRef(true),pending=useRef<AbortController|null>(null),loadRef=useRef<AbortController|null>(null),trigger=useRef<HTMLElement|null>(null);
 async function load(){
  loadRef.current?.abort();const ac=new AbortController();loadRef.current=ac;setError(false);setLoading(true);const timer=window.setTimeout(()=>ac.abort(),15000);
  try{const r=await fetch('/api/finance/manage',{credentials:'same-origin',cache:'no-store',signal:ac.signal});if(r.status===401){window.location.replace(recoveryUrl('#savings'));return;}if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d.accounts)||!Array.isArray(d.changes)||!Array.isArray(d.openings)||(d.contributions!==undefined&&(!Array.isArray(d.contributions)||!d.contributions.every(isContributionActivity))))throw Error();if(alive.current&&loadRef.current===ac)setData(d);}
  catch{if(alive.current&&loadRef.current===ac){setData(null);setError(true);}}finally{window.clearTimeout(timer);if(alive.current&&loadRef.current===ac)setLoading(false);}
 }
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;pending.current?.abort();loadRef.current?.abort();};},[]);
 useEffect(()=>{if(ready)void load();},[ready,summary.verifiedAt]);
 const a=data?.accounts.find(x=>x.id===selected),active=data?.accounts.filter(x=>!x.archived)??[],archived=data?.accounts.filter(x=>x.archived)??[];
 const eligibility=a?actionEligibility(a,active.length):null;
 const value=action==='correct'?parseAmount(draft):action==='reset'?0:a?.balanceSen??0;
 const label=action==='rename'?draft.trim():a?.label??'';
 const dirty=!!a&&(action==='rename'?draft!==a.label:action==='correct'?draft!==input(a.balanceSen):action==='reset'&&!keep);
 const valid=!!a&&!!action&&value!==null&&!!label&&label.length<=80&&(action==='rename'?label!==a.label:action==='correct'?value!==a.balanceSen:true);
 const allowed=ready&&!loading&&!!a&&a.revision===revision&&(!(!keep&&goalRevision!==summary.revision))&&!busy&&!notice&&valid&&!!action&&!!eligibility?.[action];
 function begin(x:Action){if(!a||!ready||loading||!eligibility?.[x])return;setAction(x);setDraft(x==='rename'?a.label:input(a.balanceSen));setKeep(true);setRevision(a.revision);setGoalRevision(summary.revision);setNotice(false);setReceipt(null);}
 function close(){if(busy)return;if(dirty){trigger.current=document.activeElement as HTMLElement;setDiscard(true);}else setAction(null);}
 function back(){
  slideBack(()=>{
   restoreAccountFocus.current=true;
   setSelected(null);
   setHistoryOpen(false);
   onDetailChange(false);
  });
 }
 // Restore after React commits the newly mounted overview and nested panels,
 // rather than racing concurrent rendering in a single animation frame.
 useLayoutEffect(()=>{if(selected||!restoreAccountFocus.current||!accountsRoot.current)return;restoreAccountFocus.current=false;const root=accountsRoot.current;const row=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-account-focus]')).find(el=>el.dataset.accountFocus===returnButton.current&&!el.closest('[inert]'));window.scrollTo(0,returnY.current);(row??root.querySelector<HTMLButtonElement>('[aria-controls="finance-manage-panel"]'))?.focus({preventScroll:true});},[selected,data]);
 useEffect(()=>{if(selected){window.scrollTo(0,0);heading.current?.focus({preventScroll:true});}},[selected]);
 async function save(){
  if(!allowed||!a||!action||value===null||pending.current)return;
  const ac=new AbortController();pending.current=ac;setBusy(true);setConfirm(false);
  const timer=window.setTimeout(()=>ac.abort(),15000);
  try{const r=await fetch('/api/finance/manage',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},signal:ac.signal,body:JSON.stringify({accountId:a.id,requestKey:key(),action,revision,beforeSen:a.balanceSen,label,afterSen:value,keepTarget:keep,goalRevision})});
   if(!alive.current)return;if(r.status===401){window.location.replace(recoveryUrl('#savings'));return;}if(!r.ok)throw Error();const d=await r.json();if(!d.receipt||d.receipt.accountId!==a.id||d.receipt.revision!==revision+1)throw Error();
   if(alive.current){setReceipt(d.receipt);setAction(null);setSelected(null);setHistoryOpen(false);onDetailChange(false);window.scrollTo(0,0);await Promise.all([refresh(),load()]);}
  }catch{if(alive.current){setNotice(true);await Promise.all([refresh(),load()]);}}
  finally{clearTimeout(timer);pending.current=null;if(alive.current)setBusy(false);}
 }
 const detail=(x:Account)=>{returnY.current=window.scrollY;returnButton.current=x.id;setSelected(x.id);setReceipt(null);setNotice(false);setHistoryOpen(false);onDetailChange(true);};
 const reason=(x:Action)=>x==='archive'?(locale==='ms'?'Memerlukan baki sifar.':'Requires a zero balance.'):x==='restore'?(locale==='ms'?'Tutup akaun aktif sebelum memulihkan.':'Requires no active wedding account.'):x==='reset'?(locale==='ms'?'Hanya satu akaun aktif dengan sejarah baki permulaan.':'Requires one active account with opening-only history.'):(locale==='ms'?'Sejarah transaksi menghalang pembetulan ini.':'Later financial activity prevents this correction.');
 const rows=a?accountActivity(data??{changes:[],openings:[]},a.id):accountActivity(data??{changes:[],openings:[]});
 const visibleRows=a||activityExpanded?rows:rows.slice(0,3);

 const activity=<ActivityHistory rows={visibleRows} total={rows.length} accounts={data?.accounts??[]} detail={!!a} expanded={activityExpanded} onToggle={()=>setActivityExpanded(v=>!v)} locale={locale}/>;
 const actionRow=(x:Action,Icon:typeof Pencil)=> <button key={x} className={'finance-action-row'+(x==='reset'?' finance-danger-row':'')} disabled={!ready||loading||!eligibility?.[x]} onClick={()=>begin(x)}><Icon size={19} aria-hidden="true"/><span>{c[x]}{!eligibility?.[x]&&<small>{reason(x)}</small>}</span>{eligibility?.[x]?<ChevronRight size={17} aria-hidden="true"/>:<LockKeyhole size={15} aria-hidden="true"/>}</button>;
 if(!data&&!selected&&loading&&!error)return <section className="finance-management-loading">{goal}<ActivitySkeleton locale={locale} savings rows={2}/><AccountsSkeleton locale={locale}/></section>;
 if(!data||selected&&!a)return <section className="finance-form">{selected&&<><h1 id="section-title" tabIndex={-1} className="finance-section-title">{c.manage}</h1><GlassButton className="finance-back" onClick={back}><ArrowLeft size={17} aria-hidden="true"/>{c.back}</GlassButton><button className="finance-secondary" onClick={onHide}>{locale==='ms'?'Sembunyikan maklumat kewangan':'Hide financial information'}</button></>}<p role="status">{error||selected&&!a&&data?c.failed:c.loading}</p>{(error||selected&&!a&&data)&&<button className="finance-secondary" onClick={()=>{void load();void refresh();}}>{c.refresh}</button>}{!selected&&goal}</section>;
 return <section className="finance-management content-reveal content-reveal-secondary">
 {receipt&&<div className="finance-form finance-complete" role="status"><CheckCircle2 size={32}/><h2>{c.done}</h2><p>{c[receipt.action]} · {date(receipt.createdAt,locale)}</p><span>{c.before}</span><MoneyAmount sen={receipt.beforeSen} locale={locale}/><span>{c.after}</span><MoneyAmount sen={receipt.afterSen} locale={locale} large/><button className="finance-secondary" onClick={()=>setReceipt(null)}>{c.close}</button></div>}
 {a?<><div className="finance-detail-toolbar"><GlassButton className="finance-back" disabled={busy} onClick={()=>action?close():back()}><ArrowLeft size={17} aria-hidden="true"/>{action?c.cancel:c.back}</GlassButton><GlassButton className="finance-detail-hide" type="button" aria-label={locale==='ms'?'Sembunyikan maklumat kewangan':'Hide financial information'} onClick={onHide}><Eye size={20} aria-hidden="true"/></GlassButton></div><header className="finance-detail-heading"><span className="finance-account-emblem"><AccountIcon label={a.label} size={25}/></span><div><h1 id="section-title" ref={heading} tabIndex={-1}>{a.label}</h1><p>{a.archived?c.archived:c.shared}</p></div></header><div className="finance-fund finance-detail-balance"><div className="finance-fund-body"><span className="finance-balance-label">{c.balance}</span><MoneyAmount sen={a.balanceSen} locale={locale} large/>{a.openingOnly&&!a.archived&&<div className="finance-opening-line"><span>{c.openingEvent}</span><MoneyAmount sen={a.balanceSen} locale={locale}/></div>}</div></div>
 {action?<div className="finance-form"><h2>{c[action]}</h2>{action==='rename'?<><label htmlFor="account-rename">{c.name}</label><input id="account-rename" value={draft} maxLength={80} disabled={busy||notice} onChange={e=>setDraft(e.target.value)}/></>:action==='correct'?<><label htmlFor="account-correct">{c.opening}</label><input id="account-correct" inputMode="decimal" maxLength={14} value={draft} disabled={busy||notice} onChange={e=>setDraft(e.target.value)}/><p>{c.resetWarning}</p>{value!==null&&<p>{c.adjust}: {value-a.balanceSen<0?'−':'+'}RM {formatSen(Math.abs(value-a.balanceSen),locale)}</p>}</>:<p>{action==='reset'?c.resetNote:action==='archive'?c.archiveNote:c.restoreNote}</p>}
 {action==='reset'&&<label className="finance-check"><input type="checkbox" checked={keep} disabled={busy} onChange={e=>setKeep(e.target.checked)}/>{c.keep}</label>}
 {notice||a.revision!==revision?<><p role="status">{c.failed}</p><button className="finance-secondary" disabled={busy||!ready} onClick={()=>{setAction(null);setNotice(false);void load();void refresh();}}>{c.refresh}</button></>:null}
 <button className="finance-primary" disabled={!allowed} onClick={e=>{trigger.current=e.currentTarget;setConfirm(true);}}>{c.review}</button><button className="finance-secondary" disabled={busy} onClick={close}>{c.cancel}</button>
 </div>:<><h2 className="finance-section-title">{c.manage}</h2><div className="finance-settings-list">{!a.archived&&<>{actionRow('rename',Pencil)}{actionRow('correct',History)}</>}<button className="finance-action-row" aria-expanded={historyOpen} onClick={()=>setHistoryOpen(v=>!v)}><FileClock size={19} aria-hidden="true"/><span>{locale==='ms'?'Sejarah akaun':'Account history'}</span><ChevronDown className={historyOpen?'finance-chevron-open':''} size={17} aria-hidden="true"/></button></div>{historyOpen&&activity}<h2 className="finance-section-title">{locale==='ms'?'Tetapan akaun':'Account settings'}</h2><div className="finance-settings-list">{a.archived?actionRow('restore',RotateCcw):<>{actionRow('archive',Archive)}{actionRow('reset',RotateCcw)}</>}</div></>}</>:<>{goal}{activity}<AccountsPanel rootRef={accountsRoot} active={active} archived={archived} changes={data.changes} locale={locale} open={manageOpen} archiveOpen={archiveOpen} onToggle={()=>setManageOpen(v=>!v)} onArchiveToggle={()=>setArchiveOpen(v=>!v)} onSelect={detail}/></>}

 <SettingsSheet open={confirm&&allowed} title={action?c[action]:c.review} closeText={c.close} trigger={trigger} id="finance-account-confirm" onClose={()=>setConfirm(false)}>{a&&action&&<div className="finance-review"><strong>{label}</strong><span>{c.before}</span><MoneyAmount sen={a.balanceSen} locale={locale}/><span>{action==='reset'?c.notConfigured:c.after}</span>{action!=='reset'&&value!==null&&<MoneyAmount sen={value} locale={locale}/>}<p>{action==='reset'?c.resetNote:action==='correct'?c.resetWarning:action==='archive'?c.archiveNote:action==='restore'?c.restoreNote:''}</p></div>}<button className="finance-primary" disabled={!allowed} onClick={()=>void save()}>{busy?c.saving:c.confirm}</button><button className="finance-secondary" onClick={()=>setConfirm(false)}>{c.stay}</button></SettingsSheet>
 <SettingsSheet open={discard} title={c.discard} closeText={c.close} trigger={trigger} id="finance-account-discard" onClose={()=>setDiscard(false)}><button className="finance-primary" onClick={()=>{setDiscard(false);setAction(null);}}>{c.cancel}</button><button className="finance-secondary" onClick={()=>setDiscard(false)}>{c.stay}</button></SettingsSheet>
 </section>;
}

/** Display-only activity presentation. The ledger projection, order, limits,
 * and eligibility stay in accountActivity / existing server handlers. */
export function ActivityHistory({rows,total,accounts,detail=false,expanded=false,onToggle,locale}:{rows:ActivityRow[];total:number;accounts:Pick<Account,'id'|'label'|'archived'>[];detail?:boolean;expanded?:boolean;onToggle:()=>void;locale:FinanceLocale}){
 const c=words[locale],ms=locale==='ms';
 const activeCount=accounts.filter(x=>!x.archived).length;
 const icons={contribution:ArrowDownLeft,contribution_reversal:RotateCcw,opening:Wallet,correct:SlidersHorizontal,reset:RotateCcw,rename:Pencil,archive:Archive,restore:ArchiveRestore};
 const names:Record<string,string>={contribution:ms?'Sumbangan':'Contribution',contribution_reversal:ms?'Sumbangan disongsangkan':'Contribution reversed',opening:c.openingEvent,reset:ms?'Persediaan disongsangkan':'Setup reversed',correct:c.correct,rename:c.rename,archive:c.archive,restore:c.restore};
 const groups:{day:string;rows:ActivityRow[]}[]=[];
 for(const x of rows){const day=activityDay(x.when,locale),last=groups[groups.length-1];if(last?.day===day)last.rows.push(x);else groups.push({day,rows:[x]});}
 return <div className={"finance-form finance-history savings-activity"+(!detail?" finance-history-flat":"")}>
  <h2><History size={18} aria-hidden="true"/>{detail?(ms?'Sejarah akaun':'Account history'):c.history}</h2>
  <div className="savings-activity-groups">
   {groups.map(group=><section key={group.day} className="finance-activity-group" aria-label={group.day}>
    <h3 className="finance-activity-day">{group.day}</h3>
    <ul className="savings-activity-list">{group.rows.map(x=>{
     const Icon=icons[x.kind as keyof typeof icons]??History;
     const account=accounts.find(v=>v.id===x.accountId);
     const showAccount=!detail&&account&&(account.label!=='Wedding Savings'||account.archived||activeCount>1);
     const actor=x.actor==='you'?c.you:x.actor==='partner'?c.partner:x.actor==='unallocated'?(ms?'Belum diperuntukkan':'Unallocated'):(ms?'Tidak diketahui':'Unknown actor');
     return <li key={x.key} className="finance-activity" data-activity-kind={x.kind}>
      <span className="finance-activity-icon" aria-hidden="true"><Icon size={18}/></span>
      <div className="finance-activity-identity"><strong>{names[x.kind]??(ms?'Aktiviti rekod':'Recorded activity')}</strong>
       {showAccount&&<small className="savings-activity-account">{account.archived?(ms?'Arkib: ':'Archived: '):''}{account.label}</small>}
       <small><time dateTime={new Date(x.when*1000).toISOString()}>{activityTime(x.when,locale)}</time> · {actor}</small>
      </div>
      {x.delta!==null?<span className="finance-delta"><span className="savings-activity-currency">{x.delta<0?'−':x.delta>0?'+':''}RM{' '}</span><span>{formatSen(Math.abs(x.delta),locale)}</span></span>:<small className="savings-activity-no-delta">{ms?'Tiada perubahan baki':'No balance change'}</small>}
     </li>;
    })}</ul>
   </section>)}
  </div>
  {!total&&<p>{c.none}</p>}
  {!detail&&total>3&&<button type="button" className="finance-history-toggle" aria-expanded={expanded} onClick={onToggle}>{expanded?(ms?'Tunjuk ringkas':'Show less'):(ms?'Lihat aktiviti':'View activity')}<ChevronDown size={16} aria-hidden="true" className={expanded?'finance-chevron-open':''}/></button>}
  {(detail||expanded)&&total===20&&<p>{ms?'20 rekod terkini':'Latest 20 records'}</p>}
 </div>;
}

/** Account overview only. All account eligibility and mutations remain owned
 * by AccountManager and the existing authorized server endpoints. */
export function AccountsPanel({rootRef,active,archived,changes,locale,open,archiveOpen,onToggle,onArchiveToggle,onSelect}:{rootRef?:Ref<HTMLElement>;active:Account[];archived:Account[];changes:Receipt[];locale:FinanceLocale;open:boolean;archiveOpen:boolean;onToggle:()=>void;onArchiveToggle:()=>void;onSelect:(x:Account)=>void}){
 const c=words[locale],ms=locale==='ms';
 const count=ms?active.length+' akaun aktif':active.length+(active.length===1?' active account':' active accounts');
 const row=(x:Account)=>{
  const archivedDate=x.archived?archivedAt({changes,openings:[]},x.id):null;
  return <button key={x.id} type="button" className="finance-account-row treasury-account-row" data-account-focus={x.id} data-archived={!!x.archived} onClick={()=>onSelect(x)}>
   <span className="finance-row-emblem"><AccountIcon label={x.label} size={20}/></span>
   <span className="finance-account-name"><strong>{x.label}</strong><small>{x.archived?(ms?'Diarkibkan':'Archived')+(archivedDate!==null?' · '+activityDay(archivedDate,locale):''):c.shared}</small></span>
   <MoneyAmount sen={x.balanceSen} locale={locale}/><ChevronRight size={16} aria-hidden="true"/>
  </button>;
 };
 // Safari can activate a button without focusing it. Do not leave focus in an
 // about-to-be inert panel; ordinary pointer interactions remain unchanged.
 const toggle=(id:string,callback:()=>void,e:MouseEvent<HTMLButtonElement>)=>{if(document.getElementById(id)?.contains(document.activeElement))e.currentTarget.focus({preventScroll:true});callback();};
 return <section ref={rootRef} className="treasury-panel">
  <h2 className="treasury-heading"><button type="button" className="finance-archive-toggle treasury-toggle" aria-expanded={open} aria-controls="finance-manage-panel" onClick={e=>toggle('finance-manage-panel',onToggle,e)}>
   <Wallet size={20} aria-hidden="true"/><span className="treasury-identity"><strong>{c.accounts}</strong><small>{count}</small></span><ChevronDown className={open?'finance-chevron-open':''} size={18} aria-hidden="true"/>
  </button></h2>
  <SavingsDisclosure open={open} id="finance-manage-panel"><div className="finance-archive-items treasury-items">
   {active.length?active.map(row):<p className="finance-page-note">{c.empty}</p>}
   {archived.length>0&&<div className="finance-archive treasury-archive"><button type="button" className="finance-archive-toggle treasury-archive-toggle" aria-expanded={archiveOpen} aria-controls="finance-archive-panel" onClick={e=>toggle('finance-archive-panel',onArchiveToggle,e)}><Archive size={18} aria-hidden="true"/><span>{c.archived}</span><small>{archived.length}</small><ChevronDown className={archiveOpen?'finance-chevron-open':''} size={16} aria-hidden="true"/></button>
   <SavingsDisclosure open={archiveOpen} id="finance-archive-panel"><div className="finance-archive-items treasury-archived-items">{archived.map(row)}</div></SavingsDisclosure></div>}
  </div></SavingsDisclosure>
 </section>;
}
