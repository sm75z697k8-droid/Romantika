import {useEffect,useRef,useState} from 'react';
import {LockKeyhole,ChevronDown,History,UserRound} from 'lucide-react';
import type {FinanceView} from './useFinance';
import {formatSen} from './finance-state.mjs';
import {WeddingFundCard,type FinanceLocale} from './WeddingFundCard';
import {ContributionEditor,type ContributionMode} from './ContributionEditor';
import {useContributionSession} from './ContributionSession';
import './contributions.css';
import {ContributionsSkeleton} from './FinanceSkeletons';
const words={
 en:{you:'You',partner:'Partner',notConnected:'Not connected',combined:'Combined contributions',unallocated:'Unallocated history',explain:'Recorded contributions less linked reversals. Opening balances, returns and spending are not personal contributions. Unallocated history is not assigned to either partner. These amounts do not represent ownership or current bank balances.',stale:'Last verified records · not current'},
 ms:{you:'Anda',partner:'Pasangan',notConnected:'Belum dihubungkan',combined:'Jumlah sumbangan',unallocated:'Sejarah belum diperuntukkan',explain:'Sumbangan direkodkan selepas ditolak songsangan berkaitan. Baki permulaan, pulangan dan perbelanjaan bukan sumbangan peribadi. Sejarah belum diperuntukkan tidak dikaitkan dengan mana-mana pasangan. Amaun ini bukan hak milik atau baki bank semasa.',stale:'Rekod terakhir disahkan · bukan terkini'}
};
type Props={view:FinanceView;locale:FinanceLocale;hidden:boolean;name:string;partnerName?:string|null;role:'owner'|'partner'};
export function HomeFinance({refresh,onToggle,...props}:Props&{refresh:()=>Promise<void>;onToggle:()=>void}){
 const {view,locale,hidden}=props;
 const totals=view.summary?.contributions;
 const [open,setOpen]=useState(false),[mode,setMode]=useState<ContributionMode>('record');
 const trigger=useRef<HTMLElement|null>(null),session=useContributionSession();
 const ready=view.status==='ready'&&!!totals;
 useEffect(()=>{if(hidden||!totals)setOpen(false);},[hidden,!!totals]);
 function launch(next:ContributionMode,button:HTMLElement){
  if(hidden||!ready)return;
  trigger.current=button;setMode(next);setOpen(true);
 }
 return <>
  <WeddingFundCard home view={view} locale={locale} hidden={hidden} onToggle={onToggle} onRefresh={()=>void refresh()} onRecord={b=>launch('record',b)} pending={!!session.current.pending}/>
  <ContributionSection {...props} onHistory={b=>launch('history',b)}/>
  {/* Unmount immediately on mask or expiry, even during an exit transition. */}
  {!hidden&&totals&&<ContributionEditor locale={locale} mode={mode} open={open} ready={ready} refresh={refresh} onClose={()=>setOpen(false)} trigger={trigger}/>}
 </>;
}

export function ContributionSection({view,locale,hidden,name,partnerName,role,onHistory}:Props&{onHistory:(b:HTMLButtonElement)=>void}){
 const c=words[locale],ms=locale==='ms',totals=view.summary?.contributions;
 const [info,setInfo]=useState(false);
 const ready=view.status==='ready';
 useEffect(()=>{if(hidden||!totals)setInfo(false);},[hidden,!!totals]);
 if(!view.summary&&view.status==='loading')return <ContributionsSkeleton locale={locale}/>;
 if(!totals)return null;
 const connected=totals.partnerState==='connected';
 const initial=(v:string)=>Array.from(v.trim())[0]?.toLocaleUpperCase(locale)||'';
 function amount(sen:number|null){
  return sen===null?'—':<><span className="contribution-currency">RM{' '}</span><span className="contribution-number">{formatSen(sen,locale)}</span></>;
 }
 const expanded=info&&!hidden;
 const people=[
  {label:c.you,letter:initial(name),sen:totals.youSen,owner:role==='owner'},
  {label:connected&&partnerName?.trim()?partnerName:c.partner,letter:connected&&partnerName?initial(partnerName):'',sen:totals.partnerSen,owner:role==='partner'}
 ];
 return <section className="home-contributions content-reveal" aria-labelledby="home-contribution-title">
  <header className="contribution-heading">
   <h2 id="home-contribution-title">{ms?'Sumbangan bersih':'Net contributions'}</h2>
   {hidden?<LockKeyhole size={18} aria-hidden="true"/>:<button type="button" className="contribution-info" aria-expanded={expanded} aria-controls="contribution-explanation" onClick={()=>setInfo(v=>!v)}>{ms?'Butiran':'Details'}<ChevronDown size={16} aria-hidden="true"/></button>}
  </header>
  {hidden?<div className="duet-private-pair"><span>{ms?'Sumbangan individu disembunyikan.':'Individual amounts are hidden.'}</span>
   <span>{!connected?c.notConnected:partnerName?.trim()?(ms?'Anda dan '+partnerName+' dihubungkan':'You and '+partnerName+' are connected'):(ms?'Kedua-dua akaun disambungkan':'Both accounts connected')}</span></div>:<>
   <div className={'contribution-pair'+(connected?'':' contribution-pair-disconnected')}>
    {people.map((person,i)=><div className="contribution-person" key={i}>
     <div className="contribution-identity"><span aria-hidden="true" className={'contribution-avatar '+(i&&!connected?'contribution-neutral':person.owner?'contribution-maroon':'contribution-purple')}>{person.letter||<UserRound size={17}/>}</span><span>{person.label}</span></div>
     <strong className="contribution-value">{amount(person.sen)}</strong>
     {i===1&&!connected&&<small className="contribution-connection-status">{c.notConnected}</small>}
    </div>)}
   </div>
   {!ready&&<div className="duet-status" role="status">{c.stale}</div>}
   <div id="contribution-explanation" hidden={!expanded}>
    <div className="contribution-totals">
     <div><span>{c.combined}</span><strong>{amount(totals.combinedSen)}</strong></div>
     <div><span>{c.unallocated}</span><strong>{amount(totals.unallocatedSen)}</strong></div>
    </div>
    <p className="contribution-explanation">{c.explain}</p>
    <button className="duet-history" type="button" disabled={!ready} onClick={e=>onHistory(e.currentTarget)}><History size={17} aria-hidden="true"/>{ms?'Sejarah sumbangan':'Contribution history'}</button>
   </div>
  </>}
 </section>;
}
