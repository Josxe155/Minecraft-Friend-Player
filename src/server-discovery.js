'use strict';
const dgram=require('node:dgram');
const {isIP}=require('node:net');
const {randomBytes}=require('node:crypto');
const {protocolVersionFor,compatibleVersion}=require('./versions');
const {pingHttpServer}=require('./server-http');
// Aternos serves modern Bedrock NetherNet on the shared public TCP port
// 19132; the allocated port in older panels can still be a RakNet port.
// Match only the real provider domain, never arbitrary hosts.
const isAternos=host=>/^[a-z0-9][a-z0-9.-]*\.aternos\.me$/i.test(String(host||''))&&!String(host).includes('..');
const MAGIC=Buffer.from('00ffff00fefefefefdfdfdfd12345678','hex');
function raknetAdvertisement(packet,timestamp){
 if(!Buffer.isBuffer(packet)||packet.length<35||packet[0]!==0x1c||packet.readBigInt64BE(1)!==timestamp||!packet.subarray(17,33).equals(MAGIC))return null;
 const length=packet.readUInt16BE(33);
 if(length>4096||packet.length<35+length)return null;
 const fields=packet.subarray(35,35+length).toString('utf8').split(';');
 if(!['MCPE','MCEE'].includes(fields[0])||!/^\d+$/.test(fields[2]||''))return null;
 return {transport:'raknet',protocol:Number(fields[2])};
}
async function pingRaknet(host,port,{signal,timeout=4000,socketFactory=dgram.createSocket}={}){
 signal?.throwIfAborted();
 const socket=socketFactory(isIP(host)===6?'udp6':'udp4');
 const timestamp=BigInt(Date.now());
 const packet=Buffer.alloc(33);packet[0]=1;packet.writeBigInt64BE(timestamp,1);MAGIC.copy(packet,9);randomBytes(8).copy(packet,25);
 return new Promise((resolve,reject)=>{
  let done=false,timer;
  const finish=(error,result)=>{
   if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
   try{socket.close();}catch{} if(error)reject(error);else resolve(result);
  };
  const abort=()=>finish(signal.reason||Error('cancelado'));
  timer=setTimeout(()=>finish(Error('RakNet sin anuncio')),timeout);
  signal?.addEventListener('abort',abort,{once:true});
  socket.on('error',e=>finish(e));
  socket.on('message',data=>{const ad=raknetAdvertisement(data,timestamp);if(ad)finish(null,ad);});
  try{socket.connect(port,host,()=>{if(!done)socket.send(packet,e=>{if(e)finish(e);});});}catch(error){finish(error);}
 });
}
async function pingNethernet(host,{signal,timeout=4000,makeClient=opts=>new (require('bedrock-protocol/src/nethernet').NethernetClient)(opts)}={}){
 signal?.throwIfAborted();
 const client=makeClient({host,webrtcBackend:'werift'});
 try{
  const ad=await client.ping(timeout,{signal});
  if(!ad||typeof ad.networkId!=='bigint'||ad.networkId<=0n)throw Error('Nethernet sin identificador');
  return {transport:'nethernet',networkId:ad.networkId,protocol:ad.version===4?null:Number(ad.protocol)};
 }finally{client.close();}
}
async function detectServer(config,{signal,raknet=pingRaknet,nethernet=pingNethernet,http=pingHttpServer,versions=()=>require('bedrock-protocol/src/options').Versions}={}){
 signal?.throwIfAborted();
 const expected=versions()[protocolVersionFor(config.version)];
 const modern=expected>=2193;
 const httpOnly=expected>=2225;
 const aternos=isAternos(config.serverHost);
 const tasks=[];
 // This is the provider's publicly documented route, not a port scan.
 // Both probes use the exact selected hostname (including HTTP Host/SNI).
 const httpPorts=modern?(aternos&&config.serverPort!==19132?[19132,config.serverPort]:[config.serverPort]):[];
 for(const port of httpPorts)tasks.push({type:'http',port,promise:Promise.resolve().then(()=>http(config.serverHost,port,{signal})).then(ad=>({...ad,targetPort:port}))});
 if(!httpOnly)tasks.push({type:'raknet',port:config.serverPort,promise:Promise.resolve().then(()=>raknet(config.serverHost,config.serverPort,{signal}))});
 if(!aternos&&[19132,7551].includes(config.serverPort))tasks.push({type:'lan',port:7551,promise:Promise.resolve().then(()=>nethernet(config.serverHost,{signal}))});
 const probes=await Promise.allSettled(tasks.map(t=>t.promise));
 signal?.throwIfAborted();
 const ads=probes.filter(x=>x.status==='fulfilled').map(x=>x.value).filter(x=>x&&['raknet','nethernet'].includes(x.transport));
 const direct=ads.find(x=>x.signalling==='http'&&x.transport==='nethernet');
 if(direct){
  if(direct.protocol!==null&&direct.protocol!==expected)throw Error('El servidor NetherNet HTTP anuncia una versión distinta de la configurada.');
  if(direct.version&&direct.protocol===null&&!compatibleVersion(config.version,direct.version))throw Error('El servidor NetherNet HTTP anuncia una versión distinta de la configurada.');
  // Preserve the existing contract when no provider routing adjustment was needed.
  const {targetPort,...ad}=direct;
  return {...ad,...(targetPort!==config.serverPort?{targetPort}:{}),verified:direct.protocol===expected||Boolean(direct.version)};
 }
 const chosenPort=ads.find(x=>x.transport==='raknet');
 if(chosenPort){
  if(chosenPort.protocol!==expected)throw Error('El servidor del puerto indicado anuncia una versión distinta de la configurada.');
  return {...chosenPort,verified:true};
 }
 const match=ads.find(x=>x.transport==='nethernet'&&(x.protocol===expected||x.protocol===null));
 if(match)return {...match,verified:match.protocol===expected};
 if(ads.length)throw Error('El servidor anuncia una versión distinta de la configurada. Revisa la versión de Minecraft.');
 // Never try obsolete RakNet blindly on a modern NetherNet-only server or
 // Aternos when both official/entered routes are unavailable.
 if(modern){
  const checked=tasks.map(t=>t.type+' '+t.port).join(', ');
  const cause=Error('No respondió ningún transporte del servidor ('+checked+'). '+(aternos?'Aternos usa 19132 para NetherNet. Comprueba que el servidor esté en línea y la versión en Minecraft.':httpOnly?'Esta versión ya no admite RakNet; comprueba el puerto TCP NetherNet.':'No se encontró ningún anuncio compatible; comprueba NetherNet en el puerto TCP del servidor.'));
  cause.code='SERVER_DISCOVERY_UNREACHABLE';throw cause;
 }
 // Legacy/third-party server may block UDP advertisements.
 return {transport:'raknet',verified:false};
}
module.exports={isAternos,raknetAdvertisement,pingRaknet,pingNethernet,detectServer};
