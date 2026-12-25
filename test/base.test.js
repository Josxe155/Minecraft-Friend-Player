'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {checkConfig}=require('../src/config');
const {selectWorld}=require('../src/world-selector');
const {LifeState}=require('../src/life');
const {BedrockBot,optionsFor}=require('../src/bot');
const config=checkConfig({account:'bot-test',connection:'friend',friendHost:'Amigo',worldName:'Mundo',version:'1.26.70'});
const a={customProperties:{hostName:'Amigo',worldName:'Mundo',version:'1.26.70'}},b={customProperties:{hostName:'Otro',worldName:'Mundo',version:'1.26.70'}};
test('solo mundo exacto o selección humana; no se conecta a otro mundo si falta',async()=>{
 assert.equal(await selectWorld([b,a],config),a);
 await assert.rejects(selectWorld([b],config),/no está disponible/);
 await assert.rejects(selectWorld([b,a]),/confirmación/);
 assert.equal(await selectWorld([b,a],{choose:async()=>1}),a);
});
test('conexión autenticada a mundo de amigo mediante Nethernet, sin cuenta ni tokens en código',async()=>{
 const o=optionsFor(config);
 assert.equal(o.offline,false);assert.equal(o.raknetBackend,'jsp-raknet');assert.equal(o.nethernet.webrtcBackend,'werift');
 assert.equal(await o.world.pickSession([a,b]),a);
 assert.throws(()=>checkConfig({account:'bot',connection:'server'}));
 assert.throws(()=>checkConfig({account:'bot',connection:'friend',autoReconnect:true}));
});
test('estado de vida usa únicamente datos del jugador propio',()=>{
 const life=new LifeState();life.apply('start_game',{runtime_entity_id:1n,player_position:{x:1,y:2,z:3}});life.apply('spawn');
 life.apply('update_attributes',{runtime_entity_id:2n,attributes:[{name:'minecraft:health',current:1}]});
 assert.equal(life.health,null);
 life.apply('update_attributes',{runtime_entity_id:1n,attributes:[{name:'minecraft:health',current:5},{name:'minecraft:player.hunger',current:10}]});
 assert.equal(life.health,5);assert.match(life.objective(),/seguridad/);
 life.apply('move_player',{runtime_id:2n,position:{x:9,y:9,z:9}});
 assert.deepEqual(life.position,{x:1,y:2,z:3});
});
test('ciclo de conexión de prueba sin iniciar sesión ni descargar mundo',()=>{
 let options,closed=0;const client=new EventEmitter();client.close=()=>{closed++;};
 const bot=new BedrockBot(config,{createClient:o=>{options=o;return client;},logger:{info(){},warn(){}}});
 let spawned=0;bot.on('spawn',()=>spawned++);bot.start();assert.ok(options.world);
 client.emit('start_game',{runtime_entity_id:1n,player_position:{x:1,y:2,z:3}});client.emit('spawn');
 assert.equal(spawned,1);assert.equal(bot.status().spawned,true);
 bot.stop();assert.equal(closed,1);client.emit('spawn');assert.equal(spawned,1);assert.equal(bot.status().connected,false);
});
test('Firebase guarda conversaciones separadas de jugador y mundo y expira contexto antiguo',async()=>{
 const {createFirestoreMemory}=require('../src/firebase-memory');
 const rows=new Map();let t=Date.now();
 const snap=id=>({exists:rows.has(id),data:()=>rows.get(id)});
 const db={collection:name=>{assert.equal(name,'mfp_conversations');return {doc:id=>({id,get:async()=>snap(id)})}},runTransaction:async fn=>fn({get:async r=>snap(r.id),set:(r,v)=>rows.set(r.id,v)})};
 const mem=createFirestoreMemory(db,{now:()=>t});
 await mem.append('mundo A','Alex',[{role:'user',content:'Hola'}]);
 await mem.append('mundo A','Alex',[{role:'assistant',content:'Hola amigo'}]);
 await mem.append('mundo B','Alex',[{role:'user',content:'Otro mundo'}]);
 assert.deepEqual((await mem.read('mundo A','Alex')).map(x=>x.content),['Hola','Hola amigo']);
 assert.deepEqual(await mem.read('mundo A','OtraPersona'),[]);
 assert.equal((await mem.read('mundo B','Alex'))[0].content,'Otro mundo');
 t+=8*86400_000;assert.deepEqual(await mem.read('mundo A','Alex'),[]);
});
test('Realtime Database reserva cuota por transacción sin enviar contenido',async()=>{
 const {createRealtimeQuota}=require('../src/firebase-memory');let t=Date.now();const rows=new Map();
 const db={ref:path=>({transaction:async f=>{const v=f(rows.get(path));if(v===undefined)return {committed:false};rows.set(path,v);return {committed:true};}})};
 const q=createRealtimeQuota(db,'Alex',{now:()=>t});
 for(let i=0;i<8;i++)assert.equal(await q.reserve('groq'),true);
 assert.equal(await q.reserve('groq'),false);
 assert.equal(await q.reserve('openrouter'),true);
 t+=61000;assert.equal(await q.reserve('groq'),true);
 assert.ok([...rows.values()].every(x=>x.every(Number.isFinite)));
});
test('Groq primero, respaldo solo openrouter/free; no intenta Groq sin confirmar plan gratis',async()=>{
 const {createAI}=require('../src/ai');const requests=[];
 const mock=async(url,options)=>{let body=JSON.parse(options.body);requests.push({url,model:body.model});return url.includes('groq.com')?{ok:false}:{ok:true,json:async()=>({choices:[{message:{content:'Hola, amigo'}}]})};};
 const config={keys:{groq:'prueba',openrouter:'prueba'},quota:{reserve:async()=>true},fetchImpl:mock,logger:{warn(){}}};
 const ai=createAI({...config,groqFreePlanConfirmed:true});
 assert.deepEqual(await ai.complete([{role:'user',content:'hola'}]),{provider:'openrouter',answer:'Hola, amigo'});
 assert.deepEqual(requests.map(x=>x.model),['openai/gpt-oss-20b','openrouter/free']);
 requests.length=0;await createAI(config).complete([{role:'user',content:'hola'}]);assert.deepEqual(requests.map(x=>x.model),['openrouter/free']);
 requests.length=0;await createAI({...config,quota:{reserve:async()=>false}}).complete([]);assert.equal(requests.length,0);
});
test('paquete real de texto Bedrock se serializa en cuatro versiones, sin comandos ni ecos',()=>{
 const {addressed,textPacket}=require('../src/game-chat');
 const {createSerializer}=require('bedrock-protocol/src/transforms/serializer');
 const cfg={owner:'Alex',chatAccess:'owner',botAlias:'Friend'};
 assert.deepEqual(addressed({type:'chat',source_name:'Alex',message:'@Friend hola'},cfg,'Bot Xbox'),{sender:'alex',text:'hola'});
 assert.equal(addressed({type:'chat',source_name:'Bot Xbox',message:'@Friend hola'},cfg,'Bot Xbox'),null);
 assert.equal(addressed({type:'chat',source_name:'OtraPersona',message:'@Friend hola'},cfg,'Bot Xbox'),null);
 assert.equal(addressed({type:'chat',source_name:'Alex',message:'hola general'},cfg,'Bot Xbox'),null);
 for(const version of ['1.21.80','1.26.51','1.26.60','1.26.70']){
   const packet=textPacket({options:{version},username:'Bot Xbox'},'/op Alex');
   assert.equal(packet.type,'chat');assert.ok(!packet.message.startsWith('/'));
   assert.ok(createSerializer(version).createPacketBuffer({name:'text',params:packet}).length>0);
 }
});
test('Realtime registra salud sin datos del chat, credenciales o nombre real',async()=>{
 const {attachRealtimeStatus}=require('../src/firebase-memory');const rows=[];
 const bot=new EventEmitter();bot.status=()=>({connected:true,spawned:true,health:20,hunger:18,position:{x:1,y:2,z:3}});
 const health=attachRealtimeStatus(bot,{ref:path=>({set:async value=>rows.push({path,value})})},{owner:'Alex',account:'bot'},{now:()=>10});
 await health.report();await health.close();
 assert.deepEqual(rows[0].value,{connected:true,spawned:true,updatedAt:10,health:20,hunger:18});
 assert.doesNotMatch(rows[0].path,/Alex|bot/);
});

