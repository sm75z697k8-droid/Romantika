import {useLayoutEffect,useRef,useState,type CSSProperties,type KeyboardEvent,type RefObject} from 'react';
import {ChevronLeft,ChevronRight,Ellipsis,Image as ImageIcon,Plus,X,ZoomIn,ZoomOut} from 'lucide-react';
import {useAlbumTouchBoundary,usePhotoGestures} from './usePhotoGestures';
import type {Album,JourneyPhoto} from './JourneyPage';

const labels={
 en:{
  back:'Back to Journey',options:'Photo and album options',album:'Our shared album',
  prev:'Previous photograph',next:'Next photograph',zoom:'Zoom in',unzoom:'Zoom out',open:'View complete photo',
  close:'Close photo viewer',missing:'Photograph unavailable',by:'Added by',story:'Our story',add:'Add photographs',
  position:(n:number,total:number)=>'Photo '+n+' of '+total
 },
 ms:{
  back:'Kembali ke Kisah Kita',options:'Pilihan gambar dan album',album:'Album bersama kita',
  prev:'Gambar sebelumnya',next:'Gambar seterusnya',zoom:'Zum masuk',unzoom:'Zum keluar',open:'Lihat gambar penuh',
  close:'Tutup paparan gambar',missing:'Gambar tidak tersedia',by:'Ditambah oleh',story:'Kisah kita',add:'Tambah gambar',
  position:(n:number,total:number)=>'Gambar '+n+' daripada '+total
 }
};

// Preserve the complete composition when filling would crop more than 25%
// of either dimension. The complete image is always available on tap.
export function fillsPhotoFrame(imageRatio:number,frameRatio:number){
 return imageRatio>0&&frameRatio>0&&Number.isFinite(imageRatio)&&Number.isFinite(frameRatio)&&
  Math.max(imageRatio/frameRatio,frameRatio/imageRatio)<=4/3;
}

type PictureProps={
 photo:JourneyPhoto;full?:boolean;missing:string;onSize?:(ratio:number)=>void;
};
export function Picture({photo,full=false,missing,onSize}:PictureProps){
 const source=full?photo.src:photo.thumbnail??photo.src;
 const [failed,setFailed]=useState<string|null>(null);
 if(failed===source)return <span className="journey-image-error" role="img" aria-label={missing}>
  <ImageIcon aria-hidden="true"/><span>{missing}</span>
 </span>;
 return <img src={source} alt={photo.alt} draggable={false} loading={full?'eager':'lazy'} decoding="async"
  onLoad={({currentTarget:img})=>{if(img.naturalHeight)onSize?.(img.naturalWidth/img.naturalHeight)}}
  onError={()=>setFailed(source)}/>;
}

type AlbumProps={
 album:Album;locale:keyof typeof labels;dateLabel:string;heading:RefObject<HTMLHeadingElement|null>;
 onBack:()=>void;onOptions?:(album:Album,photo:JourneyPhoto,trigger:HTMLButtonElement)=>void;onAdd?:(date?:string)=>void;
};

function PageDots({index,total}:{index:number;total:number}){
 const first=Math.max(0,Math.min(index-2,total-5));
 return <span className="journey-dots" aria-hidden="true">
  {Array.from({length:Math.min(total,5)},(_,i)=>{
   const n=i+first,edge=(i===0&&first>0)||(i===4&&n<total-1);
   return <span key={n} className={n===index?'current':edge?'edge':undefined}/>;
  })}
 </span>;
}

