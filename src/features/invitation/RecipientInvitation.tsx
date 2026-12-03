import {recoveryUrl} from '../auth/session-navigation';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Clock,ShieldCheck,LockKeyhole,Heart,LoaderCircle,UserRound,RefreshCw} from 'lucide-react';
import {Envelope,parseInvitation,OwnerInvitationChapter} from './InvitationChapter';
import type {Locale,Profile} from '../profile/ProfileOnboarding';
import {isProfile} from '../profile/ProfileOnboarding';
import {isWorkspace,type Workspace} from '../workspace/WorkspaceChapter';
type Props={locale:Locale;displayName:string;joining:boolean;token:string;signingOut:boolean;onSaving:(busy:boolean)=>void;onFinish:()=>void;onCancel:()=>void;onJoined:(profile:Profile,workspace:Workspace)=>void;onSwitchAccount:(token:string)=>void};
type Verified={displayName:string;expiresAt:number;token:string;invitationId?:string};
type Joined={profile:Profile;workspace:Workspace;partner:{displayName:string}};
const words={
 en:{eyebrow:'AN INVITATION FOR TWO',title:'Our forever',accent:'starts here.',intro:'A little space for the life you’ll build together.',from:'PERSONALLY INVITED BY',verified:'Verified invitation',input:'Your private invitation',placeholder:'Paste a private link (if provided)',helper:'We’ll verify your invitation before you join.',privacy:'Your account stays yours. Your shared plans begin together.',verify:'Verify invitation',accept:'Accept invitation',expired:'This invitation has expired.',expiredNote:'Ask your partner for a replacement link.',unavailable:'We couldn’t verify this invitation.',unavailableNote:'Check your signed-in account and ask your partner for a valid invitation. The link may have been replaced, revoked or used.',another:'Use another invitation',switchAccount:'Switch account',cancel:'Return without joining',busy:'Checking securely…',accepting:'Joining securely…',failed:'Unable to connect. Please try again.',connected:'Together, at last.',connectedNote:'Two hearts. One journey.',enter:'Enter our space',retry:'Check connection',invalid:'Enter a valid Romantika invitation link.',consent:'Accept only if you recognize the person who invited you. Joining connects your account to their private workspace.',recover:'Your connection may already be saved. Check its status before trying again.'},
 ms:{eyebrow:'JEMPUTAN UNTUK BERDUA',title:'Selamanya',accent:'bermula di sini.',intro:'Ruang kecil untuk kehidupan yang dibina bersama.',from:'DIJEMPUT SECARA PERIBADI OLEH',verified:'Jemputan disahkan',input:'Jemputan peribadi anda',placeholder:'Tampal pautan peribadi (jika ada)',helper:'Kami akan mengesahkan jemputan sebelum anda menyertai.',privacy:'Akaun anda kekal milik anda. Rancangan bersama bermula di sini.',verify:'Sahkan jemputan',accept:'Terima jemputan',expired:'Jemputan ini telah tamat tempoh.',expiredNote:'Minta pautan baharu daripada pasangan anda.',unavailable:'Jemputan tidak dapat disahkan.',unavailableNote:'Semak akaun anda dan minta jemputan yang sah. Pautan mungkin telah diganti, dibatalkan atau digunakan.',another:'Gunakan jemputan lain',switchAccount:'Tukar akaun',cancel:'Kembali tanpa menyertai',busy:'Sedang mengesahkan…',accepting:'Sedang menyertai…',failed:'Sambungan gagal. Sila cuba lagi.',connected:'Akhirnya, bersama.',connectedNote:'Dua hati. Satu perjalanan.',enter:'Masuk ke ruang kita',retry:'Semak sambungan',invalid:'Masukkan pautan jemputan Romantika yang sah.',consent:'Terima hanya jika anda mengenali pengirim. Akaun anda akan disambungkan kepada ruang peribadinya.',recover:'Sambungan mungkin telah disimpan. Semak status sebelum mencuba lagi.'}
};
export function InvitationExperience(props:Props){
 return props.joining?<RecipientInvitation {...props}/>:<OwnerInvitationChapter {...props}/>;
}
function RecipientInvitation({locale,token,signingOut,onSaving,onCancel,onJoined,onSwitchAccount}:Props){
 const c=words[locale], [input,setInput]=useState(''),[candidate,setCandidate]=useState(token),[verified,setVerified]=useState<Verified|null>(null),[state,setState]=useState<'manual'|'received'|'verified'|'expired'|'unavailable'|'recover'> (token?'received':'manual'),[joined,setJoined]=useState<Joined|null>(null),[busy,setBusy]=useState(false),[action,setAction]=useState<'verify'|'accept'|'recover'>('verify'),[error,setError]=useState('');
 const alive=useRef(true),locked=useRef(false),heading=useRef<HTMLHeadingElement>(null),panel=useRef<HTMLDivElement>(null),activeToken=useRef(token);
 useEffect(()=>{alive.current=true;heading.current?.focus({preventScroll:true});return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(joined)heading.current?.focus({preventScroll:true});else if(state==='verified'||state==='expired'||state==='unavailable'||state==='recover')panel.current?.focus({preventScroll:true});},[state,joined]);
 async function request(path:string,body?:object){
  const r=await fetch(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(r.status===401){window.location.replace(recoveryUrl(activeToken.current?'#invite='+activeToken.current:window.location.hash));throw Error('unauthorized');}
  if(!r.ok)throw Error(String(r.status));
  return r.json();
 }
 async function run(kind:'verify'|'accept'|'recover',fn:()=>Promise<void>){
  if(locked.current||signingOut)return;
  locked.current=true;setBusy(true);setAction(kind);setError('');onSaving(true);
  try{await fn();}catch(e){if(alive.current){setError(c.failed);if(kind==='accept'||kind==='recover'){setVerified(null);setState('recover');}}}
  finally{locked.current=false;if(alive.current){setBusy(false);onSaving(false);}}
 }
 async function verify(){
  const chosen=candidate||parseInvitation(input,window.location.origin);
  if(!chosen){setError(c.invalid);return;}
  activeToken.current=chosen;
  await run('verify',async()=>{
   setVerified(null);
   const data=await request('/api/invitation/preview',{token:chosen});
   if(!alive.current)return;
   const p=data.preview;
   if(p?.status==='verified'&&typeof p.displayName==='string'&&p.displayName.trim()&&Number.isFinite(p.expiresAt)){
    setVerified({displayName:p.displayName,expiresAt:p.expiresAt,token:chosen});setState('verified');
   }else setState(p?.status==='expired'?'expired':'unavailable');
  });
 }
 async function discover(){
  await run('verify',async()=>{
   const data=await request('/api/invitation/activated-preview',{});
   if(!alive.current)return;
   const p=data.preview;
   if(p?.status==='verified'&&typeof p.displayName==='string'&&p.displayName.trim()&&Number.isFinite(p.expiresAt)&&typeof p.invitationId==='string'&&/^[0-9a-f]{64}$/.test(p.invitationId)){
    setVerified({displayName:p.displayName,expiresAt:p.expiresAt,token:'',invitationId:p.invitationId});setState('verified');
   }else if(p?.status==='expired')setState('expired');
  });
 }
 useEffect(()=>{if(!token)void discover();},[token]);
 async function confirmConnection(){
  const data=await request('/api/profile');
  if(!isProfile(data.profile)||!isWorkspace(data.workspace)||data.workspace.role!=='partner'||data.profile.completedChapters!==3)throw Error('membership_not_confirmed');
  const status=await request('/api/invitation');
  if(typeof status.partner?.displayName!=='string'||!status.partner.displayName.trim())throw Error('partner_not_confirmed');
  if(alive.current){setJoined({profile:data.profile,workspace:data.workspace,partner:status.partner});setVerified(null);activeToken.current='';setCandidate('');setInput('');}
 }
 async function accept(){
  if(!verified)return;
  await run('accept',async()=>{
   try{await (verified.invitationId?request('/api/invitation/activated-accept',{id:verified.invitationId}):request('/api/invitation/accept',{token:verified.token}));}catch(e){if(e instanceof Error&&e.message==='403'){setVerified(null);setState('unavailable');return;}throw e;}
   await confirmConnection();
  });
 }
 function reset(){setVerified(null);setCandidate('');setInput('');activeToken.current='';setState('manual');setError('');}
 const disabled=busy||signingOut;
 const primary=(label:string,fn:()=>void,off=false)=><button type="button" className="chapter-primary" onClick={fn} disabled={disabled||off}>{busy?(action==='accept'?c.accepting:c.busy):label}<span aria-hidden="true">{busy?<LoaderCircle size={19} className="workspace-saving-icon"/>:<ArrowRight size={19}/>}</span></button>;
 if(joined)return <section className="chapter-content chapter-arrive invitation-recipient invitation-celebration"><div className="chapter-intro recipient-intro"><small>{c.eyebrow}</small><h1 id="chapter-title" ref={heading} tabIndex={-1}>{c.connected}</h1><p>{c.connectedNote}</p></div><div className="recipient-pair"><div className="recipient-pair-avatars" aria-hidden="true"><span>{Array.from(joined.profile.displayName)[0]?.toLocaleUpperCase(locale)}</span><span>{Array.from(joined.partner.displayName)[0]?.toLocaleUpperCase(locale)}</span><i><Heart size={19} fill="currentColor"/></i></div><p>{joined.profile.displayName} &amp; {joined.partner.displayName}</p></div>{primary(c.enter,()=>onJoined(joined.profile,joined.workspace))}</section>;
 return <section className="chapter-content chapter-arrive invitation-recipient" aria-busy={busy}>
  <div className="recipient-art"><Envelope/></div>
  <div className="chapter-intro recipient-intro"><small>{c.eyebrow}</small><h1 id="chapter-title" ref={heading} tabIndex={-1}>{c.title}<br/><em>{c.accent}</em></h1><p>{c.intro}</p></div>
  <div className="recipient-panel" ref={panel} tabIndex={-1}>
   {state==='verified'&&verified?<><div className="recipient-identity"><span className="recipient-monogram" aria-hidden="true">{Array.from(verified.displayName)[0]?.toLocaleUpperCase(locale)}</span><div><small>{c.from}</small><strong>{verified.displayName}</strong><span className="recipient-verified"><ShieldCheck size={15} aria-hidden="true"/>{c.verified}</span></div></div><p className="recipient-consent">{c.consent}</p></>:state==='expired'||state==='unavailable'||state==='recover'?<div className="recipient-message"><span>{state==='expired'?<Clock size={25}/>:state==='recover'?<RefreshCw size={25}/>:<UserRound size={25}/>}</span><div><strong>{state==='expired'?c.expired:state==='recover'?c.retry:c.unavailable}</strong><p>{state==='expired'?c.expiredNote:state==='recover'?c.recover:c.unavailableNote}</p></div></div>:state==='received'?<div className="recipient-message"><ShieldCheck size={26} aria-hidden="true"/><div><strong>{c.eyebrow}</strong><p>{c.helper}</p></div></div>:<form className="chapter-field" onSubmit={e=>{e.preventDefault();void verify();}}><label htmlFor="recipient-link">{c.input}</label><input id="recipient-link" type="text" inputMode="url" autoCapitalize="none" autoComplete="off" spellCheck={false} value={input} maxLength={512} onChange={e=>{setInput(e.target.value);setError('');}} placeholder={c.placeholder} disabled={disabled} aria-describedby="recipient-help"/><p id="recipient-help" className="invitation-muted">{c.helper}</p></form>}
   <div className="recipient-privacy"><LockKeyhole size={16} aria-hidden="true"/><span>{c.privacy}</span></div>
  </div>
  {error&&<p role="alert" className="chapter-error">{error}</p>}
  {state==='verified'&&verified?primary(c.accept,()=>void accept()):state==='recover'?primary(c.retry,()=>void run('recover',confirmConnection)):state==='expired'||state==='unavailable'?primary(c.another,reset):primary(c.verify,()=>void verify(),!candidate&&!input.trim())}
  {state==='recover'&&<button className="chapter-secondary" disabled={disabled} onClick={reset}>{c.another}</button>}
  {(state==='unavailable'||state==='received'||state==='verified')&&<button className="chapter-secondary" disabled={disabled} onClick={()=>onSwitchAccount(activeToken.current)}>{c.switchAccount}</button>}
  {token&&<button className="chapter-secondary" disabled={disabled} onClick={onCancel}>{c.cancel}</button>}
 </section>;
}
