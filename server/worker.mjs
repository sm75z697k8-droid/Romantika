import {createPasswordVerifier,createRefreshVerifier} from './auth/provider.mjs';
import {createIdentityProvider} from './auth/identity.mjs';
import {createD1Store} from './auth/d1-store.mjs';
import {createVault,createSessions,readCookie,clearCookie,digest} from './auth/session.mjs';
import {createActivationHandler} from './auth/activation-handler.mjs';
import {createActivationStore} from './auth/activation-store.mjs';
import {createRecoveryHandler} from './auth/recovery-handler.mjs';
import {createRecoveryProvider} from './auth/recovery-provider.mjs';
import {createAuthHandler} from './auth/handler.mjs';
import {createProfileHandler,createProfileStore} from './profile/handler.mjs';

import {createWorkspaceHandler,createWorkspaceStore} from './workspace/handler.mjs';

import {createInviteEmailProvider} from './invitation/email-provider.mjs';
import {createInvitationHandler,createInvitationStore} from './invitation/handler.mjs';

import {createSummaryHandler,createSummaryStore} from './finance/summary.mjs';
import {createSetupHandler,createSetupStore} from './finance/setup.mjs';
import {createContributionHandler,createContributionStore} from './finance/contributions.mjs';
import {createDeviceHandler,createDeviceStore,createDeliveryRunner,revokeBrowserPush,revokeSubscriptionProof} from './notifications/devices.mjs';
import {createPushTransport} from './notifications/web-push.mjs';
import {createNotificationHandler,createNotificationStore} from './notifications/handler.mjs';
import {createManagementHandler,createManagementStore} from './finance/management.mjs';
import {createJourneyHandler,createJourneyStore} from './journey/handler.mjs';

