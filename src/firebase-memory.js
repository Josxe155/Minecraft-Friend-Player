'use strict';
const {createHash}=require('node:crypto');
const {root}=require('./config');
const {loadServiceAccount}=require('./credentials');
const TTL=7*86400_000,LIMIT=20;
const keyFor=(world,player)=>createHash('sha256').update(JSON.stringify([String(world),String(player).normalize('NFKC').toLowerCase()])).digest('hex');
const valid=x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string'&&x.content.length<=400;
function liveMessages(value,now){return value&&Number.isFinite(value.updatedAt)&&value.updatedAt<=now&&now-value.updatedAt<=TTL&&Array.isArray(value.messages)?value.messages.filter(valid).slice(-LIMIT):[];}
function createFirestoreMemory(db,{now=()=>Date.now()}={}){
 const document=(world,player)=>db.collection('mfp_conversations').doc(keyFor(world,player));
 return {
  async read(world,player){const s=await document(world,player).get();return liveMessages(s.exists?s.data():null,now());},
  async append(world,player,turn){
   const ref=document(world,player);
   await db.runTransaction(async tx=>{
    const snap=await tx.get(ref);
    const messages=[...liveMessages(snap.exists?snap.data():null,now()),...turn.filter(valid)].slice(-LIMIT);
    tx.set(ref,{messages,updatedAt:now()},{merge:false});
   });
  }
 };
}
function initFirebase(config,env=process.env){
 if(!config.firebaseProjectId||!config.firebaseDatabaseUrl)throw Error('Configura el ID del proyecto y URL de Realtime Database con npm run setup.');
 const {initializeApp,applicationDefault,cert,getApps}=require('firebase-admin/app');
 const {getFirestore}=require('firebase-admin/firestore');
 const credentials=config.firebaseCredentialPath&&!env.GOOGLE_APPLICATION_CREDENTIALS
  ?cert(loadServiceAccount(config.firebaseCredentialPath,root,config.firebaseProjectId))
  :applicationDefault();
 const app=getApps().find(x=>x.name==='mfp')||initializeApp({projectId:config.firebaseProjectId,databaseURL:config.firebaseDatabaseUrl,credential:credentials},'mfp');
 const db=getFirestore(app);db.settings({preferRest:true});
 const {getDatabase}=require('firebase-admin/database');
 return {firestore:db,realtime:getDatabase(app),app};
}
const quotas={groq:{minute:8,day:80},openrouter:{minute:10,day:45}};
function createRealtimeQuota(db,owner,{now=()=>Date.now()}={}){
 const namespace=createHash('sha256').update(String(owner).normalize('NFKC').toLowerCase()).digest('hex');
 return {async reserve(provider){
  const max=quotas[provider];if(!max)return false;
  const t=now(),r=await db.ref('mfp/quotas/'+namespace+'/'+provider).transaction(old=>{
   const recent=(Array.isArray(old)?old:[]).filter(x=>Number.isFinite(x)&&x<=t&&x>t-86400_000);
   if(recent.length>=max.day||recent.filter(x=>x>t-60000).length>=max.minute)return undefined;
   return [...recent,t];
  });return !!r.committed;
 }};
}
function attachRealtimeStatus(bot,db,config,{logger=console,intervalMs=300000,now=()=>Date.now()}={}){
 const id=createHash('sha256').update(JSON.stringify([config.owner,config.account])).digest('hex');
 const ref=db.ref('mfp/status/'+id);
 let pending=null,timer=null,latest=null,closing=false;
 function report(){
  const snapshot=bot.status();
  latest={connected:snapshot.connected,spawned:snapshot.spawned,updatedAt:now(),health:snapshot.health??null,hunger:snapshot.hunger??null};
  if(pending)return pending;
  pending=(async()=>{while(latest){const value=latest;latest=null;try{await ref.set(value);}catch{logger.warn('[Firebase] No se confirmó el estado en Realtime Database.');}}})().finally(()=>{pending=null;});
  return pending;
 }
 bot.on('spawn',report);bot.on('disconnected',report);
 timer=setInterval(report,intervalMs);timer.unref?.();
 return {report,close:async()=>{if(closing)return pending;closing=true;clearInterval(timer);bot.off('spawn',report);bot.off('disconnected',report);await report();}};
}
module.exports={createFirestoreMemory,initFirebase,createRealtimeQuota,attachRealtimeStatus,keyFor,liveMessages};
