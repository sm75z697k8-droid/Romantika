import {createDeliveryRunner,hasDueDelivery} from './devices.mjs';

const enabled=env=>env.NOTIFICATIONS_ENABLED==='true'&&env.PUSH_ENABLED==='true'&&
 env.PUSH_SCHEMA_READY==='true'&&env.AUTH_ENABLED==='true'&&Boolean(env.AUTH_DB);
const signal='duet-wake-v1';
const queueMode=env=>env.PUSH_QUEUE_ENABLED==='true';
const now=()=>Math.floor(Date.now()/1000);

// No account, transaction or device data crosses the queue boundary.
// A failed publish never changes a receipt. Scheduled reconciliation repairs it.
export function notifyAfterCapture(env,ctx){
 if(!enabled(env)||!queueMode(env)||!ctx?.waitUntil)return;
 ctx.waitUntil(Promise.resolve().then(()=>env.PUSH_QUEUE.send(signal)).catch(()=>{
  console.warn('Push wake deferred to scheduled recovery');
 }));
}

function deliverOne(env,onRetryScheduled){
 return createDeliveryRunner({db:env.AUTH_DB,maxJobs:1,onRetryScheduled,senderKeys:{
  vaultKey:env.PUSH_VAULT_KEY,privateJwk:env.PUSH_VAPID_PRIVATE_JWK,contact:env.PUSH_CONTACT
 }})();
}

export async function scheduledPush(_event,env){
 if(!enabled(env))return;
 if(!queueMode(env)){await deliverOne(env);return;}
 // Only wake the consumer for due work. D1 holds all backoff deadlines.
 if(await hasDueDelivery(env.AUTH_DB,now(),true))await env.PUSH_QUEUE.send(signal);
}

export async function consumePush(batch,env){
 if(!enabled(env)||!queueMode(env)||batch.queue!==env.PUSH_QUEUE_NAME||
    !env.PUSH_QUEUE_NAME||!env.PUSH_QUEUE)return;
 // One claim per invocation. Coalesce duplicate signals, even in a larger batch.
 // At most four chained sends. Cron resumes longer backlogs and missed signals.
 let remaining=-1;
 for(const {body} of batch.messages){
  if(body===signal)remaining=3;
  else if(typeof body==='string'&&/^duet-wake-v1:[012]$/.test(body))
   remaining=Math.max(remaining,Number(body.at(-1)));
 }
 if(remaining<0)return;
 // Only publish a delayed signal after the retry deadline has been saved.
 // A fresh D1 claim checks the deadline and consent even on early redelivery.
 const result=await deliverOne(env,deadline=>env.PUSH_QUEUE.send(signal+':0',{
  delaySeconds:Math.max(1,deadline-now())
 }));
 if(remaining>0&&(result.accepted||result.discarded||result.retried)&&
    await hasDueDelivery(env.AUTH_DB,now(),false)){
  await env.PUSH_QUEUE.send(signal+':'+(remaining-1));
 }
}
