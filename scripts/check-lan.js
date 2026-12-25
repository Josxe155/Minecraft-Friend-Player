'use strict';
// A local UDP fixture, *not* a Minecraft world or a Microsoft login.
// Do not run while another app occupies UDP 7551 on this device.
const {Server}=require('nethernet');
const {NethernetServerAdvertisement}=require('bedrock-protocol/src/nethernet/advertisement');
const {discoverLan}=require('../src/lan');
async function main(){
 const host=new Server({host:'127.0.0.1',networkId:19777n,webrtcBackend:'werift'});
 host.setAdvertisement(new NethernetServerAdvertisement({levelName:'MFP local test',gameVersion:'1.26.51',protocol:2193}).toBuffer());
 await host.listen();
 try{
  const ad=await discoverLan({lanHost:'127.0.0.1',version:'26.52'},{timeoutMs:3000});
  if(ad.networkId!==19777n||ad.worldName!=='MFP local test')throw Error('Anuncio UDP inesperado.');
  console.log('Detección UDP local correcta (Nethernet JS, sin Microsoft ni mundo real).');
 }finally{host.close();}
}
main().catch(e=>{console.error('Prueba LAN local: '+e.message);process.exitCode=1;});
