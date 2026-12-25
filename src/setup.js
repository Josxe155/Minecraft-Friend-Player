'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {Writable}=require('node:stream');
const readline=require('node:readline/promises');
const {root,checkConfig,DEFAULT_FIREBASE_PROJECT,defaultFirebaseUrl}=require('./config');
const {DEFAULT_VERSION,assertSupported}=require('./versions');
const {readObject,atomicWrite}=require('./local-store');
const {parseServiceAccount,loadServiceAccount}=require('./credentials');
async function ask(label,old=''){
 const io=readline.createInterface({input:process.stdin,output:process.stdout});
 try{const raw=(await io.question(label+(old?' ['+old+']':'')+': ')).trim();return raw||old;}
 finally{io.close();}
}
async function secret(label){
 // Escribe en la terminal local, sin mostrar los caracteres ni registrar claves.
 process.stdout.write(label+' (Enter para conservar/omitir): ');
 const sink=new Writable({write(_chunk,_enc,done){done();}});
 const io=readline.createInterface({input:process.stdin,output:sink,terminal:true});
 try{return (await io.question('')).trim();}finally{io.close();process.stdout.write('\n');}
}
function providerKeys(local,env=process.env){
 const key=value=>typeof value==='string'?value.trim():'';
 return {groq:key(env.GROQ_API_KEY)||key(local.groq),openrouter:key(env.OPENROUTER_API_KEY)||key(local.openrouter)};
}
async function configureProviders({config,secrets,env=process.env,askInput=ask,secretInput=secret,interactive=process.stdin.isTTY,edit=false,logger=console}){
 const next={...secrets};let free=config.groqFreePlanConfirmed===true;
 if(!interactive)return {keys:providerKeys(next,env),secrets:next,free};
 const keys=providerKeys(next,env);
 // En el arranque normal no se repite el asistente: solo se piden datos de Groq que falten.
 if(edit||!keys.groq||!free){
  free=/^(s|si|sí)$/i.test(await askInput('¿Tu cuenta Groq usa el plan Free, sin facturación? (s/n)',free?'s':'n'));
  if(free&&!env.GROQ_API_KEY&&(edit||!keys.groq)){
   const raw=(await secretInput('Clave API de Groq (gsk_...)')).trim();
   if(raw){if(/\s/.test(raw)||raw.length>512)throw Error('La clave Groq tiene un formato inválido.');next.groq=raw;}
  }
 }
 if(edit&&!env.OPENROUTER_API_KEY){
  const raw=(await secretInput('Clave API gratuita de OpenRouter (opcional)')).trim();
  if(raw){if(/\s/.test(raw)||raw.length>512)throw Error('La clave OpenRouter tiene un formato inválido.');next.openrouter=raw;}
 }
 const finalKeys=providerKeys(next,env);
 if(free&&!finalKeys.groq)logger.log('No se introdujo clave Groq. Se solicitará nuevamente en el próximo inicio interactivo.');
 return {keys:finalKeys,secrets:next,free};
}
async function ensureStartupProviders(config,{configFile=path.join(root,'config.local.json'),secretsFile=path.join(root,'.data','secrets.json'),...options}={}){
 const current=readObject(secretsFile);
 const result=await configureProviders({config,secrets:current,...options});
 if(JSON.stringify(result.secrets)!==JSON.stringify(current))atomicWrite(secretsFile,result.secrets);
 if(result.free!==config.groqFreePlanConfirmed)atomicWrite(configFile,{...readObject(configFile),groqFreePlanConfirmed:result.free});
 return result;
}
async function setup(){
 if(!process.stdin.isTTY)throw Error('Ejecuta npm run setup en una terminal interactiva.');
 const configFile=path.join(root,'config.local.json'),secretsFile=path.join(root,'.data','secrets.json');
 const previous=readObject(configFile);
 console.log('\nMINECRAFT FRIEND PLAYER — configuración local\n');
 console.log('La cuenta de Microsoft se vincula mediante el flujo oficial, nunca con contraseña aquí.');
 const connection=(await ask('Tipo de conexión: friend (Xbox), lan o server (servidor Bedrock)',previous.connection||'friend')).toLowerCase();
 const account=await ask('Alias local de la cuenta del bot (no es tu contraseña)',previous.account||'cuenta-bot');
 const owner=await ask('Tu gamertag exacto de Minecraft',previous.owner||'');
 if(!owner)throw Error('Se necesita tu gamertag para seleccionar quién puede hablar con el bot.');
 const botAlias=await ask('Nombre para invocar al bot en el chat',previous.botAlias||'Friend');
 let friendHost='',worldName='',lanHost='',lanPort=19132,lanTransport='nethernet',serverHost='',serverPort=19132;
 if(connection==='friend'){
  friendHost=await ask('Gamertag del anfitrión (Enter usa el tuyo)',previous.friendHost||owner);
  worldName=await ask('Nombre exacto del mundo (vacío: elegir lista al conectar)',previous.worldName||'');
 }else if(connection==='lan'){
  lanHost=await ask('IP local del anfitrión (mismo teléfono: 127.0.0.1)',previous.lanHost||'127.0.0.1');
  lanTransport=(await ask('Transporte LAN: nethernet (Bedrock actual) o raknet (antiguo)',previous.lanTransport||'nethernet')).toLowerCase();
  if(lanTransport==='raknet')lanPort=Number(await ask('Puerto LAN antiguo',String(previous.lanPort||19132)));
 }else if(connection==='server'){
  serverHost=await ask('Dominio o IP del servidor autorizado (sin https://)',previous.serverHost||'');
  serverPort=Number(await ask('Puerto Bedrock',String(previous.serverPort||19132)));
 }
 const version=await ask('Versión de Bedrock (ej. 26.52)',previous.version||DEFAULT_VERSION);
 const worldSeed=connection==='server'?'':await ask('Semilla de tu propio mundo (opcional; no se comparte)',previous.worldSeed||'');
 const everyone=(await ask('¿Permitir que otros jugadores lo invoquen por su nombre? (s/n)',previous.chatAccess==='mentions'?'s':'n')).toLowerCase()==='s';
 console.log('Los mensajes dirigidos al bot pueden enviarse a Groq/OpenRouter y guardar el contexto en tu Firestore privado. No se guarda el chat general. Usa tu cuenta del plan gratuito; no introduzcas claves de cuentas de pago.');
 const secrets=readObject(secretsFile);
 const provider=await configureProviders({config:previous,secrets,edit:true});
 const free=provider.free;
 const firebaseProjectId=await ask('ID del proyecto Firebase (Enter usa Minecraft Friend Player)',previous.firebaseProjectId||DEFAULT_FIREBASE_PROJECT);
 if(!firebaseProjectId)throw Error('Para habilitar memoria se necesita el ID del proyecto Firebase.');
 const previousUrl=previous.firebaseProjectId===firebaseProjectId?previous.firebaseDatabaseUrl:'';
 const firebaseDatabaseUrl=defaultFirebaseUrl(firebaseProjectId)?(previousUrl||defaultFirebaseUrl(firebaseProjectId)):await ask('URL de Realtime Database (https://...firebaseio.com o ...firebasedatabase.app)',previousUrl);
 console.log('Realtime Database configurada: '+firebaseDatabaseUrl);
 if(!firebaseDatabaseUrl)throw Error('Se necesita la URL de Realtime Database.');
 let firebaseCredentialPath=previous.firebaseCredentialPath||'',firebaseCredential=null;
 const mode=(await ask('Credenciales Firebase: archivo, pegar (JSON en una sola línea), adc o conservar',previous.firebaseCredentialPath?'conservar':'archivo')).toLowerCase();
 if(mode==='archivo'){
  firebaseCredentialPath=await ask('Ruta del JSON de la cuenta de servicio',firebaseCredentialPath);
  if(!firebaseCredentialPath)throw Error('Indica el archivo de cuenta de servicio o elige adc.');
  loadServiceAccount(firebaseCredentialPath,root,firebaseProjectId);
 }else if(mode==='pegar'){
  const raw=await secret('Pega el JSON compacto de Firebase Admin (una sola línea)');
  if(!raw)throw Error('No se introdujo ningún JSON de cuenta de servicio.');
  firebaseCredential=parseServiceAccount(raw,firebaseProjectId);
  firebaseCredentialPath='.data/firebase-credentials.json';
 }else if(mode==='adc'){firebaseCredentialPath='';}
 else if(mode==='conservar'){
  if(firebaseCredentialPath)loadServiceAccount(firebaseCredentialPath,root,firebaseProjectId);
 }else throw Error('Elige archivo, pegar, adc o conservar.');
 const autoReconnect=(await ask('¿Reintentar conexión tras una caída temporal? (s/n)',previous.autoReconnect?'s':'n')).toLowerCase()==='s';
 const config={account,connection,friendHost,worldName,version,lanHost,lanPort,lanTransport,serverHost,serverPort,worldSeed,autoReconnect,owner,botAlias,chatAccess:everyone?'mentions':'owner',firebaseProjectId,firebaseCredentialPath,firebaseDatabaseUrl,groqFreePlanConfirmed:free};
 const validated=checkConfig(config);assertSupported(validated.version);config.version=validated.version;if(firebaseCredential)atomicWrite(path.join(root,firebaseCredentialPath),firebaseCredential);atomicWrite(configFile,config);atomicWrite(secretsFile,provider.secrets);
 console.log('Configuración guardada de forma local. Ejecuta npm start para iniciar el bot.');
 return config;
}
if(require.main===module)setup().catch(e=>{console.error('Configuración cancelada: '+e.message);process.exitCode=1;});
module.exports={setup,providerKeys,configureProviders,ensureStartupProviders};
