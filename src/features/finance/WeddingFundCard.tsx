import {useState} from 'react';
import {ArrowUpRight,CheckCircle2,Eye,EyeOff,Info,LoaderCircle,RefreshCw,Wallet,WifiOff,LockKeyhole} from 'lucide-react';
import {formatSen,formatProgress,type FinanceSummary} from './finance-state.mjs';
import type {FinanceView} from './useFinance';
import './finance.css';
import {FundSkeleton} from './FinanceSkeletons';
export type FinanceLocale='en'|'ms';
export const copy={
 en:{fund:'Our wedding fund',forever:'For our forever.',available:'Available savings',progress:'Savings progress',target:'Our target',remaining:'Remaining',above:'Above target',achieved:'A beautiful milestone, achieved together.',hide:'Hide financial information',show:'Show financial information',hidden:'Financial information hidden',hiddenNote:'Reveal when you are ready.',info:'About available savings',explanation:'Recorded balances of shared wedding accounts, excluding money already spent. Not a live bank or ASB balance.',initial:'It begins with a little plan.',initialNote:'Choose a savings target and set up our wedding fund.',targetOnly:'Your target is set.',targetOnlyNote:'Set up our wedding fund to calculate progress.',noTarget:'No savings target set yet.',noTargetTitle:'Let’s set our first goal.',noTargetNote:'Set a savings target to track our progress.',setup:'Begin our savings plan',explore:'Explore our savings',setTarget:'Set our target',loading:'Checking our savings…',disabled:'Our fund is taking shape.',disabledNote:'Financial setup is not enabled yet. We\'re preparing a secure space for our wedding savings.',expired:'Time to refresh.',expiredNote:'Refresh to verify the latest saved records.',unavailable:'Savings unavailable.',unavailableNote:'We could not retrieve your verified savings information.',denied:'Savings access unavailable.',deniedNote:'Your account is not currently authorized to view this fund.',offline:'You are offline.',offlineNote:'Reconnect to retrieve our savings.',updating:'Updating saved records…',last:'Last verified',updated:'Verified',retry:'Try again',details:'About our savings',refresh:'Refresh savings',stale:'Last verified records · not current',back:'Back to Home'},
 ms:{fund:'Tabung perkahwinan kita',forever:'Untuk selamanya.',available:'Simpanan tersedia',progress:'Kemajuan simpanan',target:'Sasaran kita',remaining:'Baki diperlukan',above:'Lebihan sasaran',achieved:'Satu detik indah, dicapai bersama.',hide:'Sembunyikan maklumat kewangan',show:'Papar maklumat kewangan',hidden:'Maklumat kewangan disembunyikan',hiddenNote:'Papar apabila anda bersedia.',info:'Tentang simpanan tersedia',explanation:'Baki rekod akaun perkahwinan bersama, tidak termasuk wang yang sudah dibelanjakan. Bukan baki bank atau ASB secara langsung.',initial:'Bermula dengan sebuah rancangan.',initialNote:'Tetapkan sasaran dan sediakan tabung perkahwinan kita.',targetOnly:'Sasaran anda telah ditetapkan.',targetOnlyNote:'Sediakan tabung perkahwinan untuk mengira kemajuan.',noTarget:'Sasaran simpanan belum ditetapkan.',noTargetTitle:'Mari tetapkan sasaran pertama.',noTargetNote:'Tetapkan sasaran simpanan untuk menjejak kemajuan kita.',setup:'Mulakan pelan simpanan',explore:'Terokai simpanan kita',setTarget:'Tetapkan sasaran',loading:'Menyemak simpanan…',disabled:'Tabung kita sedang disediakan.',disabledNote:'Persediaan kewangan belum diaktifkan. Ruang simpanan perkahwinan sedang disediakan.',expired:'Masa untuk muat semula.',expiredNote:'Muat semula untuk mengesahkan rekod terkini.',unavailable:'Simpanan tidak tersedia.',unavailableNote:'Maklumat simpanan yang disahkan tidak dapat diperoleh.',denied:'Akses simpanan tidak tersedia.',deniedNote:'Akaun anda belum dibenarkan melihat tabung ini.',offline:'Anda di luar talian.',offlineNote:'Sambung semula untuk mendapatkan rekod simpanan.',updating:'Mengemas kini rekod…',last:'Disahkan terakhir',updated:'Disahkan',retry:'Cuba lagi',details:'Tentang simpanan kita',refresh:'Muat semula simpanan',stale:'Rekod terakhir disahkan · bukan terkini',back:'Kembali ke Utama'}
};
export function MoneyAmount({sen,locale,large=false}:{sen:number;locale:FinanceLocale;large?:boolean}){
 return <span className={'finance-money'+(large?' finance-money-large':'')}><span className="finance-currency">RM{' '}</span><span>{formatSen(sen,locale)}</span></span>;
}
export function GoalProgress({summary,locale}:{summary:FinanceSummary;locale:FinanceLocale}){
 const c=copy[locale];if(summary.progressTenths===null||summary.fillTenths===null)return null;
 const p=formatProgress(summary.progressTenths,locale);
 return <div className="finance-progress"><div className="finance-progress-label"><span>{c.progress}</span><strong>{p}</strong></div><div className="finance-track" role="progressbar" aria-label={c.progress} aria-valuemin={0} aria-valuemax={100} aria-valuenow={summary.fillTenths/10} aria-valuetext={p}><span style={{width:summary.fillTenths/10+'%'}}/></div></div>;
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
function StableFundDetails({summary:s,hidden,locale,home=false}:{summary:FinanceSummary;hidden:boolean;locale:FinanceLocale;home?:boolean}){
 const c=copy[locale],hasProgress=!hidden&&s.progressTenths!==null&&s.fillTenths!==null;
 // Home's missing-target layout reserves space independent of amounts and mask.
 // Goal configuration is a structural state; no value, progress or achievement survives masking.
 if(home&&s.targetSen===null)return <div className="finance-stable-details finance-stable-empty"><div className="finance-goal-empty"><strong>{hidden?c.hidden:s.balanceSen===null?c.initial:c.noTargetTitle}</strong><p>{hidden?c.hiddenNote:s.balanceSen===null?c.initialNote:c.noTargetNote}</p></div></div>;
 const status=hidden?c.hidden:s.balanceSen===null?(s.targetSen===null?(locale==='ms'?'Sediakan tabung perkahwinan anda.':'Set up your wedding fund.'):(locale==='ms'?'Sediakan tabung untuk mengira kemajuan.':'Set up your fund to calculate progress.')):s.targetSen===null?c.noTarget:s.state==='achieved'?c.achieved:(locale==='ms'?'Simpanan direkodkan':'Recorded savings');
 return <div className="finance-stable-details">
  <div className="finance-stable-progress">{hasProgress?<GoalProgress summary={s} locale={locale}/>:<span className="finance-stable-neutral">{hidden?(locale==='ms'?'Butiran sasaran disembunyikan':'Goal details hidden'):s.targetSen===null?(locale==='ms'?'Tetapkan sasaran bersama':'Set a goal together'):(locale==='ms'?'Kemajuan belum tersedia':'Progress not available yet')}</span>}</div>
  <div className="finance-stats finance-stable-stats"><div className="finance-stat"><span>{c.target}</span>{hidden?<span className="finance-money" aria-hidden="true">RM ••••••</span>:s.targetSen===null?<span className="finance-money">—</span>:<MoneyAmount sen={s.targetSen} locale={locale}/>}</div><div className="finance-stat"><span>{!hidden&&s.state==='achieved'&&s.surplusSen!==0?c.above:c.remaining}</span>{hidden?<span className="finance-money" aria-hidden="true">RM ••••••</span>:s.remainingSen===null?<span className="finance-money">—</span>:<MoneyAmount sen={s.state==='achieved'&&s.surplusSen!==0?s.surplusSen!:s.remainingSen} locale={locale}/>}</div></div>
  <p className="finance-explanation finance-stable-note">{status}</p>
 </div>;
}
export function SavingsBalanceCard({view,locale,hidden,onToggle,onRefresh}:{view:FinanceView;locale:FinanceLocale;hidden:boolean;onToggle:()=>void;onRefresh:()=>void}){
 const c=copy[locale],s=view.summary,[info,setInfo]=useState(false);
 if(!s&&view.status==='loading')return <FundSkeleton locale={locale} compact/>;
 if(!s)return <WeddingFundCard view={view} locale={locale} hidden={hidden} onToggle={onToggle} onRefresh={onRefresh} compact/>;
 return <section className="finance-fund savings-balance-card content-reveal" aria-labelledby="savings-balance-title"><div className="finance-fund-body">
  <div className="savings-balance-top"><h2 id="savings-balance-title">{locale==='ms'?'Simpanan perkahwinan tersedia':'Available wedding savings'}</h2><button type="button" className="finance-icon" aria-label={hidden?c.show:c.hide} aria-pressed={hidden} onClick={()=>{onToggle();}}>{hidden?<EyeOff aria-hidden="true"/>:<Eye aria-hidden="true"/>}</button></div>
  <StableFundAmount summary={s} hidden={hidden} locale={locale}/><p className="finance-explanation savings-stable-note">{hidden?c.hidden:s.balanceSen===null?(locale==='ms'?'Simpanan belum direkodkan':'Savings not configured'):(locale==='ms'?'Simpanan direkodkan':'Recorded savings')}</p>
  <div className="savings-balance-bottom"><Freshness view={view} locale={locale}/><div className="savings-balance-tools"><button type="button" className="finance-icon" aria-label={c.info} aria-expanded={info} onClick={()=>setInfo(v=>!v)}><Info size={18} aria-hidden="true"/></button><button type="button" className="finance-icon" aria-label={c.refresh} disabled={view.status==='updating'} onClick={onRefresh}><RefreshCw size={18} aria-hidden="true"/></button></div></div>
  {info&&<p className="finance-explanation">{c.explanation}</p>}
 </div></section>;
}
export function WeddingFundCard({view,locale,hidden,onToggle,onRefresh,home=false,compact=false}:{view:FinanceView;locale:FinanceLocale;hidden:boolean;onToggle:()=>void;onRefresh:()=>void;home?:boolean;compact?:boolean}){
 const c=copy[locale],s=view.summary,[info,setInfo]=useState(false);
 const retry=['offline','unavailable','expired'].includes(view.status),loading=view.status==='loading'||view.status==='updating';
 if(!s&&view.status==='loading')return <FundSkeleton locale={locale} compact={compact} home={home}/>;
 const action=hidden&&s?c.explore:s?(s.state==='unconfigured'||s.state==='target_only'?c.setup:s.state==='no_target'?c.setTarget:c.explore):c.details;
 return <section className={(compact?"finance-fund finance-fund-compact":"finance-fund")+(s?" content-reveal":"")} aria-labelledby="finance-fund-title">
  <div className="finance-fund-body">
   <div className="finance-fund-header"><div><h2 id="finance-fund-title">{c.fund}</h2>{!compact&&<p className="finance-forever">{c.forever}</p>}</div>{s?<button type="button" className="finance-icon" aria-label={hidden?c.show:c.hide} aria-pressed={hidden} onClick={()=>{onToggle();}}>{hidden?<EyeOff aria-hidden="true"/>:<Eye aria-hidden="true"/>}</button>:<span className="finance-icon finance-static">{view.status==='denied'||view.status==='disabled'?<LockKeyhole aria-hidden="true"/>:view.status==='offline'?<WifiOff aria-hidden="true"/>:loading?<LoaderCircle className="finance-spin" aria-hidden="true"/>:<Wallet aria-hidden="true"/>}</span>}</div>
   {s?<><div className="finance-balance"><div className="finance-balance-label"><span>{c.available}</span><button type="button" className="finance-info" aria-label={c.info} aria-expanded={info} aria-controls="finance-balance-explanation" onClick={()=>setInfo(v=>!v)}><Info size={16} aria-hidden="true"/></button></div><StableFundAmount summary={s} hidden={hidden} locale={locale}/></div>{!compact?<StableFundDetails summary={s} hidden={hidden} locale={locale} home={home}/>:<p className="finance-explanation savings-stable-note">{hidden?c.hidden:s.balanceSen===null?(locale==='ms'?'Simpanan belum direkodkan':'Savings not configured'):(locale==='ms'?'Simpanan direkodkan':'Recorded savings')}</p>}<Freshness view={view} locale={locale}/>{info&&<p id="finance-balance-explanation" className="finance-explanation">{c.explanation}</p>}</>:<div className="finance-empty" role="status"><h3>{view.status==='disabled'?c.disabled:view.status==='denied'?c.denied:view.status==='offline'?c.offline:loading?c.loading:view.status==='expired'?c.expired:c.unavailable}</h3>{!loading&&<p>{view.status==='disabled'?c.disabledNote:view.status==='denied'?c.deniedNote:view.status==='offline'?c.offlineNote:view.status==='expired'?c.expiredNote:c.unavailableNote}</p>}</div>}
  </div>
  {retry?<button className="finance-footer" type="button" onClick={onRefresh}>{view.status==='expired'?c.refresh:c.retry}<RefreshCw size={19} aria-hidden="true"/></button>:home&&(s||view.status==='disabled')?<a className="finance-footer" href="#savings">{action}<ArrowUpRight size={20} aria-hidden="true"/></a>:!home&&s?<button className="finance-footer" type="button" disabled={loading} onClick={onRefresh}>{c.refresh}<RefreshCw size={19} aria-hidden="true"/></button>:null}
 </section>;
}
