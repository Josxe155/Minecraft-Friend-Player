'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');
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
 process.stdout.write(label+'\nPega el JSON completo, incluso si tiene varias líneas, y pulsa Enter. No se mostrará la clave.\n');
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
   if(raw.length>65536)return finish(Error('El JSON supera el tamaño esperado.'));
   try{JSON.parse(raw);return finish(null,raw);}catch{}
   if(raw.trim().endsWith('}'))return finish(Error('El JSON no es válido. Copia el contenido completo e inténtalo nuevamente.'));
   process.stdout.write('Recibidos '+raw.length+' caracteres; continúa pegando o escribe cancelar.\n');
  });
  io.on('SIGINT',()=>finish(Error('Importación cancelada.')));
  io.on('close',()=>finish(Error('Importación interrumpida.')));
 });
}
function credentialCandidates(projectId,{home=os.homedir(),base=root,env=process.env}={}){
 const dirs=[path.join(home,'storage','downloads'),path.join(home,'Downloads'),path.join(home,'Descargas'),base,path.join(base,'.data')];
 if(env.OneDrive)dirs.push(path.join(env.OneDrive,'Downloads'));
 const names=new Set(['firebase-credentials.json','firebase-admin.json','service-account.json']);
 const exact=new RegExp('^'+projectId.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&')+'-firebase-adminsdk-.*\\.json$','i');
 const found=[],seen=new Set();
 for(const dir of dirs){
  let entries;try{entries=fs.readdirSync(dir,{withFileTypes:true});}catch{continue;}
  for(const entry of entries){
   if(!entry.isFile()||(!names.has(entry.name.toLowerCase())&&!exact.test(entry.name)))continue;
   const file=path.join(dir,entry.name);
   let real;try{real=fs.realpathSync(file);if(fs.statSync(real).size>65536)continue;}catch{continue;}
   if(seen.has(real))continue;seen.add(real);
   try{const credential=loadServiceAccount(real,base,projectId);found.push({file,credential,name:entry.name});}catch{}
  }
 }
 return found;
}
async function firebaseSetup({previous,projectId,base=root,env=process.env,askInput=ask,secretInput=pasteFirebaseJson,logger=console,discover=credentialCandidates,grantStorage=()=>spawnSync('termux-setup-storage',[],{stdio:'inherit'}),android=process.platform==='android'||!!process.env.TERMUX_VERSION}){
 const local='.data/firebase-credentials.json';
 const current=previous.firebaseCredentialPath||local;
 try{
  const credential=loadServiceAccount(current,base,projectId);
  logger.log('Firebase: credenciales privadas encontradas; se conservarán.');
  return {path:local,credential};
 }catch{}
 if(env.GOOGLE_APPLICATION_CREDENTIALS){
  const credential=loadServiceAccount(env.GOOGLE_APPLICATION_CREDENTIALS,base,projectId);
  logger.log('Firebase: credenciales del entorno encontradas.');
  return {path:local,credential};
 }
 logger.log('Firebase: descarga la clave JSON de una cuenta de servicio del proyecto '+projectId+' en Descargas. No tienes que escribir ninguna ruta.');
 for(;;){
  const files=discover(projectId,{base,env});
  if(files.length){
   logger.log('Archivos de Firebase encontrados:');
   files.forEach((f,i)=>logger.log('  '+(i+1)+'. '+f.name.replace(/[\x00-\x1f\x7f]/g,'?')));
   const choice=await askInput('Elige el número del archivo (Enter usa el primero)','1');
   if(/^\d+$/.test(choice)&&files[Number(choice)-1])return {path:local,credential:files[Number(choice)-1].credential};
   logger.log('Selecciona un número de la lista.');
   continue;
  }
  logger.log('No se encontró un JSON válido del proyecto en Descargas.');
  if(android)logger.log('  1. Dar permiso de almacenamiento a Termux y volver a buscar');
  else logger.log('  1. Volver a buscar en Descargas');
  logger.log('  2. Pegar el JSON completo (una o varias líneas, entrada oculta)\n  3. Usar credenciales de Google ya configuradas (ADC)\n  4. Salir y continuar después');
  const option=await askInput('Elige una opción','1');
  if(option==='1'){
   if(android){const result=grantStorage();if(result?.error)logger.log('No se pudo abrir el permiso; ejecuta termux-setup-storage y acepta el acceso.');}
   continue;
  }
  if(option==='2'){
   try{return {path:local,credential:parseServiceAccount(await secretInput('Pega el JSON de la cuenta de servicio'),projectId)};}catch(error){logger.log(error.message);continue;}
  }
  if(option==='3')return {path:'',credential:null};
  if(option==='4')throw Error('Firebase pendiente. Descarga el JSON y vuelve a iniciar el asistente. Tu clave Groq ya se conserva.');
  logger.log('Opción no válida.');
 }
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
function normalizeConnection(value){
 const v=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 if(['1','friend','multijugador','amigos'].includes(v))return 'friend';
 if(['2','server','servidor','servidor bedrock'].includes(v))return 'server';
 if(['3','lan','red local'].includes(v))return 'lan';
 return null;
}
async function chooseConnection(previous='friend',askInput=ask,logger=console){
 const old=normalizeConnection(previous)||'friend';
 const index={friend:'1',server:'2',lan:'3'}[old];
 logger.log('¿Dónde jugará Nexus?\n  1. Friend — multijugador (mundo de un amigo en Xbox)\n  2. Server — servidor Minecraft Bedrock (IP y puerto)\n  3. LAN — mundo local, en el mismo dispositivo o red');
 for(;;){
  const value=normalizeConnection(await askInput('Escribe 1, 2 o 3 y pulsa Enter',index));
  if(value)return value;
  logger.log('Opción no válida. Elige 1, 2 o 3.');
 }
}
async function setup(){
 if(!process.stdin.isTTY)throw Error('Ejecuta npm run setup en una terminal interactiva.');
 const configFile=path.join(root,'config.local.json'),secretsFile=path.join(root,'.data','secrets.json');
 const previous=readObject(configFile);
 console.log('\nMINECRAFT FRIEND PLAYER — configuración local\n');
 console.log('La cuenta de Microsoft se vincula mediante el flujo oficial, nunca con contraseña aquí.');
 const connection=await chooseConnection(previous.connection);
 // Conserva el identificador antiguo para no perder la sesión Microsoft. En una instalación nueva no se pregunta.
 const account=previous.account||'nexus-bot';
 const owner=await ask('Tu gamertag de Minecraft (el nombre de TU jugador, no el del bot)',previous.owner||'');
 if(!owner)throw Error('Se necesita tu gamertag para seleccionar quién puede hablar con el bot.');
 const botAlias='Nexus';
 console.log('Nombre del asistente: Nexus. En Minecraft, escribe @Nexus para hablarle.');
 let friendHost='',worldName='',lanHost='',lanPort=19132,lanTransport='nethernet',serverHost='',serverPort=19132;
 if(connection==='friend'){
  friendHost=await ask('¿Quién abrió el mundo? Escribe su gamertag (si eres tú, pulsa Enter)',previous.friendHost||owner);
  worldName=await ask('Nombre del mundo (puedes dejarlo vacío para elegir al conectarte)',previous.worldName||'');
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
 // El proyecto público y su URL no son credenciales. Se conservan proyectos personalizados existentes.
 if(JSON.stringify(provider.secrets)!==JSON.stringify(secrets))atomicWrite(secretsFile,provider.secrets);
 const firebaseProjectId=previous.firebaseProjectId||DEFAULT_FIREBASE_PROJECT;
 const firebaseDatabaseUrl=previous.firebaseDatabaseUrl||defaultFirebaseUrl(firebaseProjectId);
 if(!firebaseDatabaseUrl)throw Error('El proyecto Firebase personalizado necesita su URL en config.local.json.');
 console.log('Firebase configurado: '+firebaseProjectId+' (Firestore y Realtime Database).');
 const firebase=await firebaseSetup({previous,projectId:firebaseProjectId});
 const firebaseCredentialPath=firebase.path,firebaseCredential=firebase.credential;
 const autoReconnect=(await ask('¿Reintentar conexión tras una caída temporal? (s/n)',previous.autoReconnect?'s':'n')).toLowerCase()==='s';
 const config={account,connection,friendHost,worldName,version,lanHost,lanPort,lanTransport,serverHost,serverPort,worldSeed,autoReconnect,owner,botAlias,chatAccess:everyone?'mentions':'owner',firebaseProjectId,firebaseCredentialPath,firebaseDatabaseUrl,groqFreePlanConfirmed:free};
 const validated=checkConfig(config);assertSupported(validated.version);config.version=validated.version;if(firebaseCredential)atomicWrite(path.join(root,firebaseCredentialPath),firebaseCredential);atomicWrite(configFile,config);atomicWrite(secretsFile,provider.secrets);
 console.log('Configuración guardada de forma local. Ejecuta npm start para iniciar el bot.');
 return config;
}
if(require.main===module)setup().catch(e=>{console.error('Configuración cancelada: '+e.message);process.exitCode=1;});
module.exports={setup,providerKeys,configureProviders,ensureStartupProviders,normalizeConnection,chooseConnection,secret,pasteFirebaseJson,credentialCandidates,firebaseSetup};