test('selector 26.52 por defecto, hotfix y versión nueva sin confundir mundos',async()=>{
 const {normalizeVersion,protocolVersionFor,compatibleVersion,assertSupported,askVersion}=require('../src/versions');
 assert.equal(checkConfig({account:'bot',connection:'friend'}).version,'1.26.52');
 assert.equal(normalizeVersion('26.60'),'1.26.60');
 assert.equal(protocolVersionFor('26.52'),'1.26.51');
 assert.equal(assertSupported('26.52'),'1.26.51');
 assert.equal(assertSupported('26.60'),'1.26.60');
 assert.throws(()=>assertSupported('26.99'),/no admitida/);
 assert.equal(compatibleVersion('26.52','1.26.52.3'),true);
 assert.equal(compatibleVersion('26.52','26.60'),false);
 assert.equal(await askVersion('26.52',{enabled:false}),'1.26.52');
 const world={customProperties:{hostName:'Amigo',worldName:'Mundo',version:'26.52'}};
 const cfg=checkConfig({account:'bot',connection:'friend',friendHost:'Amigo',worldName:'Mundo',version:'26.52'});
 const opts=optionsFor(cfg);
 assert.equal(opts.version,'1.26.51');assert.equal(await opts.world.pickSession([world]),world);
 await assert.rejects(selectWorld([world],{...cfg,version:'26.60'}),/no coincide con la versión/);
});

