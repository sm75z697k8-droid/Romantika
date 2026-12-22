import {GlassButton,GlassGroup} from '../../components/GlassButton';
import {useRef,useState,type Ref} from 'react';
import {Plus,ArrowUpRight,CheckCircle2,Eye,EyeOff,Info,LoaderCircle,RefreshCw,Wallet,WifiOff,LockKeyhole} from 'lucide-react';
import {formatSen,formatProgress,type FinanceSummary} from './finance-state.mjs';
import type {FinanceView} from './useFinance';
import './finance.css';
import {FundSkeleton} from './FinanceSkeletons';
export type FinanceLocale='en'|'ms';
export const copy={
 en:{fund:'Our wedding fund',available:'Available savings',progress:'Savings progress',above:'Above target',achieved:'A beautiful milestone, achieved together.',hide:'Hide financial information',show:'Show financial information',hidden:'Financial information hidden',info:'About available savings',explanation:'Recorded balances of shared wedding accounts, excluding money already spent. Not a live bank or ASB balance.',initialNote:'Choose a savings target and set up our wedding fund.',targetOnlyNote:'Set up our wedding fund to calculate progress.',noTarget:'No savings target set yet.',setup:'Begin our savings plan',explore:'Explore our savings',setTarget:'Set our target',loading:'Checking our savings…',disabled:'Our fund is taking shape.',disabledNote:'Financial setup is not enabled yet. We\'re preparing a secure space for our wedding savings.',expired:'Time to refresh.',expiredNote:'Refresh to verify the latest saved records.',unavailable:'Savings unavailable.',unavailableNote:'We could not retrieve your verified savings information.',denied:'Savings access unavailable.',deniedNote:'Your account is not currently authorized to view this fund.',offline:'You are offline.',offlineNote:'Reconnect to retrieve our savings.',updating:'Updating saved records…',updated:'Verified',retry:'Try again',details:'About our savings',refresh:'Refresh savings',stale:'Last verified records · not current',},
 ms:{fund:'Tabung perkahwinan kita',available:'Simpanan tersedia',progress:'Kemajuan simpanan',above:'Lebihan sasaran',achieved:'Satu detik indah, dicapai bersama.',hide:'Sembunyikan maklumat kewangan',show:'Papar maklumat kewangan',hidden:'Maklumat kewangan disembunyikan',info:'Tentang simpanan tersedia',explanation:'Baki rekod akaun perkahwinan bersama, tidak termasuk wang yang sudah dibelanjakan. Bukan baki bank atau ASB secara langsung.',initialNote:'Tetapkan sasaran dan sediakan tabung perkahwinan kita.',targetOnlyNote:'Sediakan tabung perkahwinan untuk mengira kemajuan.',noTarget:'Sasaran simpanan belum ditetapkan.',setup:'Mulakan pelan simpanan',explore:'Terokai simpanan kita',setTarget:'Tetapkan sasaran',loading:'Menyemak simpanan…',disabled:'Tabung kita sedang disediakan.',disabledNote:'Persediaan kewangan belum diaktifkan. Ruang simpanan perkahwinan sedang disediakan.',expired:'Masa untuk muat semula.',expiredNote:'Muat semula untuk mengesahkan rekod terkini.',unavailable:'Simpanan tidak tersedia.',unavailableNote:'Maklumat simpanan yang disahkan tidak dapat diperoleh.',denied:'Akses simpanan tidak tersedia.',deniedNote:'Akaun anda belum dibenarkan melihat tabung ini.',offline:'Anda di luar talian.',offlineNote:'Sambung semula untuk mendapatkan rekod simpanan.',updating:'Mengemas kini rekod…',updated:'Disahkan',retry:'Cuba lagi',details:'Tentang simpanan kita',refresh:'Muat semula simpanan',stale:'Rekod terakhir disahkan · bukan terkini',}
};
export function MoneyAmount({sen,locale,large=false}:{sen:number;locale:FinanceLocale;large?:boolean}){
 return <span className={'finance-money'+(large?' finance-money-large':'')}><span className="finance-currency">RM{' '}</span><span>{formatSen(sen,locale)}</span></span>;
}
export function Freshness({view,locale}:{view:FinanceView;locale:FinanceLocale}){
 const c=copy[locale];if(!view.summary)return null;
 const timestamp=new Date(view.summary.verifiedAt*1000);
 const when=new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-MY',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(timestamp);
 const stale=view.status!=='ready';
 const Icon=view.status==='updating'?LoaderCircle:view.status==='offline'?WifiOff:stale?Info:CheckCircle2;
 return <div className="finance-freshness" role="status"><Icon size={14} className={view.status==='updating'?'finance-spin':''} aria-hidden="true"/><span>{view.status==='updating'?c.updating:stale?c.stale:c.updated} · <time dateTime={timestamp.toISOString()}>{when}</time></span></div>;
}
// The same slots are rendered in both privacy states. Never retain the real
// numbers, percentage or achievement in invisible DOM to preserve dimensions.
export function StableFundAmount({summary,hidden,locale}:{summary:FinanceSummary;hidden:boolean;locale:FinanceLocale}){
 const display=hidden?'••••••':summary.balanceSen===null?'—':formatSen(summary.balanceSen,locale);
 return <div className="finance-stable-amount"><span className="finance-money finance-money-large"><span className="finance-currency">RM{' '}</span><span className="finance-stable-number" data-masked={hidden||undefined} style={{'--amount-chars':hidden?10:display.length+4} as import('react').CSSProperties} aria-hidden={hidden||undefined}>{display}</span></span></div>;
}
/** The graphic and its accessible text only exist while amounts are visible. */
function FundGoal({summary:s,hidden,locale}:{summary:FinanceSummary;hidden:boolean;locale:FinanceLocale}){
 const c=copy[locale],ms=locale==='ms';
 const progress=s.progressTenths;
 const {targetSen,fillTenths,surplusSen,remainingSen}=s;
 const note=hidden?c.hidden:s.balanceSen===null?(s.targetSen===null?c.initialNote:c.targetOnlyNote):c.noTarget;
 const above=!!surplusSen;
 return <div className="duet-goal">
  {hidden||targetSen===null||progress===null||fillTenths===null||remainingSen===null?<div className="duet-goal-note" role={hidden?'status':undefined}>{hidden&&<LockKeyhole size={16} aria-hidden="true"/>}{note}</div>:<>
   <div className="finance-track" role="progressbar" aria-label={c.progress} aria-valuemin={0} aria-valuemax={100} aria-valuenow={fillTenths/10} aria-valuetext={formatProgress(progress,locale)+(s.state==='achieved'?' · '+c.achieved:'')}><span style={{width:fillTenths/10+'%'}}/></div>
   <div className="duet-stats">
    <span>{formatProgress(progress,locale)} {ms?'daripada':'of'} RM {formatSen(targetSen,locale)}</span>
    <span>{s.state==='achieved'&&!above?(ms?'Sasaran dicapai':'Target reached'):<>{above?c.above+' ':ms?'Baki ':''}RM {formatSen(surplusSen||remainingSen,locale)}{!above&&!ms?' left':''}</>}</span>
   </div>
  </>}
 </div>;
}
export function SavingsBalanceCard({view,locale,hidden,onToggle,onRefresh,eyeRef}:{eyeRef?:Ref<HTMLButtonElement>;view:FinanceView;locale:FinanceLocale;hidden:boolean;onToggle:()=>void;onRefresh:()=>void}){
 const c=copy[locale],s=view.summary,[info,setInfo]=useState(false);
 if(!s&&view.status==='loading')return <FundSkeleton locale={locale} compact/>;
 if(!s)return <WeddingFundCard view={view} locale={locale} hidden={hidden} onToggle={onToggle} onRefresh={onRefresh} compact/>;
 return <section className="finance-fund savings-balance-card content-reveal" aria-labelledby="savings-balance-title"><div className="finance-fund-body">
  <div className="savings-balance-top"><h2 id="savings-balance-title">{locale==='ms'?'Simpanan perkahwinan tersedia':'Available wedding savings'}</h2><GlassButton tone="fund" type="button" ref={eyeRef} className="finance-icon" aria-label={hidden?c.show:c.hide} aria-pressed={hidden} onClick={onToggle}>{hidden?<EyeOff aria-hidden="true"/>:<Eye aria-hidden="true"/>}</GlassButton></div>
  <StableFundAmount summary={s} hidden={hidden} locale={locale}/>
  <FundGoal summary={s} hidden={hidden} locale={locale}/>
  <div className="savings-balance-bottom"><Freshness view={view} locale={locale}/><GlassGroup tone="fund" className="savings-balance-tools"><button type="button" className="finance-icon" aria-label={c.info} aria-expanded={info} aria-controls="savings-balance-explanation" onClick={()=>setInfo(v=>!v)}><Info size={18} aria-hidden="true"/></button><button type="button" className="finance-icon" aria-label={c.refresh} disabled={view.status==='updating'} onClick={onRefresh}><RefreshCw size={18} aria-hidden="true"/></button></GlassGroup></div>
  {info&&<p id="savings-balance-explanation" className="finance-explanation">{c.explanation}</p>}
 </div></section>;
}
export function recordLabel(locale:FinanceLocale,pending:boolean){
 if(pending)return locale==='ms'?'Semak permintaan':'Review request';
 return locale==='ms'?'Rekod sumbangan':'Record contribution';
}
type FundProps={view:FinanceView;locale:FinanceLocale;hidden:boolean;onToggle:()=>void;onRefresh:()=>void;home?:boolean;compact?:boolean;onRecord?:(button:HTMLButtonElement)=>void;pending?:boolean};
export function WeddingFundCard({view,locale,hidden,onToggle,onRefresh,home=false,compact=false,onRecord,pending}:FundProps){
 const c=copy[locale],ms=locale==='ms',s=view.summary,[info,setInfo]=useState(false);
 const eye=useRef<HTMLButtonElement>(null);
 const retry=['offline','unavailable','expired'].includes(view.status),loading=view.status==='loading'||view.status==='updating';
 if(!s&&view.status==='loading')return <FundSkeleton locale={locale} compact={compact} home={home}/>;
 if(!s){
  const key=view.status==='disabled'?'disabled':view.status==='denied'?'denied':view.status==='offline'?'offline':view.status==='expired'?'expired':'unavailable';
  return <section className="finance-fund" aria-labelledby="finance-fund-title">
   <div className="finance-fund-body">
    <div className="finance-fund-header"><h2 id="finance-fund-title">{c.fund}</h2><span className="finance-icon finance-static">{view.status==='denied'||view.status==='disabled'?<LockKeyhole aria-hidden="true"/>:view.status==='offline'?<WifiOff aria-hidden="true"/>:loading?<LoaderCircle aria-hidden="true"/>:<Wallet aria-hidden="true"/>}</span></div>
    <div className="finance-empty" role="status"><h3>{loading?c.loading:c[key]}</h3>{!loading&&<p>{c[`${key}Note` as const]}</p>}</div>
   </div>
   {retry?<button className="finance-footer" type="button" onClick={onRefresh}>{view.status==='expired'?c.refresh:c.retry}<RefreshCw size={19} aria-hidden="true"/></button>:home&&view.status==='disabled'?<a className="finance-footer" href="#savings">{c.details}<ArrowUpRight size={20} aria-hidden="true"/></a>:null}
  </section>;
 }
 const destination=s.balanceSen===null?c.setup:s.targetSen===null?c.setTarget:c.explore;
 const record=recordLabel(locale,!!pending);
 const hasRecord=onRecord&&s.contributions&&(s.balanceSen!==null||pending);
 return <section className="finance-fund duet-fund content-reveal" aria-labelledby="finance-fund-title">
  <div className="duet-fund-inner">
   <div className="duet-fund-heading">
    <h2 id="finance-fund-title">{ms?c.available:'Available wedding savings'}</h2>
    <button type="button" className="finance-info" aria-label={c.info} aria-expanded={info} aria-controls="finance-balance-explanation" onClick={()=>setInfo(v=>!v)}><Info size={16} aria-hidden="true"/></button>
    <GlassButton tone="fund" ref={eye} type="button" className="finance-icon" aria-label={hidden?c.show:c.hide} aria-pressed={hidden} onClick={onToggle}>{hidden?<EyeOff aria-hidden="true"/>:<Eye aria-hidden="true"/>}</GlassButton>
   </div>
   {info&&<p id="finance-balance-explanation" className="finance-explanation">{c.explanation}</p>}
   <StableFundAmount summary={s} hidden={hidden} locale={locale}/>
   <FundGoal summary={s} hidden={hidden} locale={locale}/>
   <Freshness view={view} locale={locale}/>
   <div className="duet-fund-actions">
    {retry?<button type="button" className="duet-cta" onClick={onRefresh}><RefreshCw size={18} aria-hidden="true"/>{c.retry}</button>:
     hidden?<button type="button" className="duet-cta" onClick={()=>{eye.current?.focus({preventScroll:true});onToggle();}}><Eye size={18} aria-hidden="true"/>{ms?'Tunjukkan simpanan':'Show savings'}</button>:<>
      {hasRecord&&<button type="button" className="duet-cta duet-record" disabled={view.status!=='ready'} onClick={e=>onRecord(e.currentTarget)}><Plus size={18} aria-hidden="true"/>{record}</button>}
      <a href="#savings" className={hasRecord?'duet-open':'duet-cta'} aria-label={destination}>{!hasRecord&&destination}<ArrowUpRight size={20} aria-hidden="true"/></a>
     </>}
   </div>
  </div>
 </section>;
}
