'use strict';
// Bedrock 3.62.0's generic ping imports native RakNet even for Nethernet.
// Use its JavaScript Nethernet implementation directly. Never scan arbitrary peers.
const {protocolVersionFor}=require('./versions');
async function discoverLan(config,{signal,makeClient=options=>new (require('bedrock-protocol/src/nethernet').NethernetClient)(options),versions=()=>require('bedrock-protocol/src/options').Versions,timeoutMs=12000}={}){
 signal?.throwIfAborted();
 const client=makeClient({host:config.lanHost,webrtcBackend:'werift'});
 try{
  const ad=await client.ping(timeoutMs,{signal});
  signal?.throwIfAborted();
  if(!ad||typeof ad.networkId!=='bigint'||ad.networkId<=0n)throw Error('El mundo LAN no anunció un identificador válido.');
  // Version 4 advertisements do not contain trustworthy protocol metadata.
  if(ad.version!==4&&Number(ad.protocol)!==versions()[protocolVersionFor(config.version)])throw Error('La versión anunciada del mundo LAN no coincide con la configurada.');
  return {networkId:ad.networkId,worldName:typeof ad.levelName==='string'?ad.levelName.slice(0,100):''};
 }finally{client.close();}
}
module.exports={discoverLan};
