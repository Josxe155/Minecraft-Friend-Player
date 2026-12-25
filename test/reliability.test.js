'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter,once}=require('node:events');
const {checkConfig}=require('../src/config');
const {discoverLan}=require('../src/lan');
const {BedrockBot,optionsFor}=require('../src/bot');
const {LifeState}=require('../src/life');
const {describeCommand}=require('../src/commands');
const {attachChat}=require('../src/game-chat');
const {createAI}=require('../src/ai');
const {attachRealtimeStatus}=require('../src/firebase-memory');
const {deadline}=require('../src/deadline');
const cfg=checkConfig({account:'bot',owner:'Alex',botAlias:'Nexus',connection:'lan',lanHost:'127.0.0.1',version:'26.52'});
const logger={info(){},warn(){}};
const ad={version:7,protocol:2193,networkId:123n,levelName:'Mundo prueba'};
const versions=()=>({'1.26.51':2193});
const pause=()=>new Promise(resolve=>setImmediate(resolve));

test('LAN actual: descubrimiento JavaScript, ID de red y sin ping nativo',async()=>{
 let closed=0;
 const a=await discoverLan(cfg,{versions,makeClient:options=>{assert.deepEqual(options,{host:'127.0.0.1',webrtcBackend:'werift'});return {ping:async()=>ad,close:()=>closed++}}});
 assert.equal(closed,1);assert.equal(a.networkId,123n);
 const o=optionsFor(cfg,{lanAdvertisement:a});
 assert.equal(o.skipPing,true);assert.equal(o.transport,'nethernet');assert.equal(o.nethernet.networkId,123n);
 assert.equal(o.offline,false);assert.throws(()=>optionsFor(cfg),/descubrir/);
});
test('LAN rechaza versión incompatible, ID falso y cierra la detección',async()=>{
 let closed=0;const discover=result=>discoverLan(cfg,{versions,makeClient:()=>({ping:async()=>result,close:()=>closed++})});
 await assert.rejects(discover({...ad,protocol:999}),/versión/);
 await assert.rejects(discover({...ad,networkId:0n}),/identificador/);
 assert.equal((await discover({...ad,version:4,protocol:999})).networkId,123n);
 assert.equal(closed,3);
});
test('LAN permite solo IPv4 privadas; RakNet antiguo debe elegirse explícitamente',()=>{
 assert.throws(()=>checkConfig({...cfg,lanHost:'8.8.8.8'}),/IPv4 privada/);
 assert.throws(()=>checkConfig({...cfg,lanHost:'255.255.255.255'}),/IPv4 privada/);
 assert.throws(()=>checkConfig({...cfg,lanTransport:'otro'}),/Transporte LAN/);
 const o=optionsFor(checkConfig({...cfg,lanTransport:'raknet'}));
 assert.equal(o.transport,'raknet');assert.equal(o.raknetBackend,'jsp-raknet');assert.equal(o.skipPing,true);
});
test('cancelar LAN durante detección impide conectar después',async()=>{
 let resolve;let called=0;let signal;
 const bot=new BedrockBot(cfg,{logger,discover:(_cfg,options)=>{signal=options.signal;return new Promise(r=>resolve=r);},createClient:()=>{called++;}});
 const launching=bot.start();
 assert.equal(bot.status().phase,'discovering');assert.equal(bot.status().connected,false);
 assert.throws(()=>bot.start(),/ya está/);
 bot.stop();assert.equal(signal.aborted,true);resolve({networkId:123n,worldName:'Test'});
 assert.equal(await launching,null);assert.equal(called,0);assert.equal(bot.status().phase,'stopped');
});
test('errores LAN no dejan bloqueo ni abren una conexión inexistente',async()=>{
 const bot=new BedrockBot(cfg,{logger,discover:async()=>{throw Error('timeout')}});
 await assert.rejects(bot.start(),/timeout/);assert.equal(bot.status().phase,'idle');
 await assert.rejects(bot.start(),/timeout/);
});
test('ciclo LAN discrimina conectando de dentro del mundo y elimina eventos viejos',async()=>{
 const client=new EventEmitter();client.close=()=>{};
 let options;const bot=new BedrockBot(cfg,{logger,discover:async()=>({networkId:123n,worldName:'Mundo prueba'}),createClient:o=>{options=o;return client;}});
 await bot.start();assert.equal(options.skipPing,true);assert.equal(bot.status().connected,false);
 client.emit('session');assert.equal(bot.status().phase,'authenticated');
 let spawns=0;bot.on('spawn',()=>spawns++);
 client.emit('spawn');client.emit('spawn');assert.equal(bot.status().connected,true);assert.equal(spawns,1);
 bot.stop();client.emit('spawn');assert.equal(bot.status().connected,false);assert.equal(spawns,1);
});
test('estado de inventario, dimensión y tiempo proceden de paquetes',()=>{
 const life=new LifeState();life.apply('start_game',{runtime_entity_id:5n,dimension:'overworld',player_position:{x:1,y:2,z:3}});
 life.apply('inventory_content',{window_id:'chest',input:[{network_id:1,count:20}]});assert.equal(life.snapshot().inventory,null);
 life.apply('inventory_content',{window_id:'inventory',input:[{network_id:1,count:10},{network_id:0,count:0}]});
 life.apply('inventory_slot',{window_id:'inventory',slot:1,item:{network_id:2,count:3}});
 life.apply('inventory_slot',{window_id:'inventory',slot:100,item:{network_id:2,count:90}});
 life.apply('change_dimension',{dimension:1,position:{x:3,y:10,z:9}});life.apply('set_time',{time:12000});
 assert.deepEqual(life.snapshot().inventory,{slots:2,occupied:2,items:13});
 assert.equal(life.snapshot().dimension,'nether');assert.equal(life.snapshot().time,12000);
 const snap=life.snapshot();snap.position.x=0;assert.equal(life.snapshot().position.x,3);
 life.reset();assert.equal(life.snapshot().inventory,null);
});
test('comandos gratuitos muestran datos reales o desconocidos',()=>{
 const life=new LifeState();assert.match(describeCommand('inventario',life.snapshot()),/no recibido/);
 life.apply('set_health',{health:20});assert.match(describeCommand('salud',life.snapshot()),/20/);
 assert.match(describeCommand('ubicación',life.snapshot()),/Todavía/);assert.equal(describeCommand('hola',life.snapshot()),null);
});
test('comando de estado funciona sin Groq, OpenRouter ni lectura de Firestore',async()=>{
 const bot=new EventEmitter();bot.worldIdentity='test';bot.life=new LifeState();bot.life.apply('spawn');const client={username:'Bot'};bot.client=client;
 let sent=[];attachChat(bot,{config:cfg,ai:null,memory:null,logger,send:(_client,msg)=>sent.push(msg)});
 bot.emit('game-chat',{type:'chat',source_name:'Otro',message:'@Nexus estado'},client);
 bot.emit('game-chat',{type:'chat',source_name:'Alex',message:'@Nexus estado'},client);
 await pause();assert.equal(sent.length,1);assert.match(sent[0],/en el mundo/);
});
test('cancelación durante consulta de memoria no envía nada a la IA',async()=>{
 const bot=new EventEmitter();bot.worldIdentity='test';bot.life=new LifeState();bot.life.apply('spawn');const client={username:'Bot'};bot.client=client;
 let release;let calls=0;attachChat(bot,{config:cfg,ai:{complete:async()=>{calls++;}},memory:{read:()=>new Promise(r=>release=r)},logger,send:()=>{throw Error('No debía enviar')}});
 bot.emit('game-chat',{type:'chat',source_name:'Alex',message:'@Nexus hola'},client);await pause();
 bot.emit('disconnected');release([]);await pause();assert.equal(calls,0);
});
test('lectura de Firebase bloqueada tiene plazo; libera para siguiente consulta',async()=>{
 const bot=new EventEmitter();bot.worldIdentity='test';bot.life=new LifeState();bot.life.apply('spawn');const client={username:'Bot'};bot.client=client;
 let t=0,calls=0;attachChat(bot,{config:cfg,ai:{complete:async()=>{calls++;}},memory:{read:()=>new Promise(()=>{})},readTimeoutMs:15,now:()=>t,logger});
 bot.emit('game-chat',{type:'chat',source_name:'Alex',message:'@Nexus hola'},client);
 await new Promise(r=>setTimeout(r,30));t+=20000;
 bot.emit('game-chat',{type:'chat',source_name:'Alex',message:'@Nexus hola'},client);
 await new Promise(r=>setTimeout(r,25));assert.equal(calls,0);
});
test('no usa proveedor si se cancela mientras se reserva cuota',async()=>{
 const signal=new AbortController();let release,fetches=0;
 const ai=createAI({keys:{groq:'demo'},groqFreePlanConfirmed:true,quota:{reserve:()=>new Promise(r=>release=r)},fetchImpl:async()=>{fetches++;},logger});
 const p=ai.complete([],{signal:signal.signal});await pause();signal.abort();release(true);
 assert.equal(await p,null);assert.equal(fetches,0);
});
test('plazo de cuota no realiza peticiones si Firebase no responde',async()=>{
 const ai=createAI({keys:{groq:'demo'},groqFreePlanConfirmed:true,quota:{reserve:()=>new Promise(()=>{})},quotaTimeoutMs:10,fetchImpl:async()=>{throw Error('No debe llamar')},logger});
 assert.equal(await ai.complete([]),null);await assert.rejects(deadline(()=>new Promise(()=>{}),10,'Prueba'),/Prueba/);
});
test('registro de salud coalesca actualizaciones y escribe el último estado al cerrar',async()=>{
 const bot=new EventEmitter();let health=20;bot.status=()=>({connected:true,spawned:true,health});let finish;const rows=[];
 const reporter=attachRealtimeStatus(bot,{ref:()=>({set:value=>{rows.push(value);return rows.length===1?new Promise(r=>finish=r):Promise.resolve();}})},cfg,{logger});
 const p=reporter.report();health=10;reporter.report();health=5;const close=reporter.close();assert.equal(rows.length,1);
 finish();await p;await close;assert.equal(rows.length,2);assert.equal(rows[1].health,5);assert.equal(bot.listenerCount('spawn'),0);
});

test('reconectar no entra automáticamente a un mundo LAN con otro ID',async()=>{
 const client=new EventEmitter();client.close=()=>{};let id=1n;
 const bot=new BedrockBot(cfg,{logger,discover:async()=>({networkId:id,worldName:'Prueba'}),createClient:()=>client});
 await bot.start();client.emit('close');id=2n;
 await assert.rejects(bot.start(),/mundo LAN cambió/);
});
test('inicio multiplataforma elige npm.cmd en Windows y npm en Unix',()=>{
 const {runNpmCi}=require('../start');
 const calls=[];const spawn=(bin,args,opts)=>{calls.push({bin,args,opts});return {status:0}};
 runNpmCi('/test',{spawn,env:{},platform:'win32'});
 runNpmCi('/test',{spawn,env:{},platform:'android'});
 assert.equal(calls[0].bin,'cmd.exe');assert.deepEqual(calls[0].args.slice(0,3),['/d','/c','npm.cmd']);
 assert.equal(calls[1].bin,'npm');assert.equal(calls[1].opts.cwd,'/test');
 assert.ok(calls.every(x=>x.args.includes('--ignore-scripts')));
});