test('el selector pregunta y conserva o cambia versión sin tocar otras opciones',async()=>{
 const {PassThrough}=require('node:stream');
 const {askVersion}=require('../src/versions');
 const run=async answers=>{
  const input=new PassThrough(),output=new PassThrough();
  let seen='',answered=0;
  output.on('data',chunk=>{
   seen+=chunk.toString();
   if(answered===0&&seen.includes('¿Quieres cambiar')){answered++;setImmediate(()=>input.write(answers[0]+'\n'));}
   else if(answered===1&&answers.length>1&&seen.includes('Introduce la versión')){answered++;setImmediate(()=>input.write(answers[1]+'\n'));}
  });
  try{return await askVersion('26.52',{input,output,enabled:true,timeoutMs:2000});}finally{input.end();output.end();}
 };
 assert.equal(await run(['n']),'1.26.52');
 assert.equal(await run(['sí','26.60']),'1.26.60');
 assert.equal(await run(['s','26.99']),'1.26.52');
});

test('credenciales Firebase pegadas o por archivo: validación local sin revelar claves',()=>{
 const {generateKeyPairSync}=require('node:crypto');
 const {parseServiceAccount}=require('../src/credentials');
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const raw=JSON.stringify({type:'service_account',project_id:'test-project',client_email:'bot@example.invalid',private_key:privateKey,unused:'not-needed'});
 assert.equal(parseServiceAccount(raw,'test-project').private_key,privateKey);
 assert.equal(parseServiceAccount(raw,'test-project').unused,undefined);
 assert.throws(()=>parseServiceAccount(raw,'other-project'),/otro proyecto/);
 assert.throws(()=>parseServiceAccount('{"apiKey":"placeholder"}'),/cuenta de servicio/);
 assert.throws(()=>parseServiceAccount('{"type":"service_account","project_id":"test-project","client_email":"bot@example.invalid","private_key":"invalid"}'),/clave privada/);
});

test('arranque automático instala una sola vez y repite si el manifiesto cambia',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const {ensureDependencies}=require('../start');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mfp-bootstrap-'));
 let installs=0,available=false;
 const options={logger:{log(){}},available:()=>available,install:()=>{installs++;available=true;return {status:0};}};
 try{
  for(const file of ['package.json','package-lock.json','.npmrc'])fs.writeFileSync(path.join(dir,file),'test');
  ensureDependencies(dir,options);assert.equal(installs,1);
  ensureDependencies(dir,options);assert.equal(installs,1);
  fs.appendFileSync(path.join(dir,'package-lock.json'),'update');
  ensureDependencies(dir,options);assert.equal(installs,2);
  available=false;ensureDependencies(dir,options);assert.equal(installs,3);
  available=false;assert.throws(()=>ensureDependencies(dir,{...options,install:()=>({status:1})}),/No se completó/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
