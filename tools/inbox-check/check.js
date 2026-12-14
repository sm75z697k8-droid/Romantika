(()=>{
 const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const panel=document.getElementById('check'),note=panel.querySelector('[role=status]'),button=panel.querySelector('button');
 function show(text){note.textContent=text;}
 if(!installed){
  show('In Safari, tap Share, then Add to Home Screen. Keep Open as Web App on and open Duet Check from your Home Screen.');
  document.documentElement.classList.add('check-install');return;
 }
 if(location.pathname==='/'){location.replace('/app');return;}
 if(location.pathname==='/login'){
  show('Use only your temporary test code. Never enter your real password.');
  const prepare=()=>{
   const email=document.getElementById('login-email'),password=document.getElementById('login-password');
   if(!email||!password||email.disabled)return;
   observer.disconnect();
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(email,'duet@example.test');
   email.dispatchEvent(new Event('input',{bubbles:true}));
   email.readOnly=true;
   password.autocomplete='one-time-code';
   password.placeholder='Paste temporary test code';
   password.autocapitalize='off';password.spellcheck=false;
   document.querySelector('label[for=login-password]').textContent='Temporary test code';
   document.documentElement.classList.add('check-ready');
  };
  const observer=new MutationObserver(prepare);
  observer.observe(document.getElementById('root'),{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
  prepare();return;
 }
 show('Sample data only. Turn on contributions and enable this device in the bell settings. Choose Savings before starting the test.');
 button.hidden=false;
 button.addEventListener('click',async()=>{
  button.disabled=true;
  show('Scheduling your test…');
  try{
   const r=await fetch('/api/check',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:'{}',cache:'no-store'});
   if(r.ok&&(await r.json()).scheduled){
    button.hidden=true;show('Lock your iPhone now. Leave the app running. Tap the alert within three minutes and sign in again with the same code.');return;
   }
   show(r.status===401?'Sign in again before scheduling.':r.status===410?'This test has ended.':'Check contributions and device registration in the bell settings. Allow three minutes between tests.');
  }catch{show('Could not confirm scheduling. Wait three minutes before retrying.');}
  button.disabled=false;
 });
})();
