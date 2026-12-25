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
