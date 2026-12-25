'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {detectServer,isAternos}=require('../src/server-discovery');
const {optionsFor}=require('../src/bot');
const cfg={connection:'server',serverHost:'example.aternos.me',serverPort:40005,version:'26.52'};
const unavailable=async()=>{throw Error('sin respuesta');};
test('Aternos NetherNet moderno detecta el puerto público 19132 aunque se escriba el puerto anterior',async()=>{
 const probes=[];
 const result=await detectServer(cfg,{http:async(host,port)=>{
  assert.equal(host,cfg.serverHost);probes.push(port);
  if(port!==19132)throw Error('puerto de panel no responde');
  return {transport:'nethernet',signalling:'http',origin:'https://example.aternos.me:19132',protocol:2193};
 },raknet:unavailable,nethernet:()=>assert.fail('No se debe consultar LAN de Aternos')});
 assert.deepEqual(probes,[19132,40005]);assert.equal(result.targetPort,19132);
 assert.equal(optionsFor(cfg,{serverAdvertisement:result}).port,19132);
});
test('si Aternos anuncia RakNet legítimo en la versión anterior se respeta el puerto exacto',async()=>{
 const result=await detectServer(cfg,{http:unavailable,raknet:async(host,port)=>{assert.equal(port,40005);return {transport:'raknet',protocol:2193};}});
 assert.equal(result.transport,'raknet');assert.equal(result.verified,true);
});
test('Aternos sin anuncio deja de intentar a ciegas RakNet, explica qué puertos se verificaron',async()=>{
 await assert.rejects(detectServer(cfg,{http:unavailable,raknet:unavailable}),e=>e.code==='SERVER_DISCOVERY_UNREACHABLE'&&/http 19132.*http 40005.*raknet 40005/.test(e.message));
});
test('26.60 o superior no prueba RakNet obsoleto y no confunde Aternos con dominios parecidos',async()=>{
 for(const host of ['example.aternos.me.evil.example','evilaternos.me','example.aternos.com'])assert.equal(isAternos(host),false);
 await assert.rejects(detectServer({...cfg,serverHost:'example.com',version:'26.60'},{http:unavailable,raknet:()=>assert.fail('No RakNet en 26.60')}),/ya no admite RakNet/);
});
