'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const http=require('node:http');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pingHttpServer,httpOptions,serverOrigin,attachHttpServerTransport}=require('../src/server-http');
const {detectServer}=require('../src/server-discovery');
const {optionsFor}=require('../src/bot');
const cfg={connection:'server',serverHost:'127.0.0.1',serverPort:25000,version:'1.26.52'};
const unavailable=async()=>{throw Error('sin anuncio');};

test('descubrimiento HTTP real en puerto personalizado; NetherNet tiene prioridad sobre RakNet',async()=>{
 const server=http.createServer((req,res)=>{
  assert.equal(req.url,'/v1/join');assert.equal(req.method,'GET');
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({name:'test',protocol:2193,version:'1.26.52'}));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const port=server.address().port;
  const ad=await detectServer({...cfg,serverPort:port},{raknet:async()=>({transport:'raknet',protocol:2193}),nethernet:unavailable,http:(h,p,opts)=>pingHttpServer(h,p,{...opts,timeout:1000})});
  assert.equal(ad.transport,'nethernet');assert.equal(ad.signalling,'http');assert.equal(ad.verified,true);
  assert.equal(ad.origin,serverOrigin('127.0.0.1',port));
  const o=optionsFor({...cfg,serverPort:port},{serverAdvertisement:ad});
  assert.equal(o.port,port);assert.equal(o.world,undefined);assert.equal(o.nethernet.signalling,'lan');assert.equal(o.offline,false);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('protocolo HTTP incompatible no salta al servidor UDP',async()=>{
 await assert.rejects(detectServer(cfg,{http:async()=>({transport:'nethernet',signalling:'http',protocol:999}),raknet:async()=>({transport:'raknet',protocol:2193})}),/versión distinta/);
});
test('servidor con anuncio vacío conserva versión seleccionada y no inventa protocolo',async()=>{
 const a=await detectServer(cfg,{http:async()=>({transport:'nethernet',signalling:'http',protocol:null}),raknet:unavailable});
 assert.equal(a.verified,false);assert.equal(a.protocol,null);
});
test('HTTP pin: solo se guarda tras aprobación explícita y nunca se cambia silenciosamente',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mfp-pin-test-')),file=path.join(dir,'pins.json');
 const origin='http://127.0.0.1:25000',first='sha256:'+'a'.repeat(64),second='sha256:'+'b'.repeat(64);
 try{
  const reject=httpOptions(origin,{file,approve:async()=>false});
  assert.equal(await reject.onServerKey(first,origin),false);assert.equal(fs.existsSync(file),false);
  const approve=httpOptions(origin,{file,approve:async()=>true});
  assert.equal(await approve.onServerKey(first,'http://otro.example'),false);
  assert.equal(await approve.onServerKey(first,origin),true);
  const saved=httpOptions(origin,{file,approve:async()=>assert.fail('no debe pedir de nuevo')});
  assert.equal(saved.serverKey,first);assert.equal(await saved.onServerKey(second,origin),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('adaptador HTTP reemplaza descubrimiento UDP y conserva callbacks Bedrock',()=>{
 const client=new EventEmitter(),old={close(){this.closed=true;}},peer=new EventEmitter();
 const calls=[];
 client.options={host:'localhost'};
 client.connection={nethernet:old,onConnected:x=>calls.push(x),onError:()=>{},onCloseConnection:()=>{},onEncapsulated:()=>{}};
 const origin='http://localhost:25000';
 attachHttpServerTransport(client,{origin},{logger:{info(){}},getHttpOptions:url=>({url}),makePeer:(id,host,opts)=>{
  assert.equal(id,0n);assert.equal(host,'localhost');assert.equal(opts.http.url,origin);return peer;
 }});
 client.emit('connect_allowed');
 assert.equal(old.closed,true);
 assert.equal(client.connection.nethernet,peer);
 peer.emit('connected','ok');assert.deepEqual(calls,['ok']);
});
test('intercambio HTTP real firma oferta y verifica respuesta antes de confiar en la clave',async()=>{
 const {generateKeyPairSync}=require('node:crypto');
 const JWT=require('jsonwebtoken');
 const {attachIdentity,verifyServerIdentity}=require('nethernet/src/signalling/sdpIdentity');
 const {exchangeOffer}=require('nethernet/src/signalling/http');
 const makeIdentity=()=>{
  const keys=generateKeyPairSync('ec',{namedCurve:'secp384r1'});
  return {privateKey:keys.privateKey,token:JWT.sign({cpk:keys.publicKey.export({format:'jwk'})},keys.privateKey,{algorithm:'ES384',expiresIn:60})};
 };
 const offer='v=0\r\na=fingerprint:sha-256 AA:BB:CC:DD\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
 const serverAnswer=attachIdentity(offer,makeIdentity());
 const expected=verifyServerIdentity(serverAnswer).fingerprint;
 let received=false;
 const server=http.createServer((req,res)=>{
  assert.equal(req.method,'POST');assert.equal(req.url,'/v1/join/123');
  let body='';req.on('data',chunk=>body+=chunk);
  req.on('end',()=>{assert.equal(verifyServerIdentity(body).sdp,offer);received=true;res.setHeader('Content-Type','application/sdp');res.end(serverAnswer);});
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mfp-http-trust-')),file=path.join(dir,'pins.json');
 const origin=serverOrigin('127.0.0.1',server.address().port);
 try{
  const options=httpOptions(origin,{file,approve:async fingerprint=>{assert.equal(fingerprint,expected);return true;}});
  const client={rtcConnection:{iceGatheringState:'complete',localDescription:{sdp:offer}},identity:makeIdentity(),networkId:123n,http:{...options,url:new URL(options.url)}};
  const answer=await exchangeOffer(client,AbortSignal.timeout(3000));
  assert.equal(received,true);assert.equal(answer,offer);
  assert.equal(httpOptions(origin,{file}).serverKey,expected);
  client.http={...client.http,serverKey:'sha256:'+'a'.repeat(64)};
  await assert.rejects(exchangeOffer(client,AbortSignal.timeout(3000)),/Untrusted Nethernet server key/);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
test('regresión: el cliente Bedrock real emite connect_allowed antes de que createClient retorne',()=>{
 const bedrock=require('bedrock-protocol');
 const logs=[];
 const origin='http://127.0.0.1:25000';
 const cfg={connection:'server',serverHost:'127.0.0.1',serverPort:25000,version:'1.26.52',account:'fixture'};
 // Bloquear autenticación de prueba sin usar Microsoft ni una cuenta real.
 const authflow={getMinecraftBedrockToken:()=>new Promise(()=>{})};
 const ad={origin,transport:'nethernet',signalling:'http',protocol:2193};
 const client=bedrock.createClient(optionsFor(cfg,{authflow,serverAdvertisement:ad}));
 client.on('error',()=>{});
 try{
  const old=client.connection.nethernet;
  assert.equal(old.http,undefined);
  attachHttpServerTransport(client,ad,{logger:{info:x=>logs.push(x)},getHttpOptions:url=>({url})});
  assert.notEqual(client.connection.nethernet,old,'El adaptador HTTP no puede perder el evento de inicio síncrono');
  assert.equal(client.connection.nethernet.http.url.origin,origin);
  assert.equal(client.connection.nethernet.pingInterval,undefined);
  assert.ok(logs.some(x=>x.includes('señalización HTTP')));
 }finally{client.close();}
});
test('entrada real BedrockBot: autentica fixture y envía POST firmado al servidor HTTP correcto',{timeout:15000},async()=>{
 const {generateKeyPairSync}=require('node:crypto');
 const {BedrockBot}=require('../src/bot');
 const {checkConfig}=require('../src/config');
 const JWT=require('jsonwebtoken');
 const {attachIdentity,verifyServerIdentity}=require('nethernet/src/signalling/sdpIdentity');
 const serverKeys=generateKeyPairSync('ec',{namedCurve:'secp384r1'});
 const sdp='v=0\r\na=fingerprint:sha-256 AA:BB:CC:DD\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:1 1 udp 1 127.0.0.1 12345 typ host\r\n';
 const answer=attachIdentity(sdp,{privateKey:serverKeys.privateKey,token:JWT.sign({cpk:serverKeys.publicKey.export({format:'jwk'})},serverKeys.privateKey,{algorithm:'ES384',expiresIn:60})});
 const fingerprint=verifyServerIdentity(answer).fingerprint;
 let resolveToken,resolveAnswer,postReceived=false,verified=false;
 const tokenPromise=new Promise(r=>resolveToken=r);
 const answerPromise=new Promise(r=>resolveAnswer=r);
 const server=http.createServer((req,res)=>{
  if(req.method==='GET'&&req.url==='/v1/join'){
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({protocol:2193,version:'1.26.52'}));return;
  }
  if(req.method!=='POST'||!/^\/v1\/join\/\d+$/.test(req.url)){res.statusCode=404;res.end();return;}
  let body='';req.on('data',chunk=>body+=chunk);
  req.on('end',()=>{
   postReceived=true;verified=verifyServerIdentity(body).sdp===sdp;
   res.setHeader('Content-Type','application/sdp');res.end(answer);
  });
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const port=server.address().port,logs=[];
 const bot=new BedrockBot(checkConfig({connection:'server',serverHost:'127.0.0.1',serverPort:port,version:'26.52'}),{authflow:{getMinecraftBedrockToken:()=>tokenPromise},logger:{info:x=>logs.push(x),warn:x=>logs.push(x)}});
 try{
  const client=await bot.start();
  const peer=client.connection.nethernet;
  assert.equal(peer.http.url.origin,serverOrigin('127.0.0.1',port));
  peer.http.serverKey=fingerprint; // fixture's known operator key, never bypass validation
  // Only ICE gathering is simulated because the CI sandbox has no external
  // network interfaces; the Bedrock adapter and signed HTTP are real.
  class FixtureRtc{
   constructor(){this.iceGatheringState='complete';this.connectionState='new';this.iceConnectionState='new';}
   createDataChannel(){return {close(){},send(){}};}
   async createOffer(){return {type:'offer',sdp};}
   async setLocalDescription(offer){this.localDescription=offer;}
   async setRemoteDescription(remote){resolveAnswer(remote.sdp);}
   close(){}
  }
  peer.webrtc={RTCPeerConnection:FixtureRtc};
  const keys=client.ecdhKeyPair;
  const chain=JWT.sign({extraData:{displayName:'Fixture',identity:'adfcf5ca-206c-404a-aec4-f59fff264c9b',XUID:'0'}},keys.privateKey,{algorithm:'ES384'});
  resolveToken({chain:[chain,chain],token:JWT.sign({cpk:keys.publicKey.export({format:'jwk'})},keys.privateKey,{algorithm:'ES384',expiresIn:60})});
  const received=await Promise.race([answerPromise,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('No llegó la respuesta HTTP a Bedrock: '+logs.join('; '))),5000);timer.unref();})]);
  assert.equal(postReceived,true);assert.equal(verified,true);assert.equal(received,sdp);
  assert.ok(logs.some(x=>x.includes('señalización HTTP NetherNet')));
 }finally{bot.stop();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
