'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {checkConfig,DEFAULT_FIREBASE_PROJECT,DEFAULT_FIREBASE_URL}=require('../src/config');
const {configureProviders,ensureStartupProviders}=require('../src/setup');
const {readObject,atomicWrite}=require('../src/local-store');
const base={account:'bot',connection:'friend',owner:'Alex'};
const noPrompt=async()=>{throw Error('No debería preguntar');};
const logger={log(){}};
test('Firebase viene preconfigurado y no cambia proyectos de otros usuarios',()=>{
 const config=checkConfig(base);
 assert.equal(config.firebaseProjectId,DEFAULT_FIREBASE_PROJECT);
 assert.equal(config.firebaseDatabaseUrl,DEFAULT_FIREBASE_URL);
 const example=JSON.parse(fs.readFileSync(path.join(__dirname,'../config.example.json'),'utf8'));
 assert.equal(example.firebaseDatabaseUrl,DEFAULT_FIREBASE_URL);
 assert.equal(checkConfig({...base,firebaseProjectId:'otro-proyecto'}).firebaseDatabaseUrl,'');
 assert.equal(checkConfig({...base,firebaseProjectId:'otro-proyecto',firebaseDatabaseUrl:'https://otro-proyecto-default-rtdb.firebaseio.com/'}).firebaseDatabaseUrl,'https://otro-proyecto-default-rtdb.firebaseio.com/');
});
test('inicio solicita Groq faltante y guarda clave sin perder la configuración ni OpenRouter',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mfp-test-config-'));
 try{
  const configFile=path.join(dir,'config.local.json'),secretsFile=path.join(dir,'.data/secrets.json');
  atomicWrite(configFile,{...base,version:'26.52',groqFreePlanConfirmed:false});
  atomicWrite(secretsFile,{openrouter:'router-prueba'});
  let questions=0,prompts=0;
  const opts={configFile,secretsFile,interactive:true,env:{},logger,askInput:async()=>{questions++;return 'sí';},secretInput:async()=>{prompts++;return 'clave-simulada';}};
  const result=await ensureStartupProviders(checkConfig(readObject(configFile)),opts);
  assert.equal(questions,1);assert.equal(prompts,1);
  assert.deepEqual(result.keys,{groq:'clave-simulada',openrouter:'router-prueba'});
  assert.equal(readObject(configFile).version,'26.52');
  assert.equal(readObject(configFile).groqFreePlanConfirmed,true);
  assert.equal(readObject(secretsFile).groq,'clave-simulada');
  if(process.platform!=='win32')assert.equal(fs.statSync(secretsFile).mode&0o777,0o600);
  await ensureStartupProviders(checkConfig(readObject(configFile)),{...opts,askInput:noPrompt,secretInput:noPrompt});
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('hosting no interactivo usa variables privadas y no bloquea por preguntas',async()=>{
 const result=await configureProviders({config:{groqFreePlanConfirmed:true},secrets:{groq:'local'},env:{GROQ_API_KEY:'env-prueba'},interactive:false,askInput:noPrompt,secretInput:noPrompt});
 assert.equal(result.keys.groq,'env-prueba');assert.equal(result.secrets.groq,'local');
});
test('sin confirmación del plan no se pide clave Groq ni se activa el proveedor',async()=>{
 const result=await configureProviders({config:{},secrets:{},env:{},interactive:true,askInput:async()=>'n',secretInput:noPrompt,logger});
 assert.equal(result.free,false);assert.equal(result.keys.groq,'');
});
test('setup pide las claves y conserva las existentes si se deja vacío',async()=>{
 let prompts=0;
 const result=await configureProviders({config:{groqFreePlanConfirmed:true},secrets:{groq:'primera',openrouter:'segunda'},env:{},interactive:true,edit:true,askInput:async()=>'s',secretInput:async()=>{prompts++;return '';},logger});
 assert.equal(prompts,2);assert.deepEqual(result.keys,{groq:'primera',openrouter:'segunda'});
});

test('configuración nueva utiliza cuenta interna sin preguntar y nombre Nexus fijo',()=>{
 assert.equal(checkConfig({connection:'friend'}).account,'nexus-bot');
 assert.equal(checkConfig({...base,botAlias:'Otro'}).botAlias,'Nexus');
 assert.equal(checkConfig({...base,account:'sesion-anterior'}).account,'sesion-anterior');
});
test('menú de conexión acepta números y nombres, vuelve a preguntar ante error',async()=>{
 const {normalizeConnection,chooseConnection}=require('../src/setup');
 for(const [input,expected] of [['1','friend'],['multijugador','friend'],['2','server'],['servidor Bedrock','server'],['3','lan'],['LAN','lan']])assert.equal(normalizeConnection(input),expected);
 const values=['4','2'];const messages=[];
 assert.equal(await chooseConnection('lan',async(_question,old)=>{assert.equal(old,'3');return values.shift();},{log:text=>messages.push(text)}),'server');
 assert.match(messages[0],/Friend.*multijugador/);assert.match(messages[1],/no válida/);
});

test('detecta JSON descargado del proyecto correcto sin pedir rutas y copia credenciales',async()=>{
 const {credentialCandidates,firebaseSetup}=require('../src/setup');
 const {generateKeyPairSync}=require('node:crypto');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mfp-download-'));
 try{
  const downloads=path.join(dir,'Downloads');fs.mkdirSync(downloads);
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
  const credential={type:'service_account',project_id:DEFAULT_FIREBASE_PROJECT,client_email:'bot@example.invalid',private_key:privateKey};
  fs.writeFileSync(path.join(downloads,DEFAULT_FIREBASE_PROJECT+'-firebase-adminsdk-demo.json'),JSON.stringify(credential));
  fs.writeFileSync(path.join(downloads,'service-account.json'),JSON.stringify({...credential,project_id:'otro-proyecto'}));
  fs.writeFileSync(path.join(downloads,'otra-cosa.json'),JSON.stringify(credential));
  const found=credentialCandidates(DEFAULT_FIREBASE_PROJECT,{home:dir,base:dir,env:{}});
  assert.equal(found.length,1);
  const result=await firebaseSetup({previous:{},projectId:DEFAULT_FIREBASE_PROJECT,base:dir,env:{},android:false,discover:()=>found,askInput:async()=> '1',secretInput:noPrompt,logger});
  assert.equal(result.path,'.data/firebase-credentials.json');
  assert.equal(result.credential.project_id,DEFAULT_FIREBASE_PROJECT);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('permiso de Termux y reintento del archivo no obligan a repetir todo el asistente',async()=>{
 const {firebaseSetup}=require('../src/setup');
 const credential={type:'service_account',project_id:DEFAULT_FIREBASE_PROJECT};
 let tries=0,grants=0;
 const result=await firebaseSetup({previous:{},projectId:DEFAULT_FIREBASE_PROJECT,base:'/no-such-mfp',env:{},android:true,discover:()=>++tries===1?[]:[{name:'archivo.json',credential}],askInput:async()=> '1',grantStorage:()=>{grants++;return {status:0};},logger});
 assert.equal(grants,1);assert.equal(result.credential,credential);
});
