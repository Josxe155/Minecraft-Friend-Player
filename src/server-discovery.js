'use strict';
const dgram=require('node:dgram');
const {isIP}=require('node:net');
const {randomBytes}=require('node:crypto');
const {protocolVersionFor,compatibleVersion}=require('./versions');
const {pingHttpServer}=require('./server-http');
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
 const httpTask=modern?Promise.resolve().then(()=>http(config.serverHost,config.serverPort,{signal})):null;
 const tasks=[Promise.resolve().then(()=>raknet(config.serverHost,config.serverPort,{signal}))];
 if(httpTask)tasks.unshift(httpTask);
 // A non-standard port cannot identify a LAN NetherNet endpoint on the same host.
 if([19132,7551].includes(config.serverPort))tasks.push(Promise.resolve().then(()=>nethernet(config.serverHost,{signal})));
 const probes=await Promise.allSettled(tasks);
 signal?.throwIfAborted();
 const ads=probes.filter(x=>x.status==='fulfilled').map(x=>x.value).filter(x=>x&&['raknet','nethernet'].includes(x.transport));
 // Modern dedicated servers advertise HTTP on the exact game port, even
 // when LAN/UDP announcements are disabled. Only prefer a confirmed endpoint.
 const direct=ads.find(x=>x.signalling==='http'&&x.transport==='nethernet');
 if(direct){
  if(direct.protocol!==null&&direct.protocol!==expected)throw Error('El servidor NetherNet HTTP anuncia una versión distinta de la configurada.');
  if(direct.version&&direct.protocol===null&&!compatibleVersion(config.version,direct.version))throw Error('El servidor NetherNet HTTP anuncia una versión distinta de la configurada.');
  return {...direct,verified:direct.protocol===expected||Boolean(direct.version)};
 }
 // A RakNet advertisement was received from the exact user-selected port.
 // Do not replace a mismatching server with a different LAN world on the same host.
 const chosenPort=ads.find(x=>x.transport==='raknet');
 if(chosenPort){
  if(chosenPort.protocol!==expected)throw Error('El servidor del puerto indicado anuncia una versión distinta de la configurada.');
  return {...chosenPort,verified:true};
 }
 // NetherNet's LAN discovery uses UDP 7551, not the arbitrary configured game port.
 // Do not redirect a custom-port server to the LAN world on that host.
 if(![19132,7551].includes(config.serverPort))return {transport:'raknet',verified:false};
 const match=ads.find(x=>x.transport==='nethernet'&&(x.protocol===expected||x.protocol===null));
 if(match)return {...match,verified:match.protocol===expected};
 if(ads.length)throw Error('El servidor anuncia una versión distinta de la configurada. Revisa la versión de Minecraft.');
 // Algunos servidores bloquean el anuncio UDP. Solo se intenta el puerto RakNet que indicó el usuario.
 return {transport:'raknet',verified:false};
}
module.exports={raknetAdvertisement,pingRaknet,pingNethernet,detectServer};
