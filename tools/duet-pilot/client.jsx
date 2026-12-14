import React,{useState,useEffect,useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import {Bell,Check,ChevronRight,Clock3,LockKeyhole,Smartphone} from 'lucide-react';
import '../../src/styles/tokens.css';
import '../../src/styles/base.css';
import {Header} from '../../src/components/Header/Header';
import {NotificationBell} from '../../src/features/notifications/NotificationBell';
import {clearLocalPush,pushLoginProof,finishPushLogin,standalone} from '../../src/features/notifications/device-client';
import {useBalancePrivacy} from '../../src/features/finance/useFinance';
import './pilot.css';

async function api(path,body){
 const r=await fetch('/api/pilot/'+path,{cache:'no-store',credentials:'same-origin',
  ...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});
 const json=await r.json();
 if(!r.ok)throw Error(json.error||'failed');
 return json;
}
const time=t=>new Date(t*1000).toLocaleTimeString('en-MY',{timeZone:'Asia/Kuala_Lumpur',hour:'numeric',minute:'2-digit',second:'2-digit'});
const errors={invalid_code:'Check the temporary code and paste it again.',rate_limited:'Wait five minutes before trying again.',pilot_expired:'The test has ended.',pilot_ending:'The test window is closing.',queue_busy_or_test_limit:'A test is pending or you have reached the 12-test limit.',no_contribution:'There is no test contribution to reverse.'};
const resultLabel={accepted:'Accepted by the push provider. Check your Lock Screen.',pending:'Waiting for another delivery attempt.',sending:'Sending to the provider.',discarded:'Delivery stopped. Check permission and registration.',none:'No push attempt yet. Allow four minutes from scheduling. Only eligible unread alerts are sent.'};
function Pilot(){
 const [data,setData]=useState(undefined),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [locale,setLocale]=useState('en'),[expire,setExpire]=useState(false);
 const {hidden,toggle}=useBalancePrivacy();
 const installed=standalone();
 const fail=e=>{
  if(e.message==='sign_in_required'||e.message==='pilot_expired')setData(null);
  setError(e.message==='sign_in_required'?'':errors[e.message]||'Couldn’t confirm the result. Refresh before trying again.');
 };
 const refresh=useCallback(async()=>{
  try{const state=await api('status');setData(state);setError('');}catch(e){fail(e);}
 },[]);
 useEffect(()=>{
  if(!installed)return;
  void refresh();
  const visible=()=>{if(!document.hidden)void refresh();};
  const close=e=>{if(e.target.id==='notification-centre')void refresh();};
  document.addEventListener('visibilitychange',visible);
  document.addEventListener('close',close,true);
  return()=>{document.removeEventListener('visibilitychange',visible);document.removeEventListener('close',close,true);};
 },[installed,refresh]);
 async function run(task){
  if(busy)return;
  setBusy(true);setError('');
  try{await task();}catch(e){fail(e);}finally{setBusy(false);}
 }
 function login(e){
  e.preventDefault();
  const code=e.currentTarget.elements.code.value.trim().toLowerCase();
  e.currentTarget.reset();
  void run(async()=>{
   if(!/^[0-9a-f]{32}$/.test(code))throw Error('invalid_code');
   const {proof,keepDevice}=await pushLoginProof();
   const result=await api('login',{code,subscription:proof,keepDevice});
   await finishPushLogin(keepDevice,result.pushRetained);await refresh();
  });
 }
 const schedule=kind=>run(async()=>{
  const result=await api('queue',{kind,expireSession:expire});
  if(result.sessionExpired){setData(null);setExpire(false);setError('Scheduled. Lock your phone and wait for the test before signing in again.');}
  else await refresh();
 });
 const last=data?.jobs[0],queued=last?.state==='queued',hasDevice=data?.devices>0;
 const healthy=data?.health.status==='ok'&&Date.now()/1000-data.health.lastTick<240;
 const showBell=()=>document.querySelector('button.notification-bell')?.click();
 return <>
  <Header pageTitle="Duet test" locale={locale} notificationAction={data?<NotificationBell locale={locale}/>:undefined}/>
  <main className="pilot">
   <div className="overline"><span/> DUET &nbsp; / &nbsp; IPHONE TEST</div>
   {!installed?<><h1>Start on your iPhone.</h1>
    <p>This private test uses sample savings. Your real fund stays untouched.</p>
    <section><Smartphone size={24}/><h2>Install Duet Test</h2>
     <ol><li>Open this link in <b>Safari</b>.</li><li>Tap <b>Share</b>, then <b>Add to Home Screen</b>.</li>
     <li>Keep <b>Open as Web App</b> on if shown. Tap <b>Add</b>.</li><li>Open <b>Duet Test</b> from the Home Screen and paste your temporary code.</li></ol>
    </section></>:!data?<><h1>Your private test.</h1>
    <p>Only sample records are used. Never enter a real password.</p>
    {data===null?<form onSubmit={login} autoComplete="off">
     <label htmlFor="code">Temporary test code</label>
     <input name="code" id="code" placeholder="Paste your code" spellCheck={false} autoCapitalize="none" autoComplete="off" type="password" required/>
     <button className="primary" disabled={busy}>{busy?'Checking…':'Open Duet Test'}</button>
    </form>:<button type="button" onClick={refresh}>Refresh test</button>}</>:<>
    <h1>A little closer.</h1>
    <p>Try a partner alert with a sample RM1.00 contribution. No money moves.</p>
    <section>
     <button className="row" onClick={showBell}><Bell size={21}/>Notification settings<ChevronRight size={18}/></button>
     <p>This pilot ends after 48 hours. Tap the bell, then <b>Choose alerts</b> or the settings icon. Turn on partner contributions and corrections, save, then tap <b>Enable on this device</b> and allow notifications.</p>
     <div className="status"><span>Contributions</span><b>{data.alerts.contributions?'On':'Off'}</b></div>
     <div className="status"><span>Corrections</span><b>{data.alerts.corrections?'On':'Off'}</b></div>
     <div className="status"><span>Registered devices</span><b>{data.devices}</b></div>
     <div className="status"><span>Scheduler</span><b>{healthy?'Ready':data.health.status==='error'?'Check failed':'Waiting'}</b></div>
    </section>
    <section aria-live="polite">
     <div className="symbol">{queued?<Clock3/>:last?<Check/>:<LockKeyhole/>}</div>
     <h2>{queued?'Lock your iPhone now':last?'Test recorded':'Try a Lock Screen alert'}</h2>
     <p>{queued?'Your sample is due after '+time(last.dueAt)+' MYT. Allow up to four minutes from scheduling for the alert.':last?resultLabel[last.delivery.split(',')[0]]:hasDevice&&data.alerts.contributions?'Schedule a test, then lock the screen. Allow up to four minutes.':'Set up alerts first. Without a registered device or a selected category, no push will arrive.'}</p>
     {last&&<button className="secondary" onClick={showBell}>Open inbox</button>}
     <button type="button" className="primary" disabled={busy||queued||!healthy||data.jobs.length>=12} onClick={()=>schedule('contribution')}>Schedule RM1.00 test</button>
     {data.canReverse&&<button className="secondary" disabled={busy||queued||!healthy||data.jobs.length>=12} onClick={()=>schedule('correction')}>Schedule test reversal</button>}
     <button className="quiet" disabled={busy} onClick={refresh}>Refresh status</button>
    </section>
    <details><summary>More test options</summary>
     <button className="quiet" onClick={toggle}>{hidden?'Show sample amounts':'Hide sample amounts'}</button>
     <button className="quiet" onClick={()=>setLocale(x=>x==='en'?'ms':'en')}>{locale==='en'?'Bahasa Melayu inbox':'English inbox'}</button>
     <label className="check"><input type="checkbox" checked={expire} onChange={e=>setExpire(e.target.checked)}/>Expire the test session after scheduling</label>
     <p>The test sign-in lasts 30 minutes. Alerts can continue between sign-ins on this device until the pilot ends. Sign out to stop them.</p>
     <p>Test ends {new Date(data.expiresAt*1000).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'})} MYT.</p>
    </details>
    <button className="quiet" disabled={busy} onClick={()=>run(async()=>{await api('logout',{});setData(null);await clearLocalPush();})}>Sign out of Duet Test</button>
   </>}
   {error&&<p role="alert">{error}</p>}
  </main>
 </>;
}
createRoot(document.getElementById('root')).render(<Pilot/>);
