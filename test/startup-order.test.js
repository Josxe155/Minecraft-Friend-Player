'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {authenticateMicrosoft}=require('../src/microsoft');
const {selectDestination}=require('../src/setup');
const {optionsFor,BedrockBot}=require('../src/bot');
const {detectServer,pingRaknet}=require('../src/server-discovery');
const {checkGroqKey}=require('../src/ai');
const {checkConfig}=require('../src/config');
const logger={info(){},warn(){},log(){}};
const noHttp=async()=>{throw Error('sin HTTP');};
test('Microsoft se autentica antes de elegir destino y se reutiliza la sesión exacta',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mfp-auth-'));
 try{
  const order=[];const mock={getXboxToken:async()=>{order.push('microsoft');return {userHash:'hash',XSTSToken:'token-ficticio'};}};
  const flow=await authenticateMicrosoft({profilesFolder:dir,logger,makeFlow:(account,cache,callback)=>{assert.equal(account,'nexus-bot');assert.equal(cache,dir);assert.equal(typeof callback,'function');return mock;}});
  const fields=[];const d=await selectDestination({},async(label,dflt)=>{order.push('destino');fields.push(label);return dflt;},logger);
  assert.deepEqual(order,['microsoft','destino','destino']);
  assert.equal(d.connection,'friend');assert.equal(d.worldName,'');assert.equal(d.friendHost,'');assert.equal(d.chatAccess,'mentions');
  assert.equal(fields.length,2);assert.match(fields[1],/Versión/);
  assert.equal(optionsFor(checkConfig(d),{authflow:flow}).authflow,mock);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('Microsoft fallido no confirma ninguna sesión',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mfp-auth-'));
 try{await assert.rejects(authenticateMicrosoft({profilesFolder:dir,logger,makeFlow:()=>({getXboxToken:async()=>({})})}),/No se confirmó/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('servidor pide IP, puerto y versión pero no elección manual de transporte',async()=>{
 const answers=['2','127.0.0.1','19132','26.52'];
 const d=await selectDestination({},async()=>answers.shift(),logger);
 assert.equal(answers.length,0);assert.equal(d.connection,'server');assert.equal(d.serverHost,'127.0.0.1');assert.equal(d.serverPort,19132);
});
const cfg=checkConfig({account:'bot',connection:'server',serverHost:'127.0.0.1',serverPort:19132,version:'26.52'});
test('detecta ambas tecnologías y rechaza anuncios incompatibles',async()=>{
 const raknet=async()=>({transport:'raknet',protocol:2193});
 const nethernet=async()=>({transport:'nethernet',protocol:2193,networkId:42n});
 const unavailable=async()=>{throw Error('timeout');};
 assert.equal((await detectServer(cfg,{http:noHttp,raknet,nethernet:unavailable})).transport,'raknet');
 const n=await detectServer(cfg,{http:noHttp,raknet:unavailable,nethernet});assert.equal(n.transport,'nethernet');
 assert.equal(optionsFor(cfg,{serverAdvertisement:n}).nethernet.networkId,42n);
 await assert.rejects(detectServer(cfg,{http:noHttp,raknet:async()=>({transport:'raknet',protocol:999}),nethernet:unavailable}),/versión/);
 assert.deepEqual(await detectServer(cfg,{http:noHttp,raknet:unavailable,nethernet:unavailable}),{transport:'raknet',verified:false});
});
test('RakNet responde por UDP real y cierra el socket de descubrimiento',async()=>{
 const dgram=require('node:dgram');const s=dgram.createSocket('udp4');
 const magic=Buffer.from('00ffff00fefefefefdfdfdfd12345678','hex');
 s.on('message',(p,r)=>{assert.equal(p[0],1);const text=Buffer.from('MCPE;NexusTest;2193;26.52;0;10;1;Test;Survival;0;19132;19133;');const out=Buffer.alloc(35+text.length);out[0]=0x1c;p.copy(out,1,1,9);magic.copy(out,17);out.writeUInt16BE(text.length,33);text.copy(out,35);s.send(out,r.port,r.address);});
 await new Promise(resolve=>s.bind(0,'127.0.0.1',resolve));
 try{assert.deepEqual(await pingRaknet('127.0.0.1',s.address().port),{transport:'raknet',protocol:2193});}finally{s.close();}
});
test('verificación Groq solo lista modelos, no pide completions ni confirma el plan',async()=>{
 const good=await checkGroqKey('simulada',{logger,fetchImpl:async(url,options)=>{assert.match(url,/\/models$/);assert.equal(options.method,'GET');return {ok:true,json:async()=>({data:[{id:'openai/gpt-oss-20b'}]})};}});
 assert.equal(good,true);
 assert.equal(await checkGroqKey('simulada',{logger,fetchImpl:async()=>({ok:false})}),false);
});
test('mundo de amigos cerrado queda en espera y permite reconectar sin cambiar cuenta',()=>{
 const {EventEmitter}=require('node:events');
 const config=checkConfig({account:'bot',connection:'friend'});
 let count=0;const reasons=[];
 const bot=new BedrockBot(config,{logger,createClient:()=>{count++;const client=new EventEmitter();client.close=()=>{};return client;}});
 bot.on('disconnected',reason=>reasons.push(reason));
 const first=bot.start();first.emit('error',Error("Couldn't find any sessions for the authenticated account"));
 assert.deepEqual(reasons,['waiting-world']);assert.equal(bot.closed,false);assert.equal(bot.client,null);
 const second=bot.start();assert.equal(count,2);bot.stop();assert.notEqual(first,second);
});
test('invocación natural Nexus o nexus sin arroba, controles siguen separados',()=>{
 const {addressed}=require('../src/game-chat');const cfg={owner:'Alex',botAlias:'Nexus',chatAccess:'mentions'};
 for(const message of ['Nexus hola','nexus hola'])assert.deepEqual(addressed({type:'chat',source_name:'Otro',message},cfg,'Bot'),{sender:'otro',text:'hola'});
 assert.equal(addressed({type:'chat',source_name:'Otro',message:'Nexusito hola'},cfg,'Bot'),null);
});
test('RakNet en el puerto elegido tiene prioridad, incluso si otro anuncio NetherNet es compatible',async()=>{
 const nethernet=async()=>({transport:'nethernet',protocol:2193,networkId:42n});
 const raknet=async()=>({transport:'raknet',protocol:2193});
 assert.equal((await detectServer(cfg,{http:noHttp,raknet,nethernet})).transport,'raknet');
 await assert.rejects(detectServer(cfg,{http:noHttp,raknet:async()=>({transport:'raknet',protocol:999}),nethernet}),/puerto indicado.*versión distinta/);
});
test('cancelar descubrimiento no inicia conexión alternativa',async()=>{
 const controller=new AbortController();
 controller.abort(new Error('cancelado'));
 await assert.rejects(detectServer(cfg,{http:noHttp,signal:controller.signal,raknet:()=>{throw Error('no debe ejecutarse')},nethernet:()=>{throw Error('no debe ejecutarse')}}),/cancelado/);
});
test('los nombres de partidas anunciados no introducen secuencias de control en consola',()=>{
 const {summarize}=require('../src/world-selector');
 const summary=summarize({customProperties:{hostName:'Alex\x1b[H',worldName:'Mundo\nPrueba',version:'26.52'}});
 assert.doesNotMatch(JSON.stringify(summary),/\\u001b|\\n/);
});
test('un puerto personalizado no se sustituye por un mundo NetherNet ajeno',async()=>{
 const result=await detectServer({...cfg,serverPort:25565},{http:noHttp,raknet:async()=>{throw Error('timeout');},nethernet:async()=>{assert.fail('No se debe consultar otro puerto');}});
 assert.deepEqual(result,{transport:'raknet',verified:false});
});
test('NetherNet tiene plazo de negociación y un timeout de mundo amigo permite reintento limitado',()=>{
 const {EventEmitter}=require('node:events');
 const config=checkConfig({account:'bot',connection:'friend'});
 assert.equal(optionsFor(config).connectTimeout,55000);
 const reasons=[],logs=[];
 const bot=new BedrockBot(config,{logger:{info(){},warn:x=>logs.push(x)},createClient:()=>{const client=new EventEmitter();client.close=()=>{};return client;}});
 bot.on('disconnected',reason=>reasons.push(reason));
 bot.start().emit('error',Error('Connect timed out'));
 assert.deepEqual(reasons,['retryable']);assert.equal(bot.closed,false);assert.match(logs[0],/Tiempo agotado/);
 bot.stop();
});
test('diagnóstico NetherNet identifica restricción de interfaces sin revelar direcciones',()=>{
 const {nethernetCapability}=require('../src/network-diagnostics');
 assert.equal(nethernetCapability(()=>({eth0:[{family:'IPv4',internal:false,address:'192.168.1.5'}]})).available,true);
 const denied=nethernetCapability(()=>{throw Error('uv_interface_addresses returned Unknown system error 1')});
 assert.equal(denied.available,false);assert.match(denied.reason,/impide/);
 assert.equal(nethernetCapability(()=>({lo:[{family:'IPv4',internal:true}]})).available,false);
});
test('autorización Bedrock previa usa la versión seleccionada, valida cadena y token, serializa solicitudes externas',async()=>{
 const {prepareMinecraftAuth}=require('../src/microsoft');
 const events=[];let concurrent=0,peak=0;
 const mock={
  async getMinecraftBedrockToken(key,options){
   concurrent++;peak=Math.max(peak,concurrent);events.push(['token',key,options.version]);
   await new Promise(resolve=>setImmediate(resolve));concurrent--;
   // Simulate a nested call to the original object's own method.
   await this.getXboxToken();
   return {chain:['a','b'],token:'fake'};
  },
  async getXboxToken(){events.push(['xbox']);return {};}
 };
 const wrapped=await prepareMinecraftAuth(mock,'1.26.52',{logger,makePublicKey:()=> 'preflight'});
 assert.deepEqual(events,[['token','preflight','1.26.52'],['xbox']]);
 await Promise.all([wrapped.getMinecraftBedrockToken('client1'),wrapped.getMinecraftBedrockToken('client2',{version:'1.20.62'})]);
 await wrapped.waitForAuthIdle();
 assert.equal(peak,1);assert.deepEqual(events.filter(x=>x[0]==='token'),[['token','preflight','1.26.52'],['token','client1','1.26.52'],['token','client2','1.26.52']]);
});
test('token Microsoft vencido se distingue del error de red y no se reintenta como WebRTC',async()=>{
 const {prepareMinecraftAuth}=require('../src/microsoft');
 await assert.rejects(prepareMinecraftAuth({getMinecraftBedrockToken:async()=>{throw Error('expired_token: device code has expired')}},'1.26.52',{logger,makePublicKey:()=> 'fake'}),error=>error.code==='AUTH_EXPIRED');
 const {EventEmitter}=require('node:events');
 const bot=new BedrockBot(checkConfig({connection:'friend'}),{logger,createClient:()=>{const c=new EventEmitter();c.close=()=>{};return c;}});
 const reasons=[];bot.on('disconnected',x=>reasons.push(x));
 bot.start().emit('error',Error('Authentication failed, timed out'));
 assert.deepEqual(reasons,['error']);assert.equal(bot.closed,true);
});
test('código NetherNet 14 temporal y rechazo 37 definitivo se explican sin confundir autenticación',()=>{
 const {EventEmitter}=require('node:events');
 for(const [code,reason] of [[14,'retryable'],[37,'error']]){
  let options;let logged=[];const bot=new BedrockBot(checkConfig({connection:'friend'}),{logger:{info(){},warn:x=>logged.push(x)},createClient:o=>{options=o;const c=new EventEmitter();c.close=()=>{};return c;}});
  const reasons=[];bot.on('disconnected',x=>reasons.push(x));
  const c=bot.start();options.conLog('Server closed connection: connecterror:'+code);c.emit('close');
  assert.deepEqual(reasons,[reason]);
  assert.ok(logged.length);bot.stop();
 }
});
