import type {Locale} from '../profile/ProfileOnboarding';
import {formatMilestone} from '../workspace/WorkspaceChapter';
import {relationshipMilestones} from './relationship-milestones.mjs';
import {DuetRibbon} from './DuetRibbon';
import './relationship-milestones.css';

const copy={
 en:{title:'Our little milestones',since:'Since',day:'day together',days:'days together',unset:'Our story, together.',unavailable:'Anniversary unavailable',connected:'Both accounts connected',unconnected:'Partner account not connected yet',unknown:'Partner connection not confirmed'},
 ms:{title:'Detik penting kita',since:'Sejak',day:'hari bersama',days:'hari bersama',unset:'Kisah kita bersama.',unavailable:'Tarikh ulang tahun tidak tersedia',connected:'Kedua-dua akaun disambungkan',unconnected:'Akaun pasangan belum dihubungkan',unknown:'Sambungan pasangan belum disahkan'}
};
type Props={anniversary:string|null;weddingDate:string|null;today:string;locale:Locale;partnerName?:string|null};
export function RelationshipMilestones({anniversary,weddingDate,today,locale,partnerName}:Props){
 const c=copy[locale],{start,connection}=relationshipMilestones(anniversary,weddingDate,today,partnerName);
 return <section className="home-milestones" aria-label={c.title} data-connection={connection}>
  <div className="home-milestone-copy" data-milestone="anniversary" data-state={start.kind}>
   {start.kind==='saved'?<>
    <h2 className="home-milestone-duration" data-long={start.days>=10000||undefined}><strong>{new Intl.NumberFormat(locale==='ms'?'ms-MY':'en-MY').format(start.days)}</strong>{' '}{start.days===1?c.day:c.days}</h2>
    <div className="duet-since">{c.since} <time dateTime={start.date}>{formatMilestone(start.date,locale)}</time></div>
   </>:<h2>{c[start.kind]}</h2>}
   {connection!=='connected'||start.kind!=='saved'?<div className="duet-since">{c[connection]}</div>:null}
  </div>
  <DuetRibbon/>
 </section>;
}
