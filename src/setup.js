'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {Writable}=require('node:stream');
const readline=require('node:readline/promises');
const {root,checkConfig,DEFAULT_FIREBASE_PROJECT,defaultFirebaseUrl}=require('./config');
const {DEFAULT_VERSION,assertSupported}=require('./versions');
const {authenticateMicrosoft}=require('./microsoft');
const {readObject,atomicWrite}=require('./local-store');
const {parseServiceAccount,loadServiceAccount}=require('./credentials');
async function ask(label,old=''){
 const io=readline.createInterface({input:process.stdin,output:process.stdout});
 try{const raw=(await io.question(label+(old?' ['+old+']':'')+': ')).trim();return raw||old;}
 finally{io.close();}
}
async function secret(label){
 // Readline admite pegar y editar; mostramos asteriscos sin imprimir la clave.
 const prefix=label+' (escribe o pega; Enter para conservar/omitir): ';
 process.stdout.write(prefix);
 const sink=new Writable({write(_chunk,_enc,done){done();}});
 const io=readline.createInterface({input:process.stdin,output:sink,terminal:true,historySize:0});
 const feedback=chunk=>{
  if(String(chunk).includes('\n')||String(chunk).includes('\r'))return;
  const count=io.line.length;
  process.stdout.write('\r'+prefix+'*'.repeat(Math.min(count,32))+(count>32?' ('+count+' caracteres)':'')+'\x1b[K');
 };
 process.stdin.on('data',feedback);
 try{return (await io.question('')).trim();}finally{
  process.stdin.off('data',feedback);io.close();process.stdout.write('\n');
 }
}
async function pasteFirebaseJson(label){
 process.stdout.write(label+'\nPega el contenido del JSON directamente (una o varias líneas) y pulsa Enter. No se mostrará la clave. Escribe cancelar para salir.\n');
 const sink=new Writable({write(_chunk,_enc,done){done();}});
 const io=require('node:readline').createInterface({input:process.stdin,output:sink,terminal:true,historySize:0});
 return new Promise((resolve,reject)=>{
  let raw='',done=false;
  const finish=(error,value)=>{
   if(done)return;done=true;io.close();
   process.stdout.write('\n');
   if(error)reject(error);else resolve(value);
  };
  io.on('line',line=>{
   if(line.trim().toLowerCase()==='cancelar')return finish(Error('Importación cancelada.'));
   raw+=line+'\n';
   if(raw.trim()&&!raw.trimStart().startsWith('{'))return finish(Error('Pega el contenido del JSON, que debe comenzar con {, no una ruta ni el nombre del archivo.'));
   if(raw.length>65536)return finish(Error('El JSON supera el tamaño esperado.'));
   try{JSON.parse(raw);return finish(null,raw);}catch{}
   if(raw.trim().endsWith('}'))return finish(Error('El JSON no es válido. Copia el contenido completo e inténtalo nuevamente.'));
   process.stdout.write('Recibidos '+raw.length+' caracteres; continúa pegando o escribe cancelar.\n');
  });
  io.on('SIGINT',()=>finish(Error('Importación cancelada.')));
  io.on('close',()=>finish(Error('Importación interrumpida.')));
 });
}
async function firebaseSetup({previous,projectId,base=root,env=process.env,secretInput=pasteFirebaseJson,logger=console}){
 const local='.data/firebase-credentials.json';
 const current=previous.firebaseCredentialPath||local;
 try{
  const credential=loadServiceAccount(current,base,projectId);
  logger.log('Firebase: credenciales guardadas; no tienes que pegarlas otra vez.');
  return {path:local,credential};
 }catch{}
 if(env.GOOGLE_APPLICATION_CREDENTIALS){
  const credential=loadServiceAccount(env.GOOGLE_APPLICATION_CREDENTIALS,base,projectId);
  logger.log('Firebase: credenciales privadas del entorno encontradas.');
  return {path:local,credential};
 }
 logger.log('Firebase: abre el JSON de la cuenta de servicio de '+projectId+' y copia TODO su contenido. No copies el nombre del archivo ni escribas una ruta.');
 for(;;){
  let raw;
  try{raw=await secretInput('Pega aquí el texto JSON de Firebase');}
  catch(error){if(/cancelada|interrumpida/i.test(error.message))throw Error('Firebase pendiente. Vuelve a iniciar cuando tengas el texto JSON. Tu clave Groq se conserva.');logger.log(error.message);continue;}
  try{return {path:local,credential:parseServiceAccount(raw,projectId)};}
  catch(error){logger.log(error.message+' Intenta pegar el JSON completo de nuevo, o escribe cancelar.');}
 }
}
function providerKeys(local,env=process.env){
 const key=value=>typeof value==='string'?value.trim():'';
 return {groq:key(env.GROQ_API_KEY)||key(local.groq),openrouter:key(env.OPENROUTER_API_KEY)||key(local.openrouter)};
}
async function configureProviders({config,secrets,env=process.env,askInput=ask,secretInput=secret,interactive=process.stdin.isTTY,edit=false,logger=console}){
 const next={...secrets};let free=config.groqFreePlanConfirmed===true||(!Object.hasOwn(config,'groqFreePlanConfirmed')&&(secrets.groqFreePlanConfirmed===true||typeof secrets.groq==='string'&&!!secrets.groq.trim()&&!Object.hasOwn(secrets,'groqFreePlanConfirmed')));
 if(!interactive)return {keys:providerKeys(next,env),secrets:next,free};
 const keys=providerKeys(next,env);
 // En el arranque normal no se repite el asistente: solo se piden datos de Groq que falten.
 if(!keys.groq){
  logger.log('Groq: usa únicamente una clave del plan gratuito. Si ingresas una clave, confirmas que pertenece al plan Free. No se puede detectar facturación mediante la API.');
  const raw=(await secretInput('Clave API de Groq (principal)')).trim();
  if(raw){if(/\s/.test(raw)||raw.length>512)throw Error('La clave Groq tiene un formato inválido.');next.groq=raw;next.groqFreePlanConfirmed=true;free=true;}
 }else if(free)logger.log('Groq: clave guardada; no se vuelve a pedir.');
 else logger.log('Groq: clave guardada sin confirmación del plan gratuito. Se conserva desactivada hasta confirmar el plan en la configuración privada.');
 if(edit&&!keys.openrouter&&!next.openrouterPrompted){
  const raw=(await secretInput('OpenRouter — respaldo gratuito opcional (Enter para omitir)')).trim();
  if(raw){if(/\s/.test(raw)||raw.length>512)throw Error('La clave OpenRouter tiene un formato inválido.');next.openrouter=raw;}
  next.openrouterPrompted=true;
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
function normalizeConnection(value){
 const v=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 if(['1','friend','multijugador','amigos'].includes(v))return 'friend';
 if(['2','server','servidor','servidor bedrock'].includes(v))return 'server';
 return null;
}
async function chooseConnection(previous='friend',askInput=ask,logger=console){
 const old=normalizeConnection(previous)||'friend';
 const index={friend:'1',server:'2'}[old];
 logger.log('Paso 2 — ¿Dónde jugará Nexus?\n  1. Mundo multijugador (Friend)\n  2. Servidor Bedrock (Server)');
 for(;;){
  const value=normalizeConnection(await askInput('Escribe 1 o 2 y pulsa Enter',index));
  if(value)return value;
  logger.log('Opción no válida. Elige 1 o 2.');
 }
}
async function selectDestination(previous={},askInput=ask,logger=console){
 const connection=await chooseConnection(previous.connection,askInput,logger);
 let serverHost='',serverPort=19132;
 if(connection==='server'){
  const previousHost=/^(?:www\.)?aternos\.me$/i.test(previous.serverHost||'')?'':previous.serverHost||'';
  serverHost=await askInput('IP o dominio COMPLETO de tu servidor Bedrock (ej. nombre.aternos.me)',previousHost);
  while(/^(?:www\.)?aternos\.me$/i.test(String(serverHost).trim())){
   logger.warn('Falta el nombre de tu servidor, copia la dirección completa de Aternos.');
   serverHost=await askInput('Dirección completa del servidor Bedrock','');
  }
  serverPort=Number(await askInput('Puerto Bedrock exacto que muestra el servidor',String(previous.serverPort||19132)));
 }
 const version=await askInput('Versión de Minecraft Bedrock (ej. 26.52)',previous.version||DEFAULT_VERSION);
 // Friend descubre las partidas de la cuenta vinculada y permite elegir una después.
 const result={connection,serverHost,serverPort,version,chatAccess:'mentions',friendHost:'',worldName:'',lanHost:'',lanPort:19132,lanTransport:'nethernet',worldSeed:connection==='friend'?(previous.worldSeed||''):'',autoReconnect:connection==='server'&&previous.autoReconnect===true};
 const validated=checkConfig({...previous,...result});assertSupported(validated.version);
 return {...result,version:validated.version};
}
async function setup({authflow,launching=false}={}){
 if(!process.stdin.isTTY)throw Error('Ejecuta npm run setup en una terminal interactiva.');
 const configFile=path.join(root,'config.local.json'),secretsFile=path.join(root,'.data','secrets.json');
 const previous=readObject(configFile);
 console.log('\nMINECRAFT FRIEND PLAYER — configuración local\n');
 console.log('La cuenta de Microsoft se vincula mediante el flujo oficial, nunca con contraseña aquí.');
 const account=previous.account||'nexus-bot';
 if(!authflow)authflow=await authenticateMicrosoft({account});
 const destination=await selectDestination(previous);
 const owner=previous.owner||await ask('Tu gamertag de Minecraft (propietario de los comandos; no el del bot)');
 if(!owner)throw Error('Se necesita tu gamertag para seleccionar quién puede usar comandos de propietario.');
 const botAlias='Nexus';
 console.log('Nombre del asistente: Nexus. En Minecraft, escribe Nexus seguido de tu mensaje para hablarle.');
 console.log('Chat: todos los jugadores pueden invocar Nexus; las acciones de propietario siguen protegidas.');
 console.log('Los mensajes dirigidos al bot pueden enviarse a Groq/OpenRouter y guardar el contexto en tu Firestore privado. No se guarda el chat general. Usa tu cuenta del plan gratuito; no introduzcas claves de cuentas de pago.');
 const secrets=readObject(secretsFile);
 const provider=await configureProviders({config:previous,secrets,edit:true});
 const free=provider.free;
 // El proyecto público y su URL no son credenciales. Se conservan proyectos personalizados existentes.
 if(JSON.stringify(provider.secrets)!==JSON.stringify(secrets))atomicWrite(secretsFile,provider.secrets);
 const firebaseProjectId=previous.firebaseProjectId||DEFAULT_FIREBASE_PROJECT;
 const firebaseDatabaseUrl=previous.firebaseDatabaseUrl||defaultFirebaseUrl(firebaseProjectId);
 if(!firebaseDatabaseUrl)throw Error('El proyecto Firebase personalizado necesita su URL en config.local.json.');
 console.log('Firebase configurado: '+firebaseProjectId+' (Firestore y Realtime Database).');
 const firebase=await firebaseSetup({previous,projectId:firebaseProjectId});
 const firebaseCredentialPath=firebase.path,firebaseCredential=firebase.credential;
 const config={account,...destination,owner,botAlias,chatAccess:'mentions',firebaseProjectId,firebaseCredentialPath,firebaseDatabaseUrl,groqFreePlanConfirmed:free};
 const validated=checkConfig(config);assertSupported(validated.version);config.version=validated.version;if(firebaseCredential)atomicWrite(path.join(root,firebaseCredentialPath),firebaseCredential);atomicWrite(configFile,config);atomicWrite(secretsFile,provider.secrets);
 console.log(launching?'Configuración guardada. Continuando el inicio de Nexus.':'Configuración guardada. Ejecuta node start.js para iniciar Nexus.');
 return config;
}
if(require.main===module)setup().catch(e=>{console.error('Configuración cancelada: '+e.message);process.exitCode=1;});
module.exports={setup,providerKeys,configureProviders,ensureStartupProviders,normalizeConnection,chooseConnection,selectDestination,secret,pasteFirebaseJson,firebaseSetup};
