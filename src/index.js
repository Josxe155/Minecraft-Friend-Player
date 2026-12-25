'use strict';
const readline=require('node:readline');
const fs=require('node:fs');
const path=require('node:path');
const {loadConfig,root}=require('./config');
const {setup,ensureStartupProviders,providerKeys,selectDestination}=require('./setup');
const {authenticateMicrosoft,prepareMinecraftAuth}=require('./microsoft');
const {readObject,atomicWrite}=require('./local-store');
const {assertSupported}=require('./versions');
const {createAI,checkGroqKey}=require('./ai');
const {attachChat}=require('./game-chat');
const {describeCommand}=require('./commands');
const {actionFor}=require('./movement');
const {goalFor}=require('./goals');
const {knowledgeFor,answerKnowledge}=require('./knowledge');
const {deadline}=require('./deadline');
const {initFirebase,createFirestoreMemory,createRealtimeQuota,attachRealtimeStatus}=require('./firebase-memory');
const {BedrockBot}=require('./bot');
async function main(){
 const file=path.join(root,'config.local.json');
 const firstRun=!fs.existsSync(file);
 if(firstRun&&!process.stdin.isTTY)throw Error('Falta config.local.json. Configura el servidor en privado antes de arrancar.');
 const previous=readObject(file);
 const xboxAuthflow=await authenticateMicrosoft({account:previous.account||'nexus-bot'});
 if(firstRun)await setup({authflow:xboxAuthflow,launching:true});
 else if(process.stdin.isTTY){
  // Una sola sesión, menú de destinos después de que Microsoft confirme la identidad.
  const destination=await selectDestination(previous);
  atomicWrite(file,{...previous,...destination});
 }
 let config=loadConfig();
 const providers=firstRun?{keys:providerKeys(readObject(path.join(root,'.data','secrets.json')))}:await ensureStartupProviders(config);
 if(!firstRun)config=loadConfig();
 const protocol=assertSupported(config.version);
 console.log('Bedrock seleccionado: '+config.version+' | esquema de biblioteca: '+protocol);
 const authflow=await prepareMinecraftAuth(xboxAuthflow,config.version);
 const bot=new BedrockBot(config,{authflow});
 const keys={...providers.keys};
 if(config.groqFreePlanConfirmed&&keys.groq&&!await checkGroqKey(keys.groq))keys.groq='';
 const firebase=initFirebase(config);
 const health=attachRealtimeStatus(bot,firebase.realtime,config);
 let ai=null,memory=null;
 if(config.owner&&(keys.openrouter||(keys.groq&&config.groqFreePlanConfirmed))){
   ai=createAI({keys,groqFreePlanConfirmed:config.groqFreePlanConfirmed,quota:createRealtimeQuota(firebase.realtime,config.owner)});
   memory=createFirestoreMemory(firebase.firestore);
   console.log('Firebase: Firestore para memoria y Realtime Database para estado y cuotas. Se comprueban al usarlas.');
   console.log('Chat IA disponible: escribe '+config.botAlias+' seguido de tu mensaje '+(config.connection==='server'?'en el servidor.':'en el mundo.'));
 }else console.log('Chat IA no configurado; puedes completar las claves gratuitas con npm run setup. Comandos de estado disponibles.');
 attachChat(bot,{config,ai,memory});

 let rl=null,timer=null,attempts=0,stopping=false,cleanup=null;
 const stop=(failed=false)=>{
  if(stopping)return cleanup;stopping=true;
  if(failed)process.exitCode=1;
  if(timer)clearTimeout(timer);
  process.off('SIGINT',onSignal);process.off('SIGTERM',onSignal);
  rl?.close();bot.stop();
  cleanup=(async()=>{
   try{await deadline(()=>health.close(),5000,'Registro de salida');}catch{console.warn('No se confirmó el registro final de Firebase.');}
   try{firebase.realtime.goOffline();}catch{}
   try{await deadline(()=>firebase.firestore.terminate(),5000,'Cierre de Firestore');}catch{console.warn('No se confirmó el cierre de Firestore.');}
   try{await deadline(()=>require('firebase-admin/app').deleteApp(firebase.app),5000,'Cierre de Firebase');}catch{console.warn('No se confirmó el cierre de Firebase.');}
  })();
  return cleanup;
 };
 const onSignal=()=>{void stop();};
 process.once('SIGINT',onSignal);process.once('SIGTERM',onSignal);
 bot.on('spawn',()=>{
   attempts=0;
   if(process.stdin.isTTY&&!rl){
    rl=readline.createInterface({input:process.stdin,output:process.stdout});
    console.log('Comandos locales: estado, salud, hambre, ubicación, inventario, hora, recursos, sígueme, mírame, quieto, saluda, tala, mina, construye, comportamiento, ayuda, salir.');
    rl.on('line',async cmd=>{
     if(cmd.trim().toLowerCase()==='salir')void stop();
     else if(cmd.trim().toLowerCase()==='estado')console.log(JSON.stringify(bot.status(),null,2));
     else {try{
      if(cmd.trim().toLowerCase()==='semilla'){console.log(config.worldSeed?'Semilla privada indicada: '+config.worldSeed+' | https://www.chunkbase.com/apps/seed-map':'No has indicado una semilla autorizada.');return;}
      const action=actionFor(cmd),goal=goalFor(cmd),knowledge=knowledgeFor(cmd);
      let answer;
      if(goal)answer=bot.goals.command(goal);
      else if(action){if(action==='stop')bot.goals.command({type:'cancel'});else if(action!=='status')bot.goals.pause('orden manual del propietario');answer=bot.companion.command(action);}
      else if(knowledge)answer=await answerKnowledge(knowledge,bot);
      else answer=describeCommand(cmd,bot.life.snapshot());
      console.log(answer||'Comando desconocido. Escribe ayuda.');
     }catch{console.warn('No se pudo completar el comando local.');}}
    });
   }
 });
 bot.on('disconnected',reason=>{
   if(stopping)return;
   if(config.connection==='friend'&&(reason==='waiting-world'||(reason==='close'&&!bot.closed))){
    rl?.close();rl=null;
    console.log('Nexus esperará 30 segundos y comprobará otra vez si el mundo está abierto. Ctrl+C para salir.');
    timer=setTimeout(async()=>{try{await authflow.waitForAuthIdle();if(!stopping)await bot.start();}catch{console.warn('No se pudo comprobar el mundo.');void stop(true);}},30000);return;
   }
   if((!config.autoReconnect&&reason!=='retryable')||(config.connection==='lan'&&config.lanTransport==='raknet')||bot.closed||reason==='disconnect'||attempts>=3){void stop(reason==='error'||reason==='retryable');return;}
   rl?.close();rl=null;
   const duration=Math.min(60000,10000*(2**attempts++));
   console.log((config.connection==='server'?'Reintento de conexión al servidor ':'Reintento de conexión ')+attempts+'/3 en '+Math.round(duration/1000)+' segundos.');
   timer=setTimeout(async()=>{try{await authflow.waitForAuthIdle();if(!stopping)await bot.start();}catch{console.error(config.connection==='server'?'No se pudo reconectar al servidor configurado.':'No se pudo reconectar al mundo configurado.');void stop(true);}},duration);
 });
 console.log('Minecraft Bedrock Bot | modo '+(config.connection==='server'?'Server (servidor Bedrock)':config.connection==='friend'?'Friend (mundo de amigos)':'LAN')+'; inicio local.');
 try{await authflow.waitForAuthIdle();if(!stopping)await bot.start();if(!stopping)void health.report();}
 catch(error){await stop(true);throw error;}
}
if(require.main===module)main().catch(e=>{console.error('Inicio cancelado: '+e.message);process.exitCode=1;});
module.exports={main};
