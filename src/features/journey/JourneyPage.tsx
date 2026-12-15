import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft,Camera,ChevronLeft,ChevronRight,Heart,Image as ImageIcon,LockKeyhole,Plus,X,ZoomIn,ZoomOut} from 'lucide-react';
import './journey.css';
export type JourneyPhoto={id:string;date:string;src:string;thumbnail?:string;alt:string;author:string;caption?:string;revision?:number;canEdit?:boolean};
export type JourneyDay={date:string;title?:string;note?:string;coverId?:string;revision?:number};
type Album=JourneyDay&{photos:JourneyPhoto[]};
type Locale='en'|'ms';
type Props={locale:Locale;photos:readonly JourneyPhoto[];days?:readonly JourneyDay[];loading?:boolean;onAdd?:(date?:string)=>void;onEditDay?:(day:JourneyDay,photos:readonly JourneyPhoto[])=>void;onEditCaption?:(photo:JourneyPhoto)=>void};
const copy={
 en:{eyebrow:'EVERY STEP, TOGETHER',title:'The story of us.',intro:'One beautiful moment at a time.',private:'Private journal',start:'Our story begins',end:'Our story continues…',empty:'A little space for our first memory.',emptyHint:'The moments we keep will become postcards along our journey.',add:'Capture a memory',more:'Add photographs',back:'Journey',photos:'photographs',photo:'photograph',open:'Open album',untitled:'A moment together',missing:'Photograph unavailable',loading:'Loading our memories…',close:'Close photo viewer',prev:'Previous photograph',next:'Next photograph',zoom:'Zoom in',unzoom:'Zoom out',by:'Added by',album:'Our shared album'},
 ms:{eyebrow:'SETIAP LANGKAH, BERSAMA',title:'Kisah kita, bersama.',intro:'Satu detik indah pada satu masa.',private:'Jurnal peribadi',start:'Kisah kita bermula',end:'Kisah kita berterusan…',empty:'Ruang kecil untuk kenangan pertama kita.',emptyHint:'Detik yang disimpan akan menjadi poskad sepanjang perjalanan kita.',add:'Simpan kenangan',more:'Tambah gambar',back:'Kisah Kita',photos:'gambar',photo:'gambar',open:'Buka album',untitled:'Detik bersama',missing:'Gambar tidak tersedia',loading:'Memuatkan kenangan kita…',close:'Tutup paparan gambar',prev:'Gambar sebelumnya',next:'Gambar seterusnya',zoom:'Zum masuk',unzoom:'Zum keluar',by:'Ditambah oleh',album:'Album bersama kita'}
};
function validDate(s:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s}
export function groupJourneyPhotos(photos:readonly JourneyPhoto[],days:readonly JourneyDay[]=[]):Album[]{
 const groups=new Map<string,JourneyPhoto[]>(),seen=new Set<string>();
 for(const p of photos){if(!validDate(p.date)||seen.has(p.id))continue;seen.add(p.id);const group=groups.get(p.date)??[];group.push(p);groups.set(p.date,group)}
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=>({...days.find(d=>d.date===date),date,photos:items}));
}
function formatDate(date:string,locale:Locale){return new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(date+'T12:00:00Z'))}
function Picture({photo,full=false,missing}:{photo:JourneyPhoto;full?:boolean;missing:string}){
 const source=full?photo.src:photo.thumbnail??photo.src,[failed,setFailed]=useState<string|null>(null);
 return failed===source?<span className="journey-image-error" role="img" aria-label={missing}><ImageIcon aria-hidden="true"/><span>{missing}</span></span>:<img src={source} alt={photo.alt} loading={full?'eager':'lazy'} decoding="async" onError={()=>setFailed(source)}/>;
}
function Connector({from,to}:{from:number;to:number}){
 return <div className="journey-connector" aria-hidden="true"><svg viewBox="0 0 100 64" preserveAspectRatio="none"><path d={'M '+from+' 0 C '+from+' 27 '+to+' 37 '+to+' 64'} vectorEffect="non-scaling-stroke"/></svg><svg className="journey-connector-narrow" viewBox="0 0 100 64" preserveAspectRatio="none"><path d="M50 0 C 28 20 72 44 50 64" vectorEffect="non-scaling-stroke"/></svg></div>;
}
export function JourneyPage({locale,photos,days=[],loading=false,onAdd,onEditDay,onEditCaption}:Props){
 const c=copy[locale],albums=groupJourneyPhotos(photos,days),[date,setDate]=useState<string|null>(null),[photoId,setPhotoId]=useState<string|null>(null),[zoom,setZoom]=useState(false);
 const album=albums.find(a=>a.date===date),index=album?.photos.findIndex(p=>p.id===photoId)??-1,photo=album?.photos[index];
 const heading=useRef<HTMLHeadingElement>(null),dialog=useRef<HTMLDialogElement>(null),closeButton=useRef<HTMLButtonElement>(null),returnPhoto=useRef<HTMLButtonElement|null>(null),returnDate=useRef<string|null>(null),returnY=useRef(0),cards=useRef(new Map<string,HTMLButtonElement>()),swipe=useRef<{x:number;y:number}|null>(null);
 const count=(n:number)=>n+' '+(n===1?c.photo:c.photos);
 function openAlbum(d:string){returnDate.current=d;returnY.current=window.scrollY;setDate(d)}
 function closeAlbum(){setPhotoId(null);setDate(null)}
 useLayoutEffect(()=>{if(date){heading.current?.focus({preventScroll:true});window.scrollTo(0,0)}else if(returnDate.current){const target=cards.current.get(returnDate.current);returnDate.current=null;target?.focus({preventScroll:true});window.scrollTo(0,returnY.current)}},[date]);
 useEffect(()=>{if(date&&!album)closeAlbum()},[date,!!album]);
 function openPhoto(id:string,source:HTMLButtonElement){returnPhoto.current=source;setZoom(false);setPhotoId(id)}
 function closePhoto(){setPhotoId(null);setZoom(false)}
 function move(delta:number){const p=album?.photos[index+delta];if(p){setZoom(false);setPhotoId(p.id)}}
 useLayoutEffect(()=>{const node=dialog.current;if(!node)return;if(photoId&&photo){if(!node.open){node.showModal();closeButton.current?.focus()}}else if(node.open){node.close();returnPhoto.current?.focus({preventScroll:true})}},[photoId,!!photo]);
 useEffect(()=>{if(photoId&&!photo)closePhoto()},[photoId,!!photo]);
 return <section className="journey-page" lang={locale}>
  {album?<><header className="journey-album-head"><button className="journey-back" type="button" onClick={closeAlbum}><ArrowLeft aria-hidden="true"/>{c.back}</button><span className="journey-private"><LockKeyhole size={14} aria-hidden="true"/>{c.private}</span></header><header className="journey-intro"><time dateTime={album.date}>{formatDate(album.date,locale)}</time><h1 id="section-title" ref={heading} tabIndex={-1}>{album.title||c.untitled}</h1><p>{count(album.photos.length)} · {c.album}</p></header>
   {onEditDay&&<button type="button" className="journey-back journey-edit-day" onClick={()=>onEditDay(album,album.photos)}>{locale==='ms'?'Sunting album':'Edit album'}</button>}
   {album.note&&<p className="journey-note">{album.note}</p>}
   <ul className="journey-gallery">{album.photos.map(p=><li key={p.id}><button type="button" className="journey-thumb" aria-label={c.open+': '+p.alt} onClick={e=>openPhoto(p.id,e.currentTarget)}><span className="journey-thumb-image"><Picture photo={p} missing={c.missing}/></span><span className="journey-author">{c.by} {p.author}</span>{p.caption&&<span className="journey-caption">{p.caption}</span>}</button>{onEditCaption&&p.canEdit&&<button type="button" className="journey-back journey-edit-caption" onClick={()=>onEditCaption(p)}>{locale==='ms'?'Sunting kapsyen':'Edit caption'}</button>}</li>)}</ul>
   {onAdd&&<button type="button" className="journey-add" onClick={()=>onAdd(album.date)}><Plus aria-hidden="true"/>{c.more}</button>}
  </>:<><header className="journey-intro"><span>{c.eyebrow}</span><h1 id="section-title" ref={heading} tabIndex={-1}>{c.title}</h1><p>{c.intro}</p><span className="journey-private"><LockKeyhole size={14} aria-hidden="true"/>{c.private}</span></header>
   {loading?<div className="journey-loading" role="status"><span>{c.loading}</span><div aria-hidden="true" className="journey-skeleton"/><div aria-hidden="true" className="journey-skeleton"/></div>:albums.length?<><div className="journey-endpoint"><Heart aria-hidden="true"/><span>{c.start}</span></div><Connector from={50} to={27}/><ol className="journey-trail">{albums.map((a,i)=>{const cover=a.photos.find(p=>p.id===a.coverId)??a.photos[0];return <li key={a.date}><button type="button" className={'journey-postcard '+(i%2?'journey-right':'journey-left')} ref={el=>{if(el)cards.current.set(a.date,el);else cards.current.delete(a.date)}} onClick={()=>openAlbum(a.date)} aria-label={c.open+': '+formatDate(a.date,locale)+', '+count(a.photos.length)}><span className="journey-print"><span className="journey-cover"><Picture photo={cover} missing={c.missing}/></span><span className="journey-count">{count(a.photos.length)}</span></span><span className="journey-day"><time dateTime={a.date}>{formatDate(a.date,locale)}</time><strong>{a.title||c.untitled}</strong></span></button><Connector from={i%2?73:27} to={i===albums.length-1?50:i%2?27:73}/></li>})}</ol><div className="journey-endpoint"><Heart aria-hidden="true"/><span>{c.end}</span></div></>:<div className="journey-empty"><Camera size={36} aria-hidden="true"/><h2>{c.empty}</h2><p>{c.emptyHint}</p></div>}
   {!loading&&onAdd&&<button type="button" className="journey-add" onClick={()=>onAdd()}><Plus aria-hidden="true"/>{c.add}</button>}
  </>}
  <dialog ref={dialog} className="journey-viewer" aria-label={c.album} onCancel={e=>{e.preventDefault();closePhoto()}} onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();move(-1)}if(e.key==='ArrowRight'){e.preventDefault();move(1)}}}>
   {photo&&album&&<><div className="journey-viewer-top"><span aria-live="polite">{index+1} / {album.photos.length}</span><button type="button" ref={closeButton} aria-label={c.close} onClick={closePhoto}><X aria-hidden="true"/></button></div><div className={'journey-viewer-image'+(zoom?' zoomed':'')} onTouchStart={e=>{if(e.touches.length===1)swipe.current={x:e.touches[0].clientX,y:e.touches[0].clientY};else swipe.current=null}} onTouchCancel={()=>{swipe.current=null}} onTouchEnd={e=>{const start=swipe.current;swipe.current=null;const t=e.changedTouches[0];if(!zoom&&start&&t&&Math.abs(t.clientX-start.x)>55&&Math.abs(t.clientY-start.y)<45)move(t.clientX<start.x?1:-1)}}><Picture photo={photo} full missing={c.missing}/></div><div className="journey-viewer-controls"><button type="button" aria-label={c.prev} disabled={index===0} onClick={()=>move(-1)}><ChevronLeft aria-hidden="true"/></button><button type="button" aria-label={zoom?c.unzoom:c.zoom} aria-pressed={zoom} onClick={()=>setZoom(v=>!v)}>{zoom?<ZoomOut aria-hidden="true"/>:<ZoomIn aria-hidden="true"/>}</button><button type="button" aria-label={c.next} disabled={index===album.photos.length-1} onClick={()=>move(1)}><ChevronRight aria-hidden="true"/></button></div><p>{c.by} {photo.author}{photo.caption?' · '+photo.caption:''}</p></>}
  </dialog>
 </section>;
}
