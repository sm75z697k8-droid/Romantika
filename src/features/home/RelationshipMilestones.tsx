import {Heart,Gem,ChevronRight} from 'lucide-react';
import type {Locale} from '../profile/ProfileOnboarding';
import {formatMilestone,type Workspace} from '../workspace/WorkspaceChapter';
import {relationshipMilestones} from './relationship-milestones.mjs';
import './relationship-milestones.css';

const copy={
 en:{title:'Our little milestones',begin:'Where it all began',wedding:'The day we dream of',unset:'Not decided yet',unavailable:'Date unavailable',day:'day together',days:'days together',today:'Planned date is today',past:'Planned date has passed',future:'Planned wedding date',connected:'Both accounts connected',unconnected:'Partner account not connected yet',unknown:'Partner connection not confirmed',manage:'Manage our dates',view:'View our dates'},
 ms:{title:'Detik penting kita',begin:'Di mana segalanya bermula',wedding:'Hari yang kita impikan',unset:'Belum ditetapkan',unavailable:'Tarikh tidak tersedia',day:'hari bersama',days:'hari bersama',today:'Tarikh sasaran ialah hari ini',past:'Tarikh sasaran telah berlalu',future:'Tarikh sasaran perkahwinan',connected:'Kedua-dua akaun disambungkan',unconnected:'Akaun pasangan belum disambungkan',unknown:'Sambungan pasangan belum disahkan',manage:'Urus tarikh kita',view:'Lihat tarikh kita'}
};
export function RelationshipMilestones({anniversary,weddingDate,today,locale,role,partnerName}:{anniversary:string|null;weddingDate:string|null;today:string;locale:Locale;role:Workspace['role'];partnerName?:string|null}){
 const c=copy[locale],{start,wedding,connection}=relationshipMilestones(anniversary,weddingDate,today,partnerName);
 const number=new Intl.NumberFormat(locale==='ms'?'ms-MY':'en-MY');
 return <section className="home-milestones content-reveal content-reveal-secondary" aria-labelledby="home-milestones-title" data-connection={connection}>
  <h2 id="home-milestones-title">{c.title}</h2>
  <ol className="home-milestone-list">
   <li className="home-milestone" data-milestone="anniversary" data-state={start.kind}>
    <span className="home-milestone-icon" aria-hidden="true"><Heart size={21} strokeWidth={1.7}/></span>
    <div className="home-milestone-copy"><h3>{c.begin}</h3>{start.kind==='saved'?<><time dateTime={start.date}>{formatMilestone(start.date,locale)}</time><p className="home-milestone-duration"><strong>{number.format(start.days)}</strong> {start.days===1?c.day:c.days}</p></>:<p>{c[start.kind]}</p>}</div>
   </li>
   <li className="home-milestone" data-milestone="wedding" data-state={wedding.kind}>
    <span className="home-milestone-icon" aria-hidden="true"><Gem size={21} strokeWidth={1.7}/></span>
    <div className="home-milestone-copy"><h3>{c.wedding}</h3>{'date' in wedding?<><time dateTime={wedding.date}>{formatMilestone(wedding.date,locale)}</time><p>{c[wedding.kind]}</p></>:<p>{c[wedding.kind]}</p>}</div>
   </li>
  </ol>
  <footer className="home-milestone-footer"><span>{c[connection]}</span>{(start.kind!=='saved'||wedding.kind==='unset'||wedding.kind==='unavailable')&&<a href="#more">{role==='owner'?c.manage:c.view}<ChevronRight size={16} strokeWidth={1.7} aria-hidden="true"/></a>}</footer>
 </section>;
}
