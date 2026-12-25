'use strict';

// bedrock-protocol 3.62.0 uses the same NetherNet network ID for both
// legacy signalling and JSON-RPC. Retail type-7 worlds also advertise a
// separate Player Messaging UUID (PmsgId). Never send raw IDs or SDP to logs.
const {installWebRTC}=require('./webrtc');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';

function routeFor(connections,networkId){
 const matches=Array.isArray(connections)?connections.filter(c=>c&&String(c.NetherNetId)===String(networkId)):[];
 const modern=matches.find(c=>Number(c.ConnectionType)===7&&validUuid(c.PmsgId));
 if(modern)return {protocol:'jsonrpc',recipient:modern.PmsgId,networkId:String(networkId)};
 // Compatibility with older/third-party servers that publish only an ID.
 return {protocol:'legacy',networkId:String(networkId),missingMessagingId:matches.some(c=>Number(c.ConnectionType)===7)};
}

function attachFriendTransport(client,logger=console){
 client.prependOnceListener('connect_allowed',()=>{
  const peer=client.connection?.nethernet;
  const options=client.options?.nethernet;
  if(!peer||!options||typeof peer.connect!=='function')return;
  if(peer.webrtc)installWebRTC(peer,{logger});
  const route=routeFor(client.nethernet?.session?.current?.properties?.custom?.SupportedConnections,options.networkId);
  if(route.protocol==='jsonrpc'){
   options._signallingProtocol='jsonrpc';
   logger.info('NetherNet: mundo tipo 7; señalización JSON-RPC y destinatario de mensajería confirmados.');
  }else if(route.missingMessagingId){
   logger.warn('NetherNet: el anuncio tipo 7 no incluye un identificador de mensajería válido; se conserva la ruta compatible de la biblioteca.');
  }else logger.info('NetherNet: señalización clásica del mundo.');
  // The outer Bedrock deadline alone does not extend the separate 15s
  // NetherNet offer deadline (which includes gathering local ICE candidates).
  if(typeof peer.responseTimeoutMs==='number')peer.responseTimeoutMs=40000;
  if(typeof peer.inactivityTimeoutMs==='number')peer.inactivityTimeoutMs=12000;
  const original=peer.connect;
  peer.connect=function(...args){
   const signalling=client.nethernet?.signalling;
   const send=this.signalHandler;
   let offerSent=false,answerReceived=false,connected=false,localCandidates=0,remoteCandidates=0;
   const start=Date.now();
   logger.info('NetherNet: canal de señalización listo; iniciando negociación WebRTC.');
   if(route.protocol==='jsonrpc'){
    // The outer service routes messages by PmsgId; the inner WebRTC
    // handshake still uses the original 64-bit NetherNet network ID.
    signalling?.prependListener('signal',signal=>{
     if(String(signal.networkId).toLowerCase()===route.recipient.toLowerCase())signal.networkId=route.networkId;
    });
   }
   if(typeof send==='function')this.signalHandler=function(signal){
    const outgoing=route.protocol==='jsonrpc'&&String(signal.networkId)===route.networkId?
     Object.assign(Object.create(Object.getPrototypeOf(signal)),signal,{networkId:route.recipient}):signal;
    const result=send.call(this,outgoing);
    if(signal.type==='CONNECTREQUEST'){
     offerSent=true;
     logger.info('NetherNet: oferta WebRTC enviada; esperando respuesta del anfitrión.');
    }else if(signal.type==='CANDIDATEADD')localCandidates++;
    return result;
   }.bind(this);
   if(typeof this.handleSignal==='function'){
    const receive=this.handleSignal;
    this.handleSignal=function(signal){
     const expected=typeof this.isExpectedSignal==='function'&&this.isExpectedSignal(signal);
     if(expected&&signal.type==='CONNECTRESPONSE'){
      answerReceived=true;
      logger.info('NetherNet: respuesta del anfitrión recibida; comprobando ruta WebRTC.');
     }else if(expected&&signal.type==='CANDIDATEADD')remoteCandidates++;
     return receive.call(this,signal);
    };
   }
   if(typeof this.failNegotiation==='function'){
    const fail=this.failNegotiation;
    this.failNegotiation=function(networkId,code){
     if(Number(code)===14)logger.warn('NetherNet: el plazo de respuesta se agotó localmente.');
     return fail.call(this,networkId,code);
    };
   }
   this.once('disconnect',()=>{
    if(connected)return;
    logger.warn('NetherNet diagnóstico: '+Math.round((Date.now()-start)/1000)+' s; oferta '+(offerSent?'enviada':'no enviada')+'; respuesta '+(answerReceived?'recibida':'no recibida')+'; candidatos locales/remotos '+localCandidates+'/'+remoteCandidates+'.');
   });
   this.once('connected',()=>{connected=true;logger.info('NetherNet: enlace WebRTC establecido.');});
   return original.apply(this,args);
  };
 });
}
module.exports={routeFor,attachFriendTransport};
