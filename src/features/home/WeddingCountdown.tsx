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
 return <section className="home-countdown content-reveal" aria-labelledby="home-countdown-title" data-state={state.kind}>
  <header className="home-countdown-header"><h2 id="home-countdown-title">{c.title}</h2><CalendarHeart size={23} strokeWidth={1.7} aria-hidden="true"/></header>
  {state.kind==='future'?<div className="home-countdown-number"><strong>{new Intl.NumberFormat(locale==='ms'?'ms-MY':'en-MY').format(state.days)}</strong><span>{state.days===1?c.day:c.days}</span></div>:<div className="home-countdown-message"><strong>{c[state.kind]}</strong><p>{c[state.kind==='today'?'todayNote':state.kind==='past'?'pastNote':state.kind==='unset'?'unsetNote':'unavailableNote']}</p></div>}
  {'date' in state&&<div className="home-countdown-date"><span>{c.date}</span><time dateTime={state.date}>{formatMilestone(state.date,locale)}</time></div>}
  <footer className="home-countdown-footer">{!owner&&<span>{c.owner}</span>}<a href="#more" id="home-countdown-dates">{owner?(state.kind==='unset'?c.setWedding:c.manage):c.view}<ChevronRight size={16} strokeWidth={1.7} aria-hidden="true"/></a></footer>
 </section>;
}
