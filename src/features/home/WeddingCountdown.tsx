import {CalendarHeart,ChevronRight} from 'lucide-react';
import type {Locale} from '../profile/ProfileOnboarding';
import {formatMilestone,type Workspace} from '../workspace/WorkspaceChapter';
import {weddingCountdown} from './countdown.mjs';
import './wedding-countdown.css';

const copy={
 en:{title:'Closer to forever',day:'day to go',days:'days to go',date:'Planned wedding date',today:'The day we’ve been waiting for.',todayNote:'Your planned wedding date is today.',past:'Our next chapter.',pastNote:'Your planned wedding date has passed.',unset:'Someday, together.',unsetNote:'No wedding date set yet.',unavailable:'Date unavailable.',unavailableNote:'Review your saved dates in More.',setWedding:'Set our wedding date',manage:'Manage our dates',view:'View our dates',owner:'Owner manages dates',destination:'More'},
 ms:{title:'Menuju selamanya',day:'hari lagi',days:'hari lagi',date:'Tarikh sasaran perkahwinan',today:'Hari yang dinantikan.',todayNote:'Tarikh sasaran perkahwinan anda ialah hari ini.',past:'Bab seterusnya kita.',pastNote:'Tarikh sasaran perkahwinan telah berlalu.',unset:'Suatu hari nanti, bersama.',unsetNote:'Tarikh perkahwinan belum ditetapkan.',unavailable:'Tarikh tidak tersedia.',unavailableNote:'Semak tarikh yang disimpan di Lagi.',setWedding:'Tetapkan tarikh perkahwinan',manage:'Urus tarikh kita',view:'Lihat tarikh kita',owner:'Pemilik mengurus tarikh',destination:'Lagi'}
};
export function WeddingCountdown({anniversary,weddingDate,today,locale,role}:{anniversary:string|null;weddingDate:string|null;today:string;locale:Locale;role:Workspace['role']}){
 const c=copy[locale],state=weddingCountdown(weddingDate,today,anniversary),owner=role==='owner';
 const action=owner?(state.kind==='unset'?c.setWedding:c.manage):c.view;
 return <section className="home-countdown" aria-label={c.title} data-milestone="wedding" data-state={state.kind}>
  <CalendarHeart size={21} strokeWidth={1.7} aria-hidden="true"/>
  {(state.kind!=='unset'||!owner)&&<div className="duet-date">
   {'date' in state&&<time dateTime={state.date}>{formatMilestone(state.date,locale)}</time>}
   {state.kind==='future'&&<span className="home-countdown-number"><strong>{new Intl.NumberFormat(locale==='ms'?'ms-MY':'en-MY').format(state.days)}</strong> {state.days===1?c.day:c.days}</span>}
   {state.kind!=='unset'&&state.kind!=='future'&&<span className="home-countdown-message">{state.kind==='unavailable'?c.unavailable:c[state.kind==='today'?'todayNote':'pastNote']}</span>}
   {!owner&&<small>{c.owner}</small>}
  </div>}
  <a href="#more" id="home-countdown-dates" aria-label={action}>
   <span className={state.kind==='unset'?'':'duet-visually-hidden'}>{action}</span>
   <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true"/>
  </a>
 </section>;
}
