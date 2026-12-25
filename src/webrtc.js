'use strict';

// NetherNet 1.1.2 pins Werift 0.24.4, whose host candidates can advertise
// a NIC address that its UDP socket is not bound to (upstream #814/#847).
// A modern Werift release contains that fix and correctly encodes the
// unordered/retransmit DCEP flag and closes SCTP before DTLS. Do not use
// NetherNet's private 0.24.4 monkey patches with the newer implementation.
function installWebRTC(peer,{PeerConnection=require('werift').RTCPeerConnection,logger=console}={}){
 if(!peer?.webrtc)throw Error('Transporte WebRTC no disponible.');
 if(peer.rtcConnection||peer._connecting||peer.running)throw Error('WebRTC debe configurarse antes de negociar.');
 peer.webrtc={...peer.webrtc,RTCPeerConnection:class MinecraftPeerConnection extends PeerConnection{
  constructor(options={}){
   super({...options,bundlePolicy:'max-bundle',iceUseTcp:false,iceUseDefaultStunServer:false,iceGatheringCompletion:'blocking'});
  }
  async setRemoteDescription(description){
   await super.setRemoteDescription(description);
   if(!this.sctp)throw Error('NetherNet requiere una descripción de canales SCTP.');
  }
 }};
 if(typeof peer.failNegotiation==='function'){
  const original=peer.failNegotiation;
  peer.failNegotiation=function(networkId,code){
   if(Number(code)===9){
    const rtc=this.rtcConnection;
    const ice=rtc?.iceConnectionState||'desconocido';
    const connection=rtc?.connectionState||'desconocido';
    const sctp=rtc?.sctp?.state||'desconocido';
    logger.warn?.('NetherNet: respuesta recibida; ICE='+ice+'; WebRTC='+connection+'; SCTP='+sctp+'.');
   }
   return original.call(this,networkId,code);
  };
 }
 return peer;
}
module.exports={installWebRTC};
