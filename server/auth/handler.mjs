// Same-origin authentication handler. Never log credentials or raw upstream responses.
import { readCookie, sessionCookie, clearCookie, digest } from './session.mjs';
import { AuthFailure } from './provider.mjs';
const json=(data,status=200,cookie=null)=>{
  const headers=new Headers({'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer'});
  if(cookie)headers.set('set-cookie',cookie);
  return new Response(JSON.stringify(data),{status,headers});
};
export function createAuthHandler({enabled=false,origin,sessions,verifyPassword,store,beforeSession=null,beforeLogout=null,now=()=>Math.floor(Date.now()/1000)}) {
  return async request=>{
    if(!enabled)return json({error:'unavailable'},503);
    let stage='AUTH-REQUEST';
    try {
      const url=new URL(request.url);
      if(url.origin!==origin)return json({error:'forbidden'},403);
      const path=url.pathname,id=readCookie(request);
      if(path==='/api/auth/session'&&request.method==='GET'){
        const session=await sessions.authenticate(id);
        return session?json({authenticated:true}):json({authenticated:false},401,clearCookie());
      }
      if(path!=='/api/auth/login'&&path!=='/api/auth/logout')return json({error:'not_found'},404);
      if(request.method!=='POST')return json({error:'method_not_allowed'},405);
      if(request.headers.get('origin')!==origin || request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
      if(path.endsWith('/logout')){
        if(beforeLogout)await beforeLogout(request,now());
        await sessions.logout(id);return json({ok:true},200,clearCookie());
      }
      if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
      const ip=request.headers.get('cf-connecting-ip');
      if(!ip)return json({error:'unavailable'},503);
      stage='AUTH-RATE';
      const bucket=await digest('login:'+ip);
      if(await store.rate(bucket,now())>8)return json({error:'rate_limited'},429);
      // Bound actual streamed bytes, not merely the caller's Content-Length.
      stage='AUTH-BODY';
      const reader=request.body?.getReader();if(!reader)return json({error:'invalid_request'},400);
      const chunks=[];let bytes=0;
      while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>4096){await reader.cancel();return json({error:'invalid_request'},413);}chunks.push(value);}
      const input=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){input.set(chunk,offset);offset+=chunk.byteLength;}
      let body;try{body=JSON.parse(new TextDecoder().decode(input));}catch{return json({error:'invalid_request'},400);}
      if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'invalid_request'},400);
      stage='AUTH-PROVIDER';
      const authStartedAt=now();
      const identity=await verifyPassword({email:body.email,password:body.password});
      stage='AUTH-SESSION';
      const device=identity?.subject&&beforeSession?await beforeSession(request,body,now(),identity.subject):null;
      const created=await sessions.start(identity,id,authStartedAt,device?.move);
      if(!created)return json({error:'invalid_credentials'},401);
      const retained=device&&created.pushRetained===true;
      const response=json(retained?{ok:true,pushRetained:true}:{ok:true},200,sessionCookie(created.id,created.maxAge));
      if(retained)response.headers.append('set-cookie',device.cookie);
      return response;
    }catch(error){
      if(error instanceof AuthFailure){
        if(error.code==='invalid_credentials')return json({error:'invalid_credentials'},401);
        if(error.code==='rate_limited')return json({error:'rate_limited'},429);
      }
      const reference=error instanceof AuthFailure && ['AUTH-NETWORK','AUTH-UPSTREAM','AUTH-RESPONSE','AUTH-PROVIDER','AUTH-REDIRECT'].includes(error.reference)?error.reference:stage;
      return json({error:'unavailable',reference},503);
    }
  };
}
