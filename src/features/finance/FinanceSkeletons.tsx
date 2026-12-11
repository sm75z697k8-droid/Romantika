import {Skeleton as S,SkeletonRegion as Region} from '../../components/Skeleton/Skeleton';
import type {FinanceLocale} from './WeddingFundCard';
const loading=(locale:FinanceLocale)=>locale==='ms'?'Memuatkan simpanan…':'Loading savings…';
export function FundSkeleton({locale,compact=false,home=false}:{locale:FinanceLocale;compact?:boolean;home?:boolean}){
 return <Region label={loading(locale)} className={'finance-fund '+(compact?'savings-balance-card':'')}><div className="finance-fund-body">
  {compact?<div className="savings-balance-top"><S width="62%"/><S width="44px" height="44px" round/></div>:<div className="finance-fund-header"><div className="skeleton-stack"><S width="135px" height="11px"/><S width="172px" height="27px"/></div><S width="44px" height="44px" round/></div>}
  {!compact&&<div className="finance-balance-label"><S width="45%"/></div>}
  <div className="finance-stable-amount"><S width="64%" height="32px"/></div>
  {home&&!compact?<div className="finance-stable-details finance-stable-empty"><div className="finance-goal-empty"><S width="54%" height="14px"/><S width="86%" height="11px"/></div></div>:!compact&&<div className="finance-stable-details"><div className="finance-stable-progress skeleton-stack"><div className="skeleton-row"><S width="40%"/><S width="15%"/></div><S height="6px" round/></div><div className="finance-stats finance-stable-stats">{[0,1].map(i=><div key={i} className="finance-stat"><S width="55%" height="11px"/><S width="78%" height="16px"/></div>)}</div><div className="finance-explanation finance-stable-note"><S width="75%" height="11px"/></div></div>}
  {compact&&<div className="finance-explanation savings-stable-note"><S width="45%" height="11px"/></div>}
  {compact?<div className="savings-balance-bottom"><div className="finance-freshness"><S width="80%" height="11px"/></div><div className="savings-balance-tools">{[0,1].map(i=><div key={i} className="finance-icon finance-static"><S width="18px" height="18px" round/></div>)}</div></div>:<div className="skeleton-row" style={{minHeight:17}}><S width="55%" height="11px"/></div>}
 </div>{home&&!compact&&<div className="finance-footer"><S width="52%" height="14px"/><S width="20px" height="20px" round/></div>}</Region>;
}
export function ContributionsSkeleton({locale}:{locale:FinanceLocale}){
 return <Region label={locale==='ms'?'Memuatkan sumbangan…':'Loading contributions…'} className="contributions-skeleton"><div className="contribution-heading skeleton-row"><div className="skeleton-stack"><S width="55%" height="16px"/><S width="44%" height="11px"/></div><S width="44px" height="44px" round/></div><div className="contribution-pair">{[0,1].map(i=><div key={i} className="contribution-person"><div className="contribution-identity"><S width="34px" height="34px" round/><S width="45%"/></div><div className="contribution-value"><S width="85%" height="22px"/></div><div className="contribution-label-placeholder"><S width="75%" height="12px"/></div></div>)}</div><div className="contribution-totals">{[0,1].map(i=><div key={i}><S width="85%"/><S width="65%"/></div>)}</div><div className="contribution-status"><S width="55%"/></div><div className="contribution-actions"><S height="48px"/><S height="48px"/></div></Region>;
}
export function ActivitySkeleton({locale,label,rows=2}:{locale:FinanceLocale;label?:string;rows?:number}){
 return <Region label={label??(locale==='ms'?'Memuatkan aktiviti…':'Loading activity…')} className="activity-skeleton"><S width="44%" height="18px"/><S width="34%" height="11px"/>{Array.from({length:rows},(_,i)=><div className="skeleton-row" key={i}><S width="36px" height="36px"/><div className="skeleton-stack"><S width="72%"/><S width="54%" height="10px"/></div><S width="25%" height="14px"/></div>)}</Region>;
}
export function SavingsOverviewSkeleton({locale}:{locale:FinanceLocale}){
 return <><Region label={loading(locale)} className="savings-overview-skeleton"><S height="48px"/><div className="finance-goal-panel skeleton-row" style={{padding:12,minHeight:64}}><S width="36px" height="36px"/><div className="skeleton-stack"><S width="78%"/><S width="50%" height="11px"/></div><S width="20%"/></div></Region><ActivitySkeleton locale={locale}/></>;
}
