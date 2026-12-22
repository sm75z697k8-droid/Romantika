import {useCallback,useEffect,useRef,useState} from 'react';
import {Check,CircleCheck,Clock3,LoaderCircle,LockKeyhole,Plus,RotateCcw,X,BookOpen,CalendarDays,ImagePlus,Pencil,RefreshCw} from 'lucide-react';
import {SettingsSheet} from '../../components/SettingsEditor/SettingsEditor';
import {JourneyPage,type Album,type JourneyDay,type JourneyPhoto} from './JourneyPage';
import {MAX_SOURCE_BYTES,prepareJourneyPhoto,uploadJourneyPhoto,type PreparedPhoto} from './upload';
import './journey.css';
type Locale='en'|'ms';
const words={
 en:{refresh:'Refresh memories',refreshing:'Checking for memories…',error:'Could not verify our memories. Please try again.',retry:'Try again',add:'Capture a memory',date:'Memory date',pick:'Choose photographs',sharing:'Both of you can see these photos. You can’t delete them yet.',limit:'Choose up to 12 photographs at a time. Each original must be 20 MB or smaller.',upload:'Upload photographs',working:'Uploading…',done:'Confirmed',pending:'Not uploaded',failed:'Not confirmed — retry',ready:'Ready to upload',finish:'Done',cancel:'Cancel',discard:'Discard remaining selections',edit:'Edit album',caption:'Edit caption',title:'Album title',note:'Our story',cover:'Cover photograph',defaultCover:'Automatic cover',save:'Save changes',saving:'Saving…',conflict:'This memory has changed or you no longer have permission. Your draft has not overwritten anything.',review:'Discard draft and refresh',saveError:'Changes were not confirmed. Try again or refresh to check.',selectionError:'Select between 1 and 12 photographs.',auth:'Your private session is no longer available.',photo:'Photograph',uploadError:'Some photographs could not be confirmed. Retry without selecting them again.',selectCover:'Photo',close:'Close editor'},
 ms:{refresh:'Muat semula kenangan',refreshing:'Menyemak kenangan…',error:'Kenangan tidak dapat disahkan. Sila cuba lagi.',retry:'Cuba lagi',add:'Simpan kenangan',date:'Tarikh kenangan',pick:'Pilih gambar',sharing:'Anda berdua boleh melihat gambar ini. Buat masa ini, gambar tidak boleh dipadam.',limit:'Pilih sehingga 12 gambar sekali gus. Setiap fail asal mestilah 20 MB atau kurang.',upload:'Muat naik gambar',working:'Memuat naik…',done:'Disahkan',pending:'Belum dimuat naik',failed:'Belum disahkan — cuba lagi',ready:'Sedia untuk dimuat naik',finish:'Selesai',cancel:'Batal',discard:'Buang pilihan yang berbaki',edit:'Sunting album',caption:'Sunting kapsyen',title:'Tajuk album',note:'Kisah kita',cover:'Gambar muka depan',defaultCover:'Muka depan automatik',save:'Simpan perubahan',saving:'Menyimpan…',conflict:'Kenangan ini telah berubah atau kebenaran anda telah tamat. Draf anda tidak menindih perubahan.',review:'Buang draf dan muat semula',saveError:'Perubahan belum disahkan. Cuba lagi atau muat semula.',selectionError:'Pilih antara 1 hingga 12 gambar.',auth:'Sesi peribadi anda tidak lagi tersedia.',photo:'Gambar',uploadError:'Sesetengah gambar belum disahkan. Cuba lagi tanpa memilih semula.',selectCover:'Gambar',close:'Tutup penyunting'}
};
type Copy=typeof words.en;
type Snapshot={photos:JourneyPhoto[];days:JourneyDay[]};
type Options={kind:'options';album:Album;photo:JourneyPhoto};
type Editor=Options|{kind:'upload';date?:string}|{kind:'day';day:JourneyDay;photos:readonly JourneyPhoto[]}|{kind:'caption';photo:JourneyPhoto}|{kind:'manage';photo:JourneyPhoto};
const idPattern=/^[a-f0-9]{64}$/;
function today(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=(k:string)=>parts.find(p=>p.type===k)?.value;return get('year')+'-'+get('month')+'-'+get('day')}
function validDate(value:unknown):value is string{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const t=new Date(value+'T00:00:00Z');return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===value}
function int(v:unknown):v is number{return typeof v==='number'&&Number.isSafeInteger(v)&&v>=0}
class JourneyError extends Error{constructor(public status:number){super('journey_request_failed')}}
async function responseJson(r:Response){if(!r.ok)throw new JourneyError(r.status);return r.json()}
export async function readJourney(signal:AbortSignal,locale:Locale):Promise<Snapshot>{
 const photos:JourneyPhoto[]=[],days=new Map<string,JourneyDay>(),seen=new Set<string>();let cursor:string|null=null;
 for(let page=0;page<201;page++){
  const data=await responseJson(await fetch('/api/journey'+(cursor?'?after='+encodeURIComponent(cursor):''),{credentials:'same-origin',cache:'no-store',signal}));
  if(!data||!Array.isArray(data.photos)||data.photos.length>100||!(data.next===null||typeof data.next==='string'))throw Error('invalid_journey');
  for(const p of data.photos){
   if(!p||typeof p.id!=='string'||!idPattern.test(p.id)||!validDate(p.date)||typeof p.author!=='string'||typeof p.caption!=='string'||typeof p.title!=='string'||typeof p.note!=='string'||!int(p.revision)||!int(p.dayRevision)||![0,1].includes(p.canEdit)||!(p.coverId===null||typeof p.coverId==='string'&&idPattern.test(p.coverId)))throw Error('invalid_journey');
   if(seen.has(p.id))throw Error('invalid_journey');seen.add(p.id);
   photos.push({id:p.id,date:p.date,src:'/api/journey/photo/'+p.id,alt:p.caption||words[locale].photo+' · '+p.author,author:p.author,caption:p.caption,revision:p.revision,canEdit:p.canEdit===1});
   const old=days.get(p.date);if(!old||(old.revision??0)<p.dayRevision)days.set(p.date,{date:p.date,title:p.title,note:p.note,coverId:p.coverId??undefined,revision:p.dayRevision});
  }
  if(data.next===null)return {photos,days:[...days.values()]};
  if(data.next===cursor||!/^\d{4}-\d{2}-\d{2}:[a-f0-9]{64}$/.test(data.next))throw Error('invalid_cursor');
  cursor=data.next;
 }
 throw Error('journey_limit');
}
async function patchJourney(body:object,signal:AbortSignal){
 const data=await responseJson(await fetch('/api/journey',{method:'PATCH',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal}));
 if(!data?.saved||!int(data.saved.revision))throw Error('unconfirmed');
}
// Decode one original at a time and retain only a small canvas for each selection.
function Thumbnail({file,queue}:{file:File;queue:{current:Promise<void>}}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  let active=true;
  queue.current=queue.current.then(async()=>{
   if(!active)return;
   const url=URL.createObjectURL(file);
   try{
    const img=new Image();
    img.src=url;
    await img.decode();
    const ctx=canvas.current?.getContext('2d');
    if(!active||!ctx)return;
    const side=Math.min(img.naturalWidth,img.naturalHeight);
    ctx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,256,256);
   }finally{URL.revokeObjectURL(url)}
  }).catch(()=>{if(active)setFailed(true)});
  return ()=>{active=false};
 },[file,queue]);
 return failed?<span className="upload-fallback">{file.name}</span>:
  <canvas width="256" height="256" ref={canvas} role="img" aria-label={file.name}/>;
}
type Item={id:number;file:File;prepared?:PreparedPhoto;state:'ready'|'working'|'done'|'failed'};
function UploadEditor({date:initial,c,ms,onFinish,onClose,onDenied}:{date?:string;c:Copy;ms:boolean;onFinish:()=>void;onClose:()=>void;onDenied:()=>void}){
 const [date,setDate]=useState(initial??today()),[items,setItems]=useState<Item[]>([]),[busy,setBusy]=useState(false),[started,setStarted]=useState(false),[error,setError]=useState('');
 const picker=useRef<HTMLInputElement>(null),nextId=useRef(0),queue=useRef(Promise.resolve());
 const running=useRef(false),abort=useRef<AbortController|null>(null);
 useEffect(()=>()=>{abort.current?.abort()},[]);
 const confirmed=items.filter(x=>x.state==='done').length;
 async function run(only?:number){
  if(running.current||!validDate(date)||date>today()||!items.length)return;
  running.current=true;setBusy(true);setStarted(true);setError('');
  const controller=new AbortController();abort.current=controller;
  const update=(i:number,item:Item)=>setItems(list=>list.map((p,j)=>i===j?item:p));

  try{
   for(let i=0;i<items.length;i++){
    if(controller.signal.aborted)break;
    const item=items[i];if(item.state==='done'||(only!==undefined&&i!==only))continue;
    let prepared=item.prepared;
    update(i,{...item,state:'working'});
    try{
     prepared??=await prepareJourneyPhoto(item.file);
     if(controller.signal.aborted)break;
     update(i,{...item,prepared,state:'working'});
     await uploadJourneyPhoto(prepared,date,controller.signal);
     if(controller.signal.aborted)break;
     update(i,{...item,prepared:undefined,state:'done'});
    }catch(e){if(controller.signal.aborted)break;update(i,{...item,prepared,state:'failed'});if(e instanceof Error&&['unauthorized','not_permitted'].includes(e.message)){onDenied();break}}
   }

  }finally{running.current=false;if(!controller.signal.aborted)setBusy(false)}
 }
 const complete=items.length>0&&confirmed===items.length;
 const left=items.length-confirmed;
 const working=items.findIndex(item=>item.state==='working');
 const amount=(n:number)=>ms?n+' gambar':n+(n===1?' photo':' photos');
 const saving=ms?'Menyimpan gambar':'Saving photos';
 const title=complete?(ms?'Kenangan disimpan':'Memory saved'):busy?saving:started?
  (ms?'Baki '+amount(left):amount(left)+' left'):c.add;
 const submit=busy?saving+'…':started?(ms?'Cuba lagi':'Retry '+amount(left)):
  items.length?(ms?'Simpan ':'Save ')+amount(items.length):c.pick;
 function choose(files:File[]){
  if(!files.length||started||running.current)return;
  if(items.length+files.length>12){setError(c.selectionError);return}
  if(files.some(f=>!f.size||f.size>MAX_SOURCE_BYTES||!/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type))){
   setError(ms?'Pilih gambar JPEG, PNG, WebP atau HEIC sehingga 20 MB setiap satu.':'Choose JPEG, PNG, WebP or HEIC photos up to 20 MB each.');
   return;
  }
  setItems([...items,...files.map(file=>({file,id:nextId.current++,state:'ready' as const}))]);
  setError('');
 }
 function remove(id:number){
  if(started||running.current)return;
  setItems(list=>list.filter(item=>item.id!==id));
  setError('');
  picker.current?.focus({preventScroll:true});
 }
 return <form className="journey-form upload-panel" lang={ms?'ms':'en'}
  onSubmit={e=>{e.preventDefault();if(!items.length)picker.current?.click();else if(!complete)void run()}}>
  <div className="upload-body">
   <header><h2 id="upload-heading">{title}</h2>
    {!busy&&!started&&<button type="button" className="upload-close" aria-label={c.cancel} onClick={onClose}><X size={18}/></button>}
   </header>
   <label className="upload-date"><span><CalendarDays size={18} aria-hidden="true"/>{c.date}</span>
    <input type="date" min="1900-01-01" max={today()} value={date} required disabled={!!initial||started||busy} onChange={e=>setDate(e.target.value)}/>
   </label>
   <div className="upload-summary"><strong>{ms?'Gambar':'Photos'}</strong>
    <span role="status">{started?confirmed+' / '+items.length+(ms?' disimpan':' saved'):items.length+' / 12'+(ms?' dipilih':' selected')}</span>
   </div>
   <div className="upload-grid">
    <ul className="journey-upload-list">{items.map((item,i)=>{
     const label=c.selectCover+' '+(i+1);
     return <li key={item.id} data-state={item.state}>
      <Thumbnail file={item.file} queue={queue}/>
      {!started?<button type="button" className="upload-remove" aria-label={(ms?'Keluarkan ':'Remove ')+label} onClick={()=>remove(item.id)}><X size={16}/></button>
       :item.state==='done'?<span className="upload-check" role="img" aria-label={c.done}><Check size={17}/></span>
       :item.state==='failed'?<button type="button" className="upload-retry" disabled={busy} aria-label={c.retry+' · '+label} onClick={()=>void run(i)}><RotateCcw size={16}/>{c.retry}</button>
       :<span className="upload-wait">{item.state==='working'?<LoaderCircle size={22}/>:<Clock3 size={20}/>}
        {item.state==='working'?(ms?'Menyimpan':'Saving'):(ms?'Menunggu':'Waiting')}</span>}
     </li>
    })}</ul>
    {!started&&items.length<12&&<label className="upload-picker">
     <Plus size={24} aria-hidden="true"/>{ms?'Tambah gambar':'Add photos'}
     <input ref={picker} type="file" aria-describedby="journey-sharing" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" multiple
      onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';choose(files)}}/>
    </label>}
   </div>
   {!started&&<>
    <p>{c.limit}</p>
    <p id="journey-sharing"><LockKeyhole size={16} aria-hidden="true"/>{c.sharing}</p>
   </>}
   {busy&&<>
    <p>{ms?'Biarkan skrin ini terbuka semasa menyimpan.':'Keep this screen open while saving.'}</p>
    <progress aria-label={saving} value={confirmed} max={items.length}/>
   </>}
   {!busy&&started&&!complete&&<p role="alert">{c.uploadError}</p>}
   {complete&&<p className="upload-success"><CircleCheck size={19} aria-hidden="true"/>{ms?'Gambar disimpan dalam jurnal anda.':'Your photos are in the journal.'}</p>}
   {error&&<p role="alert">{error}</p>}
  </div>
  <footer>
   {complete?<button type="button" className="journey-add" onClick={onFinish}>{c.finish}</button>:
    <button type="submit" className="journey-add" disabled={busy||!validDate(date)||date>today()}>
     {busy&&working>=0?(ms?'Menyimpan gambar ':'Saving photo ')+(working+1)+(ms?' daripada ':' of ')+items.length+'…':submit}
    </button>}
   {started&&!busy&&!complete&&<button type="button" className="journey-back" onClick={onClose}>{c.discard}</button>}
  </footer>
 </form>
}
function EditEditor({editor,c,onFinish,onClose,onDenied}:{editor:Extract<Editor,{kind:'day'|'caption'}>;c:Copy;onFinish:()=>void;onClose:()=>void;onDenied:()=>void}){
 const [title,setTitle]=useState(editor.kind==='day'?editor.day.title??'':''),[note,setNote]=useState(editor.kind==='day'?editor.day.note??'':''),[cover,setCover]=useState(editor.kind==='day'?editor.day.coverId??'':''),[caption,setCaption]=useState(editor.kind==='caption'?editor.photo.caption??'':''),[busy,setBusy]=useState(false),[conflict,setConflict]=useState(false),[error,setError]=useState('');
 const running=useRef(false),abort=useRef<AbortController|null>(null);useEffect(()=>()=>abort.current?.abort(),[]);
 async function save(){
  if(running.current||conflict)return;running.current=true;setBusy(true);setError('');
  const controller=new AbortController();abort.current=controller;
  try{
   await patchJourney(editor.kind==='day'?{action:'day',date:editor.day.date,title,note,coverId:cover||null,expectedRevision:editor.day.revision??0}:{action:'caption',id:editor.photo.id,caption,expectedRevision:editor.photo.revision??0},controller.signal);
   if(!controller.signal.aborted)onFinish();
  }catch(e){if(controller.signal.aborted)return;if(e instanceof JourneyError&&[401,403].includes(e.status)){onDenied();return}if(e instanceof JourneyError&&e.status===409){setConflict(true);setError(c.conflict)}else setError(c.saveError)}
  finally{running.current=false;if(!controller.signal.aborted)setBusy(false)}
 }
 return <form className="journey-form" onSubmit={e=>{e.preventDefault();void save()}}>
  {editor.kind==='day'?<><label>{c.title}<input value={title} maxLength={100} disabled={busy} onChange={e=>setTitle(e.target.value)}/></label><label>{c.note}<textarea value={note} maxLength={2000} rows={4} disabled={busy} onChange={e=>setNote(e.target.value)}/></label><label>{c.cover}<select value={cover} disabled={busy} onChange={e=>setCover(e.target.value)}><option value="">{c.defaultCover}</option>{editor.photos.map((p,i)=><option key={p.id} value={p.id}>{c.selectCover} {i+1} · {p.author}{p.caption?' · '+p.caption:''}</option>)}</select></label></>:<label>{c.caption}<textarea value={caption} maxLength={500} rows={4} disabled={busy} onChange={e=>setCaption(e.target.value)}/></label>}
  {error&&<p role="alert">{error}</p>}
  {conflict?<button className="journey-add" type="button" onClick={onFinish}>{c.review}</button>:<button className="journey-add" type="submit" disabled={busy}>{busy?c.saving:c.save}</button>}
  <button type="button" className="journey-back" disabled={busy} onClick={onClose}>{c.cancel}</button>
 </form>
}
function ManageEditor({photo,locale,onFinish,onClose,onDenied}:{photo:JourneyPhoto;locale:Locale;onFinish:()=>void;onClose:()=>void;onDenied:()=>void}){
 const ms=locale==='ms',c=words[locale],[date,setDate]=useState(photo.date),[busy,setBusy]=useState(false),[error,setError]=useState(''),[conflict,setConflict]=useState(false);
 const pending=useRef<AbortController|null>(null);useEffect(()=>()=>pending.current?.abort(),[]);
 async function movePhoto(){
  if(pending.current||conflict||!validDate(date)||date===photo.date||date>today())return;
  const ctrl=new AbortController();pending.current=ctrl;setBusy(true);setError('');
  try{await patchJourney({action:'move',id:photo.id,expectedRevision:photo.revision??0,date},ctrl.signal);if(!ctrl.signal.aborted)onFinish()}
  catch(e){if(ctrl.signal.aborted)return;if(e instanceof JourneyError&&[401,403].includes(e.status)){onDenied();return}if(e instanceof JourneyError&&e.status===409){setConflict(true);setError(c.conflict)}else setError(c.saveError)}
  finally{pending.current=null;if(!ctrl.signal.aborted)setBusy(false)}
 }
 return <div className="journey-form">
  <label>{ms?'Pindahkan ke tarikh':'Move to date'}<input type="date" min="1900-01-01" max={today()} value={date} disabled={busy||conflict} onChange={e=>setDate(e.target.value)}/></label>
  <p>{ms?'Kapsyen kekal bersama gambar. Cerita album asal tidak dipindahkan.':'The caption stays with the photo. The original album story is not moved.'}</p>
  <button type="button" className="journey-add" disabled={busy||conflict||date===photo.date||!validDate(date)||date>today()} onClick={()=>void movePhoto()}>{ms?'Pindahkan gambar':'Move photograph'}</button>
  {error&&<p role="alert">{error}</p>}
  <button type="button" className="journey-back" disabled={busy} onClick={conflict?onFinish:onClose}>{conflict?c.review:c.cancel}</button>
 </div>
}
export function JourneyRoute({locale}:{locale:Locale}){
 const c=words[locale],[snapshot,setSnapshot]=useState<Snapshot|null>(null),[refreshing,setRefreshing]=useState(false),[error,setError]=useState(''),[editor,setEditor]=useState<Editor|null>(null);
 const pending=useRef<AbortController|null>(null),dialog=useRef<HTMLDialogElement>(null),source=useRef<HTMLElement|null>(null),lastActivity=useRef(Date.now());
 const refresh=useCallback(async()=>{
  pending.current?.abort();const controller=new AbortController();pending.current=controller;setRefreshing(true);setError('');
  const timeout=window.setTimeout(()=>controller.abort(),30000);
  try{const data=await readJourney(controller.signal,locale);if(pending.current===controller&&!controller.signal.aborted)setSnapshot(data)}
  catch(e){if(pending.current===controller){setSnapshot(null);setError(e instanceof JourneyError&&[401,403].includes(e.status)?words[locale].auth:words[locale].error);setEditor(null)}}
  finally{window.clearTimeout(timeout);if(pending.current===controller){pending.current=null;setRefreshing(false)}}
 },[locale]);
 useEffect(()=>{void refresh();return()=>{const old=pending.current;pending.current=null;old?.abort()}},[refresh]);
 useEffect(()=>{
  const activity=()=>{lastActivity.current=Date.now()},visible=()=>{if(document.visibilityState==='visible'&&!editor)void refresh()};
  const timer=window.setInterval(()=>{if(!editor&&document.visibilityState==='visible'&&Date.now()-lastActivity.current<120000&&!pending.current)void refresh()},30000);
  document.addEventListener('visibilitychange',visible);window.addEventListener('pointerdown',activity);window.addEventListener('keydown',activity);
  return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',visible);window.removeEventListener('pointerdown',activity);window.removeEventListener('keydown',activity)}
 },[editor,refresh]);
 function open(e:Editor,trigger?:HTMLButtonElement){
  source.current=trigger??(document.activeElement instanceof HTMLElement?document.activeElement:null);
  setEditor(e);
 }
 const options=editor?.kind==='options'?editor:null;
 const editing=editor!==null&&editor.kind!=='options';
 const ms=locale==='ms',moveLabel=ms?'Pindah ke tarikh lain':'Move to another date';
 function close(){setEditor(null)}
 function finish(){close();void refresh()}
 function deny(){setSnapshot(null);setError(c.auth);close()}
 useEffect(()=>{const d=dialog.current;if(!d)return;if(editing&&!d.open)d.showModal();else if(!editing&&d.open){d.close();source.current?.focus({preventScroll:true});source.current=null}},[editing]);
 return <div className="journey-route">
  {error&&!snapshot?<section className="journey-page journey-empty"><h1 id="section-title" tabIndex={-1}>{locale==='ms'?'Kisah kita, bersama.':'The story of us.'}</h1><p role="alert">{error}</p><button type="button" className="journey-add" onClick={()=>void refresh()} disabled={refreshing}>{c.retry}</button></section>:<>
   <JourneyPage locale={locale} photos={snapshot?.photos??[]} days={snapshot?.days??[]} loading={!snapshot}
    sync={<div className="journey-sync"><button className="journey-back" type="button"
     aria-label={refreshing?c.refreshing:c.refresh} title={refreshing?c.refreshing:c.refresh}
     disabled={refreshing||!!editor} onClick={()=>void refresh()}><RefreshCw size={16} aria-hidden="true"/>
     </button></div>}
    onAdd={snapshot?date=>open({kind:'upload',date}):undefined}
    onOptions={snapshot?(album,photo,trigger)=>open({kind:'options',album,photo},trigger):undefined}/>
  </>}
  {/* Keep one modal active. Selecting an action unmounts the sheet before opening its editor.
      Preserve the original ellipsis as the return target across both steps. */}
  {snapshot&&!editing&&<SettingsSheet open={!!options} id="journey-actions-title"
   title={ms?'Pilihan gambar dan album':'Photo and album options'} closeText={ms?'Tutup pilihan':'Close options'}
   trigger={source} onClose={close}>
   {options&&<div className="journey-actions" lang={locale}>
    {options.photo.canEdit&&<>
     <button type="button" className="journey-edit-caption" onClick={()=>setEditor({kind:'caption',photo:options.photo})}>
      <Pencil aria-hidden="true"/>{c.caption}
     </button>
     <button type="button" className="journey-manage-photo" onClick={()=>setEditor({kind:'manage',photo:options.photo})}>
      <CalendarDays aria-hidden="true"/>{moveLabel}
     </button>
    </>}
    <button type="button" className="journey-edit-day" onClick={()=>setEditor({kind:'day',day:options.album,photos:options.album.photos})}>
     <BookOpen aria-hidden="true"/>{c.edit}
    </button>
    <button type="button" className="journey-add-to-day" onClick={()=>setEditor({kind:'upload',date:options.album.date})}>
     <ImagePlus aria-hidden="true"/>{ms?'Tambah gambar':'Add photographs'}
    </button>
    <button type="button" disabled={refreshing} className="journey-refresh-day" onClick={finish}>
     <RefreshCw aria-hidden="true"/>{refreshing?c.refreshing:c.refresh}
    </button>
   </div>}
  </SettingsSheet>}
  <dialog className="journey-editor" aria-labelledby={editor?.kind==='upload'?'upload-heading':undefined} ref={dialog} aria-label={editor?.kind==='upload'?c.add:editor?.kind==='day'?c.edit:editor?.kind==='manage'?moveLabel:c.caption} onCancel={e=>e.preventDefault()}>
   {editor&&editor.kind!=='options'&&<>{editor.kind!=='upload'&&<h2>{editor.kind==='day'?c.edit:editor.kind==='manage'?moveLabel:c.caption}</h2>}{editor.kind==='upload'?<UploadEditor ms={ms} c={c} date={editor.date} onFinish={finish} onClose={finish} onDenied={deny}/>:editor.kind==='manage'?<ManageEditor photo={editor.photo} locale={locale} onFinish={finish} onClose={close} onDenied={deny}/>:<EditEditor c={c} editor={editor} onFinish={finish} onClose={close} onDenied={deny}/>}</>}
  </dialog>
 </div>
}
