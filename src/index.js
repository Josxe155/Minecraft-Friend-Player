'use strict';
const readline=require('node:readline');
const fs=require('node:fs');
const path=require('node:path');
const {loadConfig,root}=require('./config');
const {setup}=require('./setup');
const {readObject,atomicWrite}=require('./local-store');
const {askVersion,assertSupported}=require('./versions');
const {createAI}=require('./ai');
const {attachChat}=require('./game-chat');
const {initFirebase,createFirestoreMemory,createRealtimeQuota,attachRealtimeStatus}=require('./firebase-memory');
const {BedrockBot}=require('./bot');
async function main(){
 const file=path.join(root,'config.local.json');
 const firstRun=!fs.existsSync(file);
 if(firstRun){
  if(!process.stdin.isTTY)throw Error('Falta config.local.json. Copia config.example.json y configura tus datos en el panel privado antes de arrancar. En Termux, ejecuta npm run setup.');
  await setup();
 }
 let config=loadConfig();
 const chosen=firstRun?config.version:await askVersion(config.version);
 const protocol=assertSupported(chosen);
 if(chosen!==config.version){atomicWrite(file,{...readObject(file),version:chosen});config=loadConfig();}
 console.log('Bedrock seleccionado: '+chosen+' | protocolo de biblioteca: '+protocol);
 const bot=new BedrockBot(config);
 const firebase=initFirebase(config);
 const health=attachRealtimeStatus(bot,firebase.realtime,config);
 const local=readObject(path.join(root,'.data','secrets.json'));
 const keys={groq:process.env.GROQ_API_KEY||local.groq,openrouter:process.env.OPENROUTER_API_KEY||local.openrouter};
 if(config.owner&&(keys.openrouter||(keys.groq&&config.groqFreePlanConfirmed))){
   const ai=createAI({keys,groqFreePlanConfirmed:config.groqFreePlanConfirmed,quota:createRealtimeQuota(firebase.realtime,config.owner)});
   attachChat(bot,{config,ai,memory:createFirestoreMemory(firebase.firestore)});
   console.log('Memoria configurada para Cloud Firestore. La conexión se comprueba en la primera consulta.');
   console.log('Chat IA disponible: invoca al bot con @'+config.botAlias+' en el mundo.');
 }else console.log('Chat IA no configurado; puedes completar las claves gratuitas con npm run setup.');

 let rl=null,timer=null,attempts=0,stopping=false;
 const stop=()=>{if(stopping)return;stopping=true;if(timer)clearTimeout(timer);rl?.close();bot.stop();void health.close().finally(()=>require('firebase-admin/app').deleteApp(firebase.app)).catch(()=>{});};
 process.once('SIGINT',()=>{stop();process.exitCode=0;});
 process.once('SIGTERM',()=>{stop();process.exitCode=0;});
 bot.on('spawn',()=>{
   attempts=0;
   if(process.stdin.isTTY&&!rl){
    rl=readline.createInterface({input:process.stdin,output:process.stdout});
    console.log('Comandos locales: estado, salir.');
    rl.on('line',cmd=>{
     if(cmd.trim()==='estado')console.log(JSON.stringify(bot.status(),null,2));
     else if(cmd.trim()==='salir')stop();
     else console.log('Comandos disponibles: estado, salir.');
    });
   }
 });
 bot.on('disconnected',reason=>{
   if(!config.autoReconnect||bot.closed||reason==='disconnect'||attempts>=3){stop();return;}
   rl?.close();rl=null;
   const duration=Math.min(60000,10000*(2**attempts++));
   timer=setTimeout(()=>{try{bot.start();}catch{stop();console.error('No se pudo reconectar al mundo configurado.');}},duration);
 });
 console.log('Minecraft Bedrock Bot | inicio local; accede con la cuenta del bot cuando Microsoft lo solicite.');
 bot.start();void health.report();
}
if(require.main===module)main().catch(e=>{console.error('Inicio cancelado: '+e.message);process.exitCode=1;});
module.exports={main};