const headers={'cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
const redirect=(path)=>new Response(null,{status:303,headers:{...headers,location:path}});
const publicAsset=path=>/^\/(?:assets|brand)\/[a-zA-Z0-9._-]+$/.test(path)&&!path.endsWith('.html');
async function services(env){
  if(env.AUTH_ENABLED!=='true'||!env.AUTH_DB||!env.SUPABASE_PUBLISHABLE_KEY||!env.SESSION_KEY)return null;
  const store=createD1Store(env.AUTH_DB,{recoveryEnabled:true}),vault=await createVault(env.SESSION_KEY);
  const config={projectUrl:env.SUPABASE_URL,publishableKey:env.SUPABASE_PUBLISHABLE_KEY};
  const verifyPassword=createPasswordVerifier(config);
  const provider=createIdentityProvider(config);
  const sessions=createSessions({store,vault,verifyIdentity:provider.verifyIdentity,refreshIdentity:createRefreshVerifier(config)});
  // Local revocation must complete even if upstream sign-out fails.
  const logout=sessions.logout.bind(sessions);
  sessions.logout=async id=>{
    if(!id)return;
    const hash=await digest(id),row=await store.find(hash);
    await logout(id);
    if(row&&row.revoked_at===null&&row.encrypted_credentials){
      try{const creds=await vault.open(row.encrypted_credentials,hash+':'+row.subject);await provider.revokeProvider(creds.accessToken);}catch{/* local session already revoked */}
    }
  };
  return {sessions,store,vault,verifyPassword,recoveryProvider:createRecoveryProvider(config),verifyIdentity:provider.verifyIdentity};
}
export function createWorker({resolveServices=services}={}){
  return {async scheduled(_event,env){
    if(env.NOTIFICATIONS_ENABLED!=='true'||env.PUSH_ENABLED!=='true'||env.PUSH_SCHEMA_READY!=='true'||env.AUTH_ENABLED!=='true'||!env.AUTH_DB)return;
    const vault=await createVault(env.PUSH_VAULT_KEY),transport=await createPushTransport({privateJwk:env.PUSH_VAPID_PRIVATE_JWK,contact:env.PUSH_CONTACT});
    await createDeliveryRunner({db:env.AUTH_DB,vault,transport,reconcile:now=>createNotificationStore(env.AUTH_DB).reconcileRecent(now)})();
  },async fetch(request,env){
    try{
      const url=new URL(request.url),path=url.pathname;
      if(url.origin!==env.APP_ORIGIN)return json({error:'forbidden'},403);
      if((path==='/sw.js'||path==='/manifest.webmanifest')&&['GET','HEAD'].includes(request.method)){
        const asset=await env.ASSETS.fetch(request),h=new Headers(asset.headers);h.set('cache-control','no-cache');h.set('x-content-type-options','nosniff');if(path==='/sw.js'){h.set('content-type','application/javascript; charset=utf-8');h.set('service-worker-allowed','/');h.set('content-security-policy',"default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self'");}else h.set('content-type','application/manifest+json');return new Response(asset.body,{status:asset.status,headers:h});
      }
      if(publicAsset(path)&&['GET','HEAD'].includes(request.method))return env.ASSETS.fetch(request);
      if(path==='/api/auth/status'&&request.method==='GET'){
        const svc=await resolveServices(env);
        if(!svc)return json({ready:false});
        const count=await env.AUTH_DB.prepare('SELECT count(*) AS n FROM auth_allowed_users WHERE enabled=1').first();
        return json({ready:count.n>0});
      }
      if(path.startsWith('/api/')){
        const svc=await resolveServices(env);
        if(!svc)return json({error:'unavailable'},503);
        if(path==='/api/journey'||path.startsWith('/api/journey/'))return createJourneyHandler({enabled:env.JOURNEY_ENABLED==='true'&&env.JOURNEY_SCHEMA_READY==='true',origin:env.APP_ORIGIN,sessions:svc.sessions,store:createJourneyStore(env.AUTH_DB),bucket:env.JOURNEY_MEDIA})(request);
        if(path.startsWith('/api/activation/'))return createActivationHandler({enabled:env.ACTIVATION_ENABLED==='true',origin:env.APP_ORIGIN,store:createActivationStore(env.AUTH_DB),rateStore:svc.store,vault:svc.vault,provider:svc.recoveryProvider,verifyIdentity:svc.verifyIdentity})(request);
        if(path.startsWith('/api/recovery/'))return createRecoveryHandler({enabled:env.RECOVERY_ENABLED==='true',origin:env.APP_ORIGIN,store:svc.store,provider:svc.recoveryProvider,verifyIdentity:svc.verifyIdentity})(request);
        if(path==='/api/notifications/devices'){
          if(env.NOTIFICATIONS_ENABLED!=='true'||env.PUSH_ENABLED!=='true'||env.PUSH_SCHEMA_READY!=='true')return json({error:'push_not_enabled'},503);
          const vault=await createVault(env.PUSH_VAULT_KEY),transport=await createPushTransport({privateJwk:env.PUSH_VAPID_PRIVATE_JWK,contact:env.PUSH_CONTACT});
          return createDeviceHandler({enabled:true,origin:env.APP_ORIGIN,sessions:svc.sessions,store:createDeviceStore(env.AUTH_DB,vault),publicKey:transport.publicKey})(request);
        }
        if(path==='/api/notifications')return createNotificationHandler({enabled:env.NOTIFICATIONS_ENABLED==='true',origin:env.APP_ORIGIN,sessions:svc.sessions,store:createNotificationStore(env.AUTH_DB)})(request);
        if(path==='/api/finance/contributions')return createContributionHandler({enabled:env.FINANCE_ENABLED==='true'&&env.CONTRIBUTIONS_ENABLED==='true',origin:env.APP_ORIGIN,sessions:svc.sessions,store:createContributionStore(env.AUTH_DB),onConfirmed:env.NOTIFICATIONS_ENABLED==='true'?id=>createNotificationStore(env.AUTH_DB).capture(id):null})(request);
        if(path==='/api/finance/manage')return createManagementHandler({enabled:env.FINANCE_ENABLED==='true',origin:env.APP_ORIGIN,sessions:svc.sessions,store:createManagementStore(env.AUTH_DB,{contributions:env.FINANCE_ENABLED==='true'&&env.CONTRIBUTIONS_ENABLED==='true'})})(request);
        if(path==='/api/finance/setup')return createSetupHandler({enabled:env.FINANCE_ENABLED==='true',origin:env.APP_ORIGIN,sessions:svc.sessions,store:createSetupStore(env.AUTH_DB)})(request);
        if(path==='/api/finance/summary')return createSummaryHandler({enabled:env.FINANCE_ENABLED==='true',origin:env.APP_ORIGIN,sessions:svc.sessions,store:createSummaryStore(env.AUTH_DB,{contributions:env.FINANCE_ENABLED==='true'&&env.CONTRIBUTIONS_ENABLED==='true'})})(request);
        if(path==='/api/profile'){
          const response=await createProfileHandler({origin:env.APP_ORIGIN,sessions:svc.sessions,store:createProfileStore(env.AUTH_DB),workspaceStore:createWorkspaceStore(env.AUTH_DB)})(request);
          if(request.method==='GET'&&response.ok&&env.JOURNEY_ENABLED==='true'&&env.JOURNEY_SCHEMA_READY==='true'&&env.JOURNEY_MEDIA){
            const data=await response.json();return json({...data,journeyEnabled:true});
          }
          return response;
        }
        if(path==='/api/workspace')return createWorkspaceHandler({origin:env.APP_ORIGIN,sessions:svc.sessions,store:createWorkspaceStore(env.AUTH_DB)})(request);
        if(path==='/api/invitation'||path.startsWith('/api/invitation/'))return createInvitationHandler({origin:env.APP_ORIGIN,sessions:svc.sessions,store:createInvitationStore(env.AUTH_DB),rateStore:svc.store,emailProvider:env.ACTIVATION_ENABLED==='true'&&env.INVITATION_EMAIL_ENABLED==='true'?createInviteEmailProvider({projectUrl:env.SUPABASE_URL,secretKey:env.SUPABASE_INVITE_SECRET,origin:env.APP_ORIGIN}):null})(request);
        // Once migrated, cleanup remains active even when delivery is paused.
        const pushSchemaReady=env.PUSH_SCHEMA_READY==='true';
        return createAuthHandler({enabled:true,origin:env.APP_ORIGIN,...svc,...(pushSchemaReady?{beforeSession:async(req,body,t)=>{await revokeBrowserPush(env.AUTH_DB,req,t);if(body.pushSubscription)await revokeSubscriptionProof(env.AUTH_DB,await createVault(env.PUSH_VAULT_KEY),body.pushSubscription,t);},beforeLogout:(req,t)=>revokeBrowserPush(env.AUTH_DB,req,t)}:{})})(request);
      }
      if(!['GET','HEAD'].includes(request.method))return json({error:'method_not_allowed'},405);
      if(path!=='/login'&&path!=='/recover'&&path!=='/activate'){
        const svc=await resolveServices(env);
        const identity=svc?await svc.sessions.authenticate(readCookie(request)):null;
        if(!identity)return redirect(readCookie(request)?'/login?session=ended':'/login');
        if(path!=='/app')return redirect('/app');
      }
      const asset=await env.ASSETS.fetch(new Request(new URL('/index.html',url),{method:request.method}));
      const h=new Headers(asset.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);
      h.delete('etag');h.delete('last-modified');
      h.set('content-security-policy',"default-src 'self'; script-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:"+(path==='/app'&&env.JOURNEY_ENABLED==='true'&&env.JOURNEY_SCHEMA_READY==='true'&&env.JOURNEY_MEDIA?" blob:":"")+"; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
      return new Response(asset.body,{status:asset.status,headers:h});
    }catch{return json({error:'unavailable'},503);}
  }};
}
export default createWorker();
