'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {BedrockBot,connectionErrorHint,optionsFor}=require('../src/bot');
const {checkConfig}=require('../src/config');
const {selectDestination}=require('../src/setup');
const server={connection:'server',serverHost:'example.aternos.me',serverPort:19133,version:'26.52'};
test('timeout distingue Server, Friend y LAN',()=>{
 const e=Error('Connect timed out');
 assert.match(connectionErrorHint(e,'server'),/servidor Bedrock/);
 assert.doesNotMatch(connectionErrorHint(e,'server'),/mundo|anfitrión/);
 assert.match(connectionErrorHint(e,'friend'),/Friend.*anfitrión/);
 assert.match(connectionErrorHint(e,'lan'),/LAN/);
});
test('servidor no ejecuta selector Friend ni reintenta por defecto',async()=>{
 for(const autoReconnect of [false,true]){
  const logs=[],reasons=[];
  const bot=new BedrockBot(checkConfig({...server,autoReconnect}),{
   logger:{info:x=>logs.push(x),warn:x=>logs.push(x)},
   detect:async()=>({transport:'raknet',verified:false}),
   createClient:options=>{assert.equal(options.world,undefined);assert.equal(options.host,server.serverHost);assert.equal(options.port,server.serverPort);const c=new EventEmitter();c.close=()=>{};return c;}
  });
  bot.on('disconnected',r=>reasons.push(r));
  (await bot.start()).emit('error',Error('Connect timed out'));
  assert.deepEqual(reasons,[autoReconnect?'retryable':'error']);
  assert.ok(logs.some(x=>x.includes('servidor Bedrock')));
  assert.ok(logs.every(x=>!x.includes('mundo')));
  bot.stop();
 }
});
test('no acepta dominio base de Aternos; permite dirección completa y solicita corregir',async()=>{
 assert.throws(()=>checkConfig({...server,serverHost:'aternos.me'}),/dirección completa/);
 assert.equal(checkConfig(server).serverHost,'example.aternos.me');
 const outputs=[],answers=['2','aternos.me','example.aternos.me','19133','26.52'];
 const cfg=await selectDestination({},async()=>answers.shift(),{info(){},log(){},warn:x=>outputs.push(x)});
 assert.equal(cfg.serverHost,'example.aternos.me');assert.equal(cfg.serverPort,19133);
 assert.match(outputs[0],/nombre de tu servidor/);assert.equal(answers.length,0);
});
