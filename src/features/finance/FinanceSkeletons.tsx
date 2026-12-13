import {Skeleton as S,SkeletonRegion as Region} from '../../components/Skeleton/Skeleton';
import type {FinanceLocale} from './WeddingFundCard';
const loading=(locale:FinanceLocale)=>locale==='ms'?'Memuatkan simpanan…':'Loading savings…';
export function FundSkeleton({locale,compact=false,home=false}:{locale:FinanceLocale;compact?:boolean;home?:boolean}){
 if(home&&!compact)return <Region label={loading(locale)} className="finance-fund duet-fund">
  <div className="duet-fund-inner">
   <div className="duet-fund-heading"><S width="56%"/><S width="44px" height="44px" round/></div>
   <div className="finance-stable-amount"><S width="67%" height="32px"/></div>
   <div className="duet-goal"><S width="100%" height="6px"/><S width="80%" height="13px"/></div>
   <div className="finance-freshness"><S width="55%" height="11px"/></div>
   <div className="duet-fund-actions"><S width="100%" height="48px"/></div>
  </div>
 </Region>;
 return <Region label={loading(locale)} className={'finance-fund '+(compact?'savings-balance-card':'')}><div className="finance-fund-body">
  {compact?<div className="savings-balance-top"><S width="62%"/><S width="44px" height="44px" round/></div>:<div className="finance-fund-header"><div className="skeleton-stack"><S width="135px" height="11px"/><S width="172px" height="27px"/></div><S width="44px" height="44px" round/></div>}
  {!compact&&<div className="finance-balance-label"><S width="45%"/></div>}
  <div className="finance-stable-amount"><S width="64%" height="32px"/></div>
  {compact&&<div className="duet-goal"><S width="100%" height="6px"/><S width="80%" height="13px"/></div>}
  {compact?<div className="savings-balance-bottom"><div className="finance-freshness"><S width="80%" height="11px"/></div><div className="savings-balance-tools">{[0,1].map(i=><div key={i} className="finance-icon finance-static"><S width="18px" height="18px" round/></div>)}</div></div>:<div className="skeleton-row" style={{minHeight:17}}><S width="55%" height="11px"/></div>}
 </div></Region>;
}
export function ContributionsSkeleton({locale}:{locale:FinanceLocale}){
 return <Region label={locale==='ms'?'Memuatkan sumbangan…':'Loading contributions…'} className="contributions-skeleton"><div className="contribution-heading skeleton-row"><div className="skeleton-stack"><S width="55%" height="16px"/><S width="44%" height="11px"/></div><S width="44px" height="44px" round/></div><div className="contribution-pair">{[0,1].map(i=><div key={i} className="contribution-person"><div className="contribution-identity"><S width="34px" height="34px" round/><S width="45%"/></div><div className="contribution-value"><S width="85%" height="22px"/></div></div>)}</div></Region>;
}
export function ActivitySkeleton({locale,label,rows=2,savings=false}:{locale:FinanceLocale;label?:string;rows?:number;savings?:boolean}){
 if(savings)return <Region label={label??(locale==='ms'?'Memuatkan aktiviti…':'Loading activity…')} className="activity-skeleton savings-activity savings-activity-placeholder"><div className="skeleton-row savings-activity-heading-placeholder"><S width="18px" height="18px"/><S width="40%" height="1rem"/></div><div className="savings-activity-groups"><div className="finance-activity-group"><div className="finance-activity-day"><S width="42%" height=".75rem"/></div><div className="savings-activity-list">{Array.from({length:rows},(_,i)=><div className="finance-activity" key={i}><S width="36px" height="36px"/><div className="finance-activity-identity"><S width="78%" height=".875rem"/><S width="60%" height=".75rem"/></div><div className="finance-delta"><S width="100%" height=".875rem"/></div></div>)}</div></div></div></Region>;
 return <Region label={label??(locale==='ms'?'Memuatkan aktiviti…':'Loading activity…')} className="activity-skeleton"><S width="44%" height="18px"/><S width="34%" height="11px"/>{Array.from({length:rows},(_,i)=><div className="skeleton-row" key={i}><S width="36px" height="36px"/><div className="skeleton-stack"><S width="72%"/><S width="54%" height="10px"/></div><S width="25%" height="14px"/></div>)}</Region>;
}

export function AccountsSkeleton({locale}:{locale:FinanceLocale}){
 return <Region label={locale==='ms'?'Memuatkan akaun…':'Loading accounts…'} className="treasury-panel treasury-placeholder"><div className="treasury-toggle skeleton-row"><S width="20px" height="20px"/><div className="treasury-identity"><S width="62%" height=".875rem"/><S width="46%" height=".75rem"/></div><S width="18px" height="18px"/></div></Region>;
}
export function SavingsOverviewSkeleton({locale}:{locale:FinanceLocale}){
 return <><Region label={loading(locale)} className="savings-overview-skeleton"><div className="finance-goal-panel savings-goal-panel"><div className="finance-goal-row skeleton-row"><S width="20px" height="20px"/><S width="55%" height=".875rem"/></div></div><S height="50px"/></Region><ActivitySkeleton locale={locale} savings rows={2}/><AccountsSkeleton locale={locale}/></>;
}
