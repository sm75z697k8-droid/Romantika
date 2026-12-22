import {slideBack} from '../../app/slide-back';
import {useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {ArrowDown,Camera,Images,LockKeyhole,Plus} from 'lucide-react';
import {JourneyAlbum,Picture} from './JourneyAlbum';
import './journey.css';
export type JourneyPhoto={id:string;date:string;src:string;thumbnail?:string;alt:string;author:string;caption?:string;revision?:number;canEdit?:boolean};
export type JourneyDay={date:string;title?:string;note?:string;coverId?:string;revision?:number};
export type Album=JourneyDay&{photos:JourneyPhoto[]};
type Locale='en'|'ms';
type Props={
 locale:Locale;photos:readonly JourneyPhoto[];days?:readonly JourneyDay[];loading?:boolean;
 onAdd?:(date?:string)=>void;
 sync?:ReactNode;
 onOptions?:(album:Album,photo:JourneyPhoto,trigger:HTMLButtonElement)=>void;
};
const copy={
 en:{title:'The story of us.',private:'Private journal',empty:'A little space for our first memory.',emptyHint:'The moments we keep will become postcards along our journey.',add:'Capture a memory',latest:'Latest',earlier:'Show earlier memories',more:'Show more memories',photos:'photos',photo:'photo',open:'Open album',untitled:'A moment together',missing:'Photograph unavailable',loading:'Loading our memories…'},
 ms:{title:'Kisah kita, bersama.',private:'Jurnal peribadi',empty:'Ruang kecil untuk kenangan pertama kita.',emptyHint:'Detik yang disimpan akan menjadi poskad sepanjang perjalanan kita.',add:'Simpan kenangan',latest:'Terkini',earlier:'Lihat kenangan terdahulu',more:'Lihat lebih banyak kenangan',photos:'gambar',photo:'gambar',open:'Buka album',untitled:'Detik bersama',missing:'Gambar tidak tersedia',loading:'Memuatkan kenangan kita…'}
};
function validDate(s:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s}
export function groupJourneyPhotos(photos:readonly JourneyPhoto[],days:readonly JourneyDay[]=[]):Album[]{
 const groups=new Map<string,JourneyPhoto[]>(),seen=new Set<string>(),metadata=new Map(days.map(d=>[d.date,d]));
 for(const p of photos){if(!validDate(p.date)||seen.has(p.id))continue;seen.add(p.id);const group=groups.get(p.date)??[];group.push(p);groups.set(p.date,group)}
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=>({...metadata.get(date),date,photos:items}));
}
function formatDate(date:string,locale:Locale,month: "long"|"short"="long"){return new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-GB',{day:'numeric',month,year:'numeric',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(date+'T12:00:00Z'))}
function Connector({from,to}:{from:number;to:number}){
 return <div className="journey-connector" aria-hidden="true"><svg viewBox="0 0 100 64" preserveAspectRatio="none"><path d={'M '+from+' 0 C '+from+' 27 '+to+' 37 '+to+' 64'} vectorEffect="non-scaling-stroke"/></svg><svg className="journey-connector-narrow" viewBox="0 0 100 64" preserveAspectRatio="none"><path d="M50 0 C 28 20 72 44 50 64" vectorEffect="non-scaling-stroke"/></svg></div>;
}
export function JourneyPage({locale,photos,days=[],loading=false,onAdd,onOptions,sync}:Props){
 const c=copy[locale],albums=useMemo(()=>groupJourneyPhotos(photos,days),[photos,days]);
 const [date,setDate]=useState<string|null>(null),[dayLimit,setDayLimit]=useState(36);
 const [fromEnd,setFromEnd]=useState(false);
 const [jump,setJump]=useState<string|null>(null);
 const start=fromEnd?Math.max(0,albums.length-dayLimit):0;
 const visible=albums.slice(start,start+dayLimit);
 const album=albums.find(a=>a.date===date);
 const heading=useRef<HTMLHeadingElement>(null),returnDate=useRef<string|null>(null),returnY=useRef(0),cards=useRef(new Map<string,HTMLButtonElement>());
 const count=(n:number)=>n+' '+(n===1?c.photo:c.photos);
 function latest(){
  setFromEnd(true);
  setJump(albums[albums.length-1].date);
 }
 function expand(){
  setJump(albums[fromEnd?Math.max(0,start-36):dayLimit].date);
  setDayLimit(n=>n+36);
 }
 useLayoutEffect(()=>{
  if(!jump)return;
  const target=cards.current.get(jump);
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  setJump(null);
 },[jump]);
 function openAlbum(d:string){returnDate.current=d;returnY.current=window.scrollY;setDate(d)}
 useLayoutEffect(()=>{
  if(date){heading.current?.focus({preventScroll:true});window.scrollTo(0,0)}
  else if(returnDate.current){
   const target=cards.current.get(returnDate.current)??heading.current;
   returnDate.current=null;target?.focus({preventScroll:true});window.scrollTo(0,returnY.current);
  }
 },[date]);
 useEffect(()=>{if(date&&!album)setDate(null)},[date,album]);
 return <section className="journey-page" lang={locale}>
  {album?<JourneyAlbum key={album.date} album={album} locale={locale} dateLabel={formatDate(album.date,locale)}
    heading={heading} onBack={()=>slideBack(()=>setDate(null))} onOptions={onOptions} onAdd={onAdd}/>
   :<>
    <header className="journey-intro">
     <h1 id="section-title" ref={heading} tabIndex={-1}>{c.title}</h1>
     <div className="journey-tools">
      <span className="journey-private"><LockKeyhole size={14} aria-hidden="true"/>{c.private}</span>
      {sync}
     </div>
    </header>
    {!loading&&(onAdd||albums.length>1)&&<div className="journey-shortcuts">
     {onAdd&&<button type="button" className="journey-add" onClick={()=>onAdd()}><Plus size={18} aria-hidden="true"/>{c.add}</button>}
     {albums.length>1&&<button type="button" className="journey-back journey-latest" onClick={latest}>{c.latest}<ArrowDown size={16} aria-hidden="true"/></button>}
    </div>}
    {loading?<div className="journey-loading" role="status"><span>{c.loading}</span><div aria-hidden="true" className="journey-skeleton"/><div aria-hidden="true" className="journey-skeleton"/></div>
     :albums.length?<>
      {start>0&&<button type="button" className="journey-back journey-more-days" onClick={expand}>{c.earlier} ({visible.length} / {albums.length})</button>}
      <ol className="journey-trail">
       {visible.map((a,i)=>{
        const cover=a.photos.find(p=>p.id===a.coverId)??a.photos[0];
        const right=(start+i)%2===1;
        return <li key={a.date}>
         <button type="button" className={'journey-postcard '+(right?'journey-right':'journey-left')}
          ref={el=>{if(el)cards.current.set(a.date,el);else cards.current.delete(a.date)}}
          onClick={()=>openAlbum(a.date)}
          aria-label={[c.open+': '+formatDate(a.date,locale),a.title||c.untitled,count(a.photos.length)].join(', ')}>
          <span className="journey-print"><span className="journey-cover"><Picture photo={cover} missing={c.missing}/></span></span>
          <span className="journey-day">
           <time dateTime={a.date}>{formatDate(a.date,locale,'short')}</time>
           <strong>{a.title||c.untitled}</strong>
           <span className="journey-count"><Images size={14} aria-hidden="true"/>{count(a.photos.length)}</span>
          </span>
         </button>
         {i<visible.length-1&&<Connector from={right?73:27} to={right?27:73}/>}
        </li>
       })}
      </ol>
      {!fromEnd&&albums.length>dayLimit&&<button type="button" className="journey-back journey-more-days" onClick={expand}>{c.more} ({visible.length} / {albums.length})</button>}
     </>:<div className="journey-empty"><Camera size={36} aria-hidden="true"/><h2>{c.empty}</h2><p>{c.emptyHint}</p></div>}
  </>}
 </section>;
}
