'use strict';
const dgram=require('node:dgram');
const {isIP}=require('node:net');
const {randomBytes}=require('node:crypto');
const {protocolVersionFor}=require('./versions');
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
async function detectServer(config,{signal,raknet=pingRaknet,nethernet=pingNethernet,versions=()=>require('bedrock-protocol/src/options').Versions}={}){
 signal?.throwIfAborted();
 const expected=versions()[protocolVersionFor(config.version)];
 const probes=await Promise.allSettled([
  raknet(config.serverHost,config.serverPort,{signal}),
  nethernet(config.serverHost,{signal})
 ]);
 signal?.throwIfAborted();
 const ads=probes.filter(x=>x.status==='fulfilled').map(x=>x.value).filter(x=>x&&['raknet','nethernet'].includes(x.transport));
 const match=ads.find(x=>x.protocol===expected)||ads.find(x=>x.protocol===null);
 if(match)return {...match,verified:match.protocol===expected};
 if(ads.length)throw Error('El servidor anuncia una versión distinta de la configurada. Revisa la versión de Minecraft.');
 // Algunos servidores bloquean el anuncio UDP. Solo se intenta el puerto RakNet que indicó el usuario.
 return {transport:'raknet',verified:false};
}
module.exports={raknetAdvertisement,pingRaknet,pingNethernet,detectServer};
