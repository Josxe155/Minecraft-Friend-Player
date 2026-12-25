'use strict';
// Official BDS, real loopback UDP/TCP, local offline test identity only.
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs');
const path=require('node:path');
const {checkConfig}=require('../src/config');
const {BedrockBot}=require('../src/bot');
const {setTimeout:sleep}=require('node:timers/promises');
const cwd=path.resolve(process.env.BDS_PATH||'');
if(!process.env.BDS_PATH||!fs.existsSync(path.join(cwd,'bedrock_server')))throw Error('BDS_PATH must point to official Bedrock Dedicated Server');
const host=process.env.BDS_LAB_HOST||'127.0.0.1';
const port=Number(process.env.BDS_LAB_PORT||25132);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid lab port');
if(host!=='127.0.0.1'&&!Object.values(require('node:os').networkInterfaces()).flat().some(x=>x?.address===host&&x.family==='IPv4'))throw Error('Laboratory must target a local interface only');
const origin='http://'+host+':'+port;
const server=spawn(path.join(cwd,'bedrock_server'),[],{cwd,env:{...process.env,LD_LIBRARY_PATH:cwd},stdio:['pipe','pipe','pipe']});
server.stdin.on('error',()=>{});
const log=fs.createWriteStream(path.join(cwd,'mfp-physical-server.log'));
let readyResolve,readyReject;
const ready=new Promise((r,j)=>{readyResolve=r;readyReject=j;});
let serverLog='';
function consume(buffer){const s=buffer.toString();serverLog+=s;log.write(s);if(serverLog.includes('Server started.'))readyResolve();for(const line of s.split('\n'))if(/Server started|Version:|Accepting clients on|Player connected|Player disconnected|NetherNet|WebRTC|Failed/i.test(line))console.log('BDS',line.trim());}
server.stdout.on('data',consume);server.stderr.on('data',consume);server.once('error',readyReject);server.once('exit',code=>readyReject(Error('BDS terminó '+code)));
let bot;
const timeout=ms=>new Promise((_,reject)=>{const id=setTimeout(()=>reject(Error('Plazo máximo de laboratorio')),ms);id.unref();});
(async()=>{
 try{
  await Promise.race([ready,timeout(25000)]);
  const response=await fetch(origin+'/v1/join',{signal:AbortSignal.timeout(5000)});
  console.log('BDS HTTP real:',response.status,(await response.text()).slice(0,200));
  let resolveToken;
  const tokenPromise=new Promise(r=>resolveToken=r);
  const cfg=checkConfig({connection:'server',serverHost:host,serverPort:port,version:'26.52',account:'NexusLab',owner:'NexusLab'});
  bot=new BedrockBot(cfg,{authflow:{getMinecraftBedrockToken:()=>tokenPromise},logger:console});
  const events=[];
  bot.on('disconnected',r=>{events.push('disconnect:'+r);console.log('LAB desconexión',r);});
  const spawned=once(bot,'spawn');
  const client=await bot.start();
  // Authentication is deliberately offline, on our own loopback BDS only.
  // Generate the same self-signed offline chain used by upstream vanilla tests.
  client.options.offline=true;
  client.prependOnceListener('session',()=>{client.accessToken=[];client.createClientChain(null,true);});
  const peer=client.connection.nethernet;
  if(!peer.http||peer.http.url.hostname!==host)throw Error('Ruta HTTP local incorrecta');
  peer.http.onServerKey=(fingerprint,actualOrigin)=>{
   if(actualOrigin!==origin)return false;
   console.log('LAB clave operador de nuestro BDS local verificada:',/^sha256:[a-f0-9]{64}$/.test(fingerprint));return true;
  };
  // The cloud shell cannot enumerate network interfaces. Use only the real
  // loopback address, through Werift's documented configuration, no fake ICE.
  if(process.env.MFP_LAB_LOOPBACK==='1'){
   const NativePeer=peer.webrtc.RTCPeerConnection;
   peer.webrtc={...peer.webrtc,RTCPeerConnection:class extends NativePeer{
    constructor(opts){super({...opts,iceUseIpv4:false,iceUseIpv6:false,iceAdditionalHostAddresses:['127.0.0.1']});}
   }};
  }
  const handle=peer.handleAnswer;
  peer.handleAnswer=function(s){
   const rtc=this.rtcConnection;
   const candidateTypes=x=>[...String(x||'').matchAll(/^a=candidate:.*\btyp (host|srflx|prflx|relay)\b/gm)].map(m=>m[1]);
   console.log('LAB candidatos',JSON.stringify([candidateTypes(rtc.localDescription?.sdp),candidateTypes(s.data)]));
   for(const k of ['onconnectionstatechange','oniceconnectionstatechange']){
    const old=rtc[k];rtc[k]=(...args)=>{console.log('LAB ICE/RTC',rtc.iceConnectionState,rtc.connectionState);return old?.apply(rtc,args);};
   }
   return handle.call(this,s);
  };
  const fail=peer.failNegotiation;peer.failNegotiation=function(id,code){console.log('LAB error NetherNet',code);return fail.call(this,id,code);};
  peer.on('error',e=>console.log('LAB peer error',String(e.message).slice(0,200)));
  client.on('join',()=>console.log('LAB JOIN'));
  client.on('start_game',()=>console.log('LAB START_GAME'));
  const keys=client.ecdhKeyPair;
  const jwt=require('jsonwebtoken');
  const dummy=jwt.sign({extraData:{displayName:'NexusLab',identity:'adfcf5ca-206c-404a-aec4-f59fff264c9b',XUID:'0'}},keys.privateKey,{algorithm:'ES384'});
  resolveToken({chain:[dummy,dummy],token:''});
  await Promise.race([spawned,once(bot,'disconnected').then(([r])=>{throw Error('Desconexión '+r)}),timeout(65000)]);
  console.log('LAB SPAWN CONFIRMADO',JSON.stringify(bot.status()));
  await sleep(2000);
  if(!/Player connected:.*NexusLab/i.test(serverLog)||!/Player Spawned:.*NexusLab/i.test(serverLog))throw Error('BDS no registró la entrada física');
  console.log('LAB ÉXITO: servidor y cliente confirman entrada física.');
 }catch(e){console.error('LAB FALLÓ:',e.message);process.exitCode=1;}
 finally{bot?.stop();try{server.stdin.write('stop\n')}catch{};await Promise.race([once(server,'exit').catch(()=>{}),sleep(5000)]);if(server.exitCode===null)server.kill('SIGTERM');log.end();}
})();
