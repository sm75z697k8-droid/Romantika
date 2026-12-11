import {useEffect,useRef,useState} from 'react';
import {HeartHandshake,Info,Plus,History,UserRound} from 'lucide-react';
import type {FinanceView} from './useFinance';
import {formatSen} from './finance-state.mjs';
import type {FinanceLocale} from './WeddingFundCard';
import {ContributionEditor,type ContributionMode} from './ContributionEditor';
import {useContributionSession} from './ContributionSession';
import './contributions.css';
import {ContributionsSkeleton} from './FinanceSkeletons';
const words={
 en:{title:'Built by both of us',subtitle:'Our individual net contributions',you:'You',partner:'Partner',notConnected:'Not connected',combined:'Combined contributions',unallocated:'Unallocated history',note:'Every contribution matters.',info:'About contributions',explain:'Recorded contributions less linked reversals. Opening balances, returns and spending are not personal contributions. Unallocated history is not assigned to either partner. These amounts do not represent ownership or current bank balances.',record:'Record contribution',history:'History',hidden:'Financial information hidden',stale:'Last verified records · not current',unavailable:'Contributions unavailable',setup:'Set up our savings account',pending:'Review unconfirmed request',zero:'No contributions recorded yet.'},
 ms:{title:'Dibina bersama',subtitle:'Sumbangan bersih individu kita',you:'Anda',partner:'Pasangan',notConnected:'Belum dihubungkan',combined:'Jumlah sumbangan',unallocated:'Sejarah belum diperuntukkan',note:'Setiap sumbangan bermakna.',info:'Tentang sumbangan',explain:'Sumbangan direkodkan selepas ditolak songsangan berkaitan. Baki permulaan, pulangan dan perbelanjaan bukan sumbangan peribadi. Sejarah belum diperuntukkan tidak dikaitkan dengan mana-mana pasangan. Amaun ini bukan hak milik atau baki bank semasa.',record:'Rekod sumbangan',history:'Sejarah',hidden:'Maklumat kewangan disembunyikan',stale:'Rekod terakhir disahkan · bukan terkini',unavailable:'Sumbangan tidak tersedia',setup:'Sediakan akaun simpanan kita',pending:'Semak permintaan belum disahkan',zero:'Tiada sumbangan direkodkan lagi.'}
};
export function ContributionSection({view,locale,hidden,refresh,name,partnerName,role}:{view:FinanceView;locale:FinanceLocale;hidden:boolean;refresh:()=>Promise<void>;name:string;partnerName?:string|null;role:'owner'|'partner'}){
 const c=words[locale],s=view.summary,totals=s?.contributions;
 const [info,setInfo]=useState(false),[open,setOpen]=useState(false),[mode,setMode]=useState<ContributionMode>('record');
 const trigger=useRef<HTMLElement|null>(null),session=useContributionSession(),[known,setKnown]=useState(!!totals);
 useEffect(()=>{if(totals)setKnown(true);else if(view.status==='ready'||view.status==='denied'||view.status==='disabled')setKnown(false);},[!!totals,view.status]);
 useEffect(()=>{if(hidden||!totals)setOpen(false);},[hidden,!!totals]);
 // Unmount the sensitive sheet immediately on privacy/expiry, bypassing the
 // retained exit animation so drafts, receipts and history cannot remain in DOM.
 const ready=view.status==='ready'&&!!totals;
 if(!s&&view.status==='loading')return <ContributionsSkeleton locale={locale}/>;
 if(!totals&&!known)return null;
 if(!totals&&(view.status==='disabled'||view.status==='denied'||view.status==='ready'))return null;
 const amount=(sen:number|null|undefined)=>hidden||sen!==null&&sen!==undefined?<><span className="contribution-currency">RM{' '}</span><span className="contribution-number" aria-hidden={hidden||undefined}>{hidden?'••••••':formatSen(sen!,locale)}</span></>:'—';
 const connected=totals?.partnerState==='connected';
 const initial=(v:string)=>Array.from(v.trim())[0]?.toLocaleUpperCase(locale)||'';
 const pending=!!session.current.pending;
 function launch(next:ContributionMode,e:HTMLElement){if(hidden||!ready)return;trigger.current=e;setMode(next);setOpen(true);}
 return <section className={"home-contributions"+(totals?" content-reveal content-reveal-secondary":"")} aria-labelledby="home-contribution-title">
  <header className="contribution-heading"><div><h2 id="home-contribution-title">{c.title} <HeartHandshake size={18} aria-hidden="true"/></h2><p>{c.subtitle}</p></div><button type="button" className="contribution-info" aria-label={c.info} aria-expanded={info} aria-controls="contribution-explanation" onClick={()=>setInfo(v=>!v)}><Info size={19} aria-hidden="true"/></button></header>
  {info&&<p id="contribution-explanation" className="contribution-explanation">{c.explain}</p>}
  <div className={"contribution-pair"+(totals&&!connected?" contribution-pair-disconnected":"")}>
   <div className="contribution-person"><div className="contribution-identity"><span className={'contribution-avatar '+(role==='owner'?'contribution-maroon':'contribution-purple')}>{initial(name)||<UserRound size={17} aria-hidden="true"/>}</span><span>{c.you}</span></div><strong className="contribution-value">{amount(totals?.youSen)}</strong></div>
   <div className="contribution-person"><div className="contribution-identity"><span className={'contribution-avatar '+(!connected?'contribution-neutral':role==='owner'?'contribution-purple':'contribution-maroon')}>{connected&&partnerName?initial(partnerName):<UserRound size={17} aria-hidden="true"/>}</span><span>{connected&&partnerName?.trim()?partnerName:c.partner}</span></div><strong className="contribution-value">{amount(totals?.partnerSen)}</strong>{totals&&!connected&&<small className="contribution-connection-status">{c.notConnected}</small>}</div>
  </div>
  <div className="contribution-totals"><div><span>{c.combined}</span><strong>{amount(totals?.combinedSen)}</strong></div><div><span>{c.unallocated}</span><strong>{amount(totals?.unallocatedSen)}</strong></div></div>
  <p className="contribution-status" role="status">{hidden?c.hidden:!totals?c.unavailable:!ready?c.stale:pending?c.pending:totals.combinedSen===0&&totals.unallocatedSen===0?c.zero:c.note}</p>
  <div className="contribution-actions">
   <button type="button" className="finance-primary" disabled={hidden||!ready} onClick={e=>launch('record',e.currentTarget)}><Plus size={18} aria-hidden="true"/>{c.record}</button>
   <button type="button" className="finance-secondary" disabled={hidden||!ready} onClick={e=>launch('history',e.currentTarget)}><History size={17} aria-hidden="true"/>{c.history}</button>
  </div>
  {!hidden&&totals&&<ContributionEditor locale={locale} mode={mode} open={open} ready={ready} refresh={refresh} onClose={()=>setOpen(false)} trigger={trigger}/>}
 </section>;
}
