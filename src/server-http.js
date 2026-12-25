'use strict';

const {isIP}=require('node:net');
const path=require('node:path');
const readline=require('node:readline/promises');
const {root}=require('./config');
const {readObject,atomicWrite}=require('./local-store');
const {installWebRTC}=require('./webrtc');
const validFingerprint=value=>typeof value==='string'&&/^sha256:[a-f0-9]{64}$/i.test(value);
const pinFile=path.join(root,'.data','nethernet-server-pins.json');

function serverOrigin(host,port,scheme='http'){
 return new URL(scheme+'://'+(isIP(host)===6?'['+host+']':host)+':'+port).origin;
}

async function pingHttpServer(host,port,{signal,timeout=4000,ping=(...args)=>require('nethernet').pingHttp(...args)}={}){
 signal?.throwIfAborted();
 // Probe only the exact address and port the owner entered. Never follow redirects.
 const schemes=['https','http'];
 const responses=await Promise.allSettled(schemes.map(async scheme=>{
  const origin=serverOrigin(host,port,scheme);
  const ad=await ping(origin,{signal,timeout});
  if(!ad||typeof ad!=='object'||Array.isArray(ad))throw Error('Anuncio HTTP no válido');
  if(ad.protocol!=null&&(!Number.isInteger(ad.protocol)||ad.protocol<=0))throw Error('Protocolo HTTP no válido');
  // A dedicated server with LAN visibility disabled may return an empty body.
  if(ad.raw&&ad.protocol==null&&typeof ad.version!=='string')throw Error('La respuesta HTTP no parece de Bedrock');
  return {transport:'nethernet',signalling:'http',origin,protocol:ad.protocol??null,version:typeof ad.version==='string'?ad.version:undefined};
 }));
 signal?.throwIfAborted();
 const chosen=responses.find(x=>x.status==='fulfilled');
 if(!chosen)throw Error('Sin señalización HTTP de NetherNet en el puerto indicado');
 return chosen.value;
}

async function confirmKey(fingerprint,origin,{input=process.stdin,output=process.stdout}={}){
 if(!input.isTTY)return false;
 output.write('NetherNet HTTP: primera conexión a '+origin+'.\nHuella del servidor: '+fingerprint+'\nComprueba que sea tu servidor antes de aprobar.\n');
 const rl=readline.createInterface({input,output});
 try{
  const answer=await rl.question('¿Confías en esta clave del servidor? (s/N): ',{signal:AbortSignal.timeout(25000)});
  return ['s','si','sí'].includes(answer.trim().toLowerCase());
 }catch{return false;}
 finally{rl.close();}
}

function httpOptions(origin,{file=pinFile,approve=confirmKey}={}){
 const pins=readObject(file);
 const cached=pins[origin];
 if(cached!==undefined&&!validFingerprint(cached))throw Error('Huella de servidor local inválida. No se reemplazará automáticamente.');
 return {url:origin,...(cached?{serverKey:cached}:{}),async onServerKey(fingerprint,actualOrigin){
  if(actualOrigin!==origin||!validFingerprint(fingerprint)||cached)return false;
  if(!await approve(fingerprint,origin))return false;
  const latest=readObject(file);
  if(latest[origin]&&latest[origin]!==fingerprint)return false;
  atomicWrite(file,{...latest,[origin]:fingerprint});
  return true;
 }};
}

function attachHttpServerTransport(client,ad,{logger=console,makePeer=(...args)=>new (require('nethernet').Client)(...args),getHttpOptions=httpOptions}={}){
 const install=()=>{
  const wrapper=client.connection;
  if(!wrapper?.nethernet)throw Error('No se pudo preparar el transporte NetherNet HTTP.');
  const old=wrapper.nethernet;
  if(old.http)return; // already installed
  if(old.running||old._connecting||old.connection)throw Error('El transporte NetherNet HTTP no se instaló antes de iniciar la conexión.');
  const peer=makePeer(0n,client.options.host,{http:getHttpOptions(ad.origin),webrtcBackend:'werift',responseTimeoutMs:60000,inactivityTimeoutMs:15000});
  if(peer.webrtc)installWebRTC(peer,{logger});
  // Retain the official Bedrock adapter's callbacks; discard the UDP-only
  // discovery peer before any login or connection attempt starts.
  old.close();
  wrapper.nethernet=peer;
  if(typeof peer.handleAnswer==='function'){
   const receive=peer.handleAnswer;
   peer.handleAnswer=function(...args){
    logger.info('NetherNet HTTP: respuesta del servidor recibida e identidad verificada; estableciendo WebRTC.');
    return receive.apply(this,args);
   };
  }
  peer.on('connected',value=>{logger.info('NetherNet HTTP: canal WebRTC establecido.');wrapper.onConnected(value);});
  peer.on('error',error=>wrapper.onError(error));
  peer.on('disconnect',(address,reason)=>wrapper.onCloseConnection(reason??address));
  peer.on('encapsulated',(data,address)=>wrapper.onEncapsulated({buffer:data},address));
  logger.info('Servidor: señalización HTTP NetherNet en el puerto seleccionado.');
 };
 // createClient(skipPing:true) runs init()/connect_allowed synchronously.
 // Authentication still awaits the account token, so replace the peer
 // immediately when the connection was constructed, before it can connect.
 if(client.connection?.nethernet)install();
 else client.prependOnceListener('connect_allowed',install);
}
module.exports={pingHttpServer,serverOrigin,httpOptions,attachHttpServerTransport};
