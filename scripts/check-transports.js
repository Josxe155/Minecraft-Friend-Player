'use strict';
// Real UDP discovery of both transports on loopback. No Minecraft/Microsoft credentials.
const dgram=require('node:dgram');
const {Server}=require('nethernet');
const {NethernetServerAdvertisement}=require('bedrock-protocol/src/nethernet/advertisement');
const {detectServer,pingRaknet,pingNethernet}=require('../src/server-discovery');
const assert=require('node:assert/strict');
async function main(){
 const udp=dgram.createSocket('udp4');
 const host=new Server({host:'127.0.0.1',networkId:29777n,webrtcBackend:'werift'});
 const magic=Buffer.from('00ffff00fefefefefdfdfdfd12345678','hex');
 udp.on('message',(p,r)=>{
  if(p.length!==33||p[0]!==1)return;
  const text=Buffer.from('MCPE;Nexus local;2193;26.52;0;10;1;Local;Survival;0;19132;19133;');
  const out=Buffer.alloc(35+text.length);out[0]=0x1c;p.copy(out,1,1,9);magic.copy(out,17);out.writeUInt16BE(text.length,33);text.copy(out,35);udp.send(out,r.port,r.address);
 });
 await new Promise(resolve=>udp.bind(0,'127.0.0.1',resolve));
 host.setAdvertisement(new NethernetServerAdvertisement({levelName:'Nexus local',gameVersion:'1.26.51',protocol:2193}).toBuffer());
 try{
  await host.listen();
  const port=udp.address().port;
  const [rak,net]=await Promise.all([pingRaknet('127.0.0.1',port),pingNethernet('127.0.0.1')]);
  assert.deepEqual(rak,{transport:'raknet',protocol:2193});
  assert.equal(net.networkId,29777n);
  const server=await detectServer({serverHost:'127.0.0.1',serverPort:port,version:'26.52'});
  assert.equal(server.transport,'raknet');assert.equal(server.verified,true);
  const lan=await detectServer({serverHost:'127.0.0.1',serverPort:7551,version:'26.52'},{raknet:async()=>{throw Error('sin anuncio RakNet');}});
  assert.equal(lan.transport,'nethernet');assert.equal(lan.networkId,29777n);assert.ok(lan.verified);
  console.log('OK: ambos anuncios UDP reales, prioridad del puerto elegido y selección NetherNet compatible. Sin autenticación real.');
 }finally{udp.close();host.close();}
}
main().catch(e=>{console.error('Prueba local: '+e.message);process.exitCode=1;});