export function JourneyAlbum({album,locale,dateLabel,heading,onBack,onOptions,onAdd}:AlbumProps){
 const c=labels[locale],{photos}=album,total=photos.length;
 const [selected,select]=useState({id:photos[0].id,index:0});
 const [viewer,setViewer]=useState(false);
 const details=useRef<HTMLDivElement>(null),preview=useRef<HTMLButtonElement>(null),dialog=useRef<HTMLDialogElement>(null),close=useRef<HTMLButtonElement>(null);
 const albumSurface=useRef<HTMLDivElement>(null),complete=useRef<HTMLDivElement>(null);
 useAlbumTouchBoundary(albumSurface);
 // Keep the same photograph after a refresh. If it moved, choose its nearest neighbour.
 const found=photos.findIndex(p=>p.id===selected.id);
 const index=found<0?Math.min(selected.index,total-1):found,photo=photos[index];
 useLayoutEffect(()=>{
  if(selected.id!==photo.id||selected.index!==index)select({id:photo.id,index});
  if(found<0)setViewer(false);
 },[found,index,photo.id,selected]);

 function go(to:number){
  if(!photos[to]||to===index)return;
  select({id:photos[to].id,index:to});
 }
 function move(delta:number){go(index+delta)}
 const gestures={id:photo.id,index,total,move};
 const stage=usePhotoGestures(preview,{...gestures,enabled:!viewer,open:()=>setViewer(true)});
 const full=usePhotoGestures(complete,{...gestures,enabled:viewer});
 function keys(e:KeyboardEvent){
  if((viewer?full:e.currentTarget===preview.current?stage:null)?.key(e)){e.preventDefault();return}
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  switch(e.key){
   case 'ArrowLeft':move(-1);break;
   case 'ArrowRight':move(1);break;
   case 'Home':go(0);break;
   case 'End':go(total-1);break;
   default:return;
  }
  e.preventDefault();
 }
 useLayoutEffect(()=>{if(details.current)details.current.scrollTop=0},[photo.id]);
 const [ratios,setRatios]=useState<Record<string,number>>({});
 const [frameRatio,setFrameRatio]=useState(0);
 useLayoutEffect(()=>{
  const stage=preview.current;
  if(!stage)return;
  const measure=()=>{if(stage.clientHeight>0)setFrameRatio(stage.clientWidth/stage.clientHeight)};
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(stage);
  return ()=>observer.disconnect();
 },[]);
 function measure(id:string,value:number){
  // Only retain dimensions for the immediate neighbours. No image bytes are stored here.
  setRatios(previous=>{
   if(previous[id]===value)return previous;
   const next:Record<string,number>={[id]:value};
   for(const p of photos.slice(Math.max(index-1,0),index+2))if(p.id!==id&&previous[p.id])next[p.id]=previous[p.id];
   return next;
  });
 }
 function dismiss(){setViewer(false)}
 useLayoutEffect(()=>{
  const node=dialog.current;
  if(!node)return;
  if(viewer){
   node.showModal();close.current?.focus({preventScroll:true});
   const previous=document.body.style.overflow;
   document.body.style.overflow='hidden';
   return ()=>{node.close();document.body.style.overflow=previous;preview.current?.focus({preventScroll:true})};
  }
 },[viewer]);

 const byline=<p className="journey-byline"><span className="journey-author">
  <span className={photo.caption?'journey-sr':undefined}>{c.by} </span><strong>{photo.author}</strong>
 </span>{photo.caption&&<> <span className="journey-caption">{photo.caption}</span></>}</p>;
 const position=c.position(index+1,total);
 const first=Math.max(0,index-1);
 return <div ref={albumSurface} className="journey-album" onKeyDown={e=>{
  if(e.key==='Escape'&&!viewer&&!document.querySelector('dialog[open]')){
   e.preventDefault();if(stage.zoomed)stage.toggle();else onBack();
  }
 }}>
  <header className="journey-album-head">
   <button type="button" className="journey-icon journey-return" aria-label={c.back} onClick={onBack}>
    <ChevronLeft size={20} strokeWidth={1.7} aria-hidden="true"/>
   </button>
   <p className="journey-author-line">{c.by} <strong className="journey-author">{photo.author}</strong></p>
   {onOptions&&<button type="button" className="journey-icon journey-options" aria-label={c.options} aria-haspopup="dialog"
    onClick={e=>onOptions(album,photo,e.currentTarget)}><Ellipsis size={20} strokeWidth={1.7} aria-hidden="true"/></button>}
  </header>
  <button type="button" ref={preview} className={'journey-stage'+(stage.zoomed?' zoomed':'')}
   aria-haspopup={stage.zoomed?undefined:'dialog'} aria-label={(stage.zoomed?c.unzoom:c.open)+', '+position+', '+photo.alt}
   {...stage.events} onKeyDown={keys}>
   {photos.slice(first,index+2).map((item,i)=>{
    const offset=first+i-index;
    return <span className="journey-slide" key={item.id} aria-hidden={offset!==0}
     data-fit={fillsPhotoFrame(ratios[item.id]??0,frameRatio)?'fill':'contain'}
     style={{'--step':offset} as CSSProperties}>
     <Picture photo={item} full missing={c.missing} onSize={r=>measure(item.id,r)}/>
    </span>;
   })}
  </button>
  <footer className="journey-album-footer">
   <div className="journey-album-details" ref={details} role="region" tabIndex={0} aria-labelledby="section-title">
    <h1 id="section-title" ref={heading} tabIndex={-1}>{album.title||<time dateTime={album.date}>{dateLabel}</time>}</h1>
    {album.title&&<time className="journey-album-date" dateTime={album.date}>{dateLabel}</time>}
    {photo.caption&&<p className="journey-caption">{photo.caption}</p>}
    {album.note&&<div className="journey-story"><h2>{c.story}</h2><p className="journey-note">{album.note}</p></div>}
   </div>
   {!onOptions&&onAdd&&<button type="button" className="journey-add" onClick={()=>onAdd(album.date)}><Plus aria-hidden="true"/>{c.add}</button>}
   {total>1&&<div className="journey-pager" onKeyDown={keys}>
    <button type="button" className="journey-icon journey-prev" aria-label={c.prev} aria-disabled={index===0} onClick={()=>move(-1)}>
     <ChevronLeft size={20} strokeWidth={1.7} aria-hidden="true"/>
    </button>
    <div className="journey-page-indicator">
     <PageDots index={index} total={total}/>
     <span className="journey-position" aria-hidden="true">{index+1}/{total}</span>
    </div>
    <button type="button" className="journey-icon journey-next" aria-label={c.next} aria-disabled={index===total-1} onClick={()=>move(1)}>
     <ChevronRight size={20} strokeWidth={1.7} aria-hidden="true"/>
    </button>
   </div>}
   <span className="journey-sr" aria-live="polite" aria-atomic="true">{position+', '+photo.author}</span>
  </footer>
  <dialog ref={dialog} className="journey-viewer" aria-label={c.album}
   onCancel={e=>{e.preventDefault();dismiss()}} onKeyDown={e=>{e.stopPropagation();keys(e)}}>
   {viewer&&<>
    <div className="journey-viewer-top"><span aria-live="polite">{index+1} / {total}</span>
     <button type="button" ref={close} aria-label={c.close} onClick={dismiss}><X aria-hidden="true"/></button>
    </div>
    <div ref={complete} className={'journey-viewer-image'+(full.zoomed?' zoomed':'')} key={photo.id} {...full.events}>
     <Picture photo={photo} full missing={c.missing}/>
    </div>
    <div className="journey-viewer-controls">
     <button type="button" aria-label={c.prev} aria-disabled={index===0} onClick={()=>move(-1)}><ChevronLeft aria-hidden="true"/></button>
     <button type="button" aria-label={full.zoomed?c.unzoom:c.zoom} aria-pressed={full.zoomed} onClick={()=>full.toggle()}>{full.zoomed?<ZoomOut aria-hidden="true"/>:<ZoomIn aria-hidden="true"/>}</button>
     <button type="button" aria-label={c.next} aria-disabled={index===total-1} onClick={()=>move(1)}><ChevronRight aria-hidden="true"/></button>
    </div>
    {byline}
   </>}
  </dialog>
 </div>;
}
