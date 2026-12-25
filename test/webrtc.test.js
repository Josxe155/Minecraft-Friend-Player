'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {once}=require('node:events');
const {RTCPeerConnection}=require('werift');
const {installWebRTC}=require('../src/webrtc');
const os=require('node:os');

function peer(opts={}){
 const nethernet={webrtc:{RTCPeerConnection}};
 installWebRTC(nethernet);
 return new nethernet.webrtc.RTCPeerConnection({iceServers:[],...opts});
}

test('NetherNet uses actual UDP, DTLS and both SCTP channels on a real link', {timeout:15000}, async()=>{
 const options={iceUseIpv4:false,iceUseIpv6:false,iceAdditionalHostAddresses:['127.0.0.1']};
 const a=peer(options), b=peer(options);
 try{
  const reliable=a.createDataChannel('ReliableDataChannel',{ordered:true});
  const unreliable=a.createDataChannel('UnreliableDataChannel',{ordered:false,maxRetransmits:0});
  const channels=[];
  b.ondatachannel=({channel})=>{
   channels.push(channel);
   channel.onmessage=({data})=>channel.send(data);
  };
  const result=new Promise((resolve,reject)=>{
   reliable.onopen=()=>{try{reliable.send(Buffer.from('conexión real'))}catch(e){reject(e)}};
   reliable.onmessage=({data})=>resolve(Buffer.from(data).toString());
  });
  await a.setLocalDescription(await a.createOffer());
  await b.setRemoteDescription(a.localDescription);
  await b.setLocalDescription(await b.createAnswer());
  await a.setRemoteDescription(b.localDescription);
  assert.equal(await result,'conexión real');
  assert.equal(channels.length,2);
  assert.equal(channels.find(c=>c.label===unreliable.label).ordered,false);
  assert.equal(channels.find(c=>c.label===unreliable.label).maxRetransmits,0);
  assert.equal(a.connectionState,'connected');
  assert.equal(b.connectionState,'connected');
  assert.equal(a.getConfiguration().iceUseDefaultStunServer,false);
 }finally{await Promise.allSettled([a.close(),b.close()]);}
});

test('cada candidato enumerado utiliza un socket UDP ligado a su NIC real (#814)',{timeout:10000},async t=>{
 const required=process.env.MFP_REQUIRE_NIC_TEST==='1';
 let list;
 try{list=os.networkInterfaces()}catch(e){if(required)throw e;return t.skip('El entorno restringe la enumeración de NIC; la prueba física de canales sigue ejecutándose.')}
 if(required)assert.ok(list['mfp-lab0']?.length>=2,'Se necesitan dos direcciones reales en la NIC de laboratorio');
 const p=peer({iceUseIpv6:false});
 try{
  p.createDataChannel('ReliableDataChannel');
  await p.setLocalDescription(await p.createOffer());
  const all=p.iceTransports[0].connection.protocols.filter(x=>x.localCandidate?.type==='host');
  if(required)assert.ok(all.length>=2,'Se deben detectar al menos dos candidatos');
  for(const pr of all)assert.equal(pr.getExtraInfo()[0],pr.localCandidate.host);
 }finally{await p.close();}
});
