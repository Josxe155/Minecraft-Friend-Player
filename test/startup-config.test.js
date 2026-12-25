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

test('importación directa de JSON de Firebase sin preguntas de archivo ni rutas',async()=>{
 const {firebaseSetup}=require('../src/setup');
 const {generateKeyPairSync}=require('node:crypto');
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const credential={type:'service_account',project_id:DEFAULT_FIREBASE_PROJECT,client_email:'bot@example.invalid',private_key:privateKey};
 for(const text of [JSON.stringify(credential),JSON.stringify(credential,null,2)]){
  let attempts=0;
  const result=await firebaseSetup({previous:{},projectId:DEFAULT_FIREBASE_PROJECT,base:'/no-such-mfp',env:{},secretInput:async()=>++attempts===1?'incorrecto':text,logger});
  assert.equal(attempts,2);
  assert.equal(result.path,'.data/firebase-credentials.json');
  assert.deepEqual(result.credential,credential);
 }
});
test('código Microsoft oficial de la cuenta existente se muestra localmente en español',()=>{
 const {showMicrosoftCode}=require('../src/bot');const lines=[];
 const log={info:x=>lines.push(x),warn:x=>lines.push(x)};
 showMicrosoftCode({user_code:'TEST-1234',verification_uri:'https://www.microsoft.com/link'},log);
 assert.match(lines[0],/https:\/\/www\.microsoft\.com\/link.*TEST-1234/);
 assert.match(lines[1],/cuenta Microsoft del bot que ya tiene Minecraft/);
 lines.length=0;
 showMicrosoftCode({user_code:'TEST-1234',verification_uri:'https://example.invalid/phishing'},log);
 assert.doesNotMatch(lines.join(' '),/example.invalid/);
});
