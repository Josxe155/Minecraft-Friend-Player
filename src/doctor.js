'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {root,loadConfig}=require('./config');
const {assertSupported}=require('./versions');
const {loadServiceAccount}=require('./credentials');
const {nethernetCapability}=require('./network-diagnostics');
function main(){
 const major=Number(process.versions.node.split('.')[0]);
 if(major<24)throw Error('Se requiere Node.js 24 o posterior.');
 const p=require('bedrock-protocol/package.json');
 const lib=require('bedrock-protocol');
 if(typeof lib.createClient!=='function'||typeof require('bedrock-protocol/src/nethernet').NethernetClient!=='function')throw Error('Biblioteca Bedrock incompleta.');
 if(typeof require('prismarine-registry')!=='function')throw Error('Registro de bloques no disponible.');
 require('firebase-admin/app');require('firebase-admin/firestore');require('firebase-admin/database');
 console.log('Node.js '+process.version+' | '+process.platform+'/'+process.arch+' | bedrock-protocol '+p.version);
 const {RTCPeerConnection}=require('werift');
 if(typeof RTCPeerConnection!=='function')throw Error('WebRTC no está disponible.');
 console.log('Transporte: NetherNet WebRTC moderno y RakNet JS instalados.');
 const capability=nethernetCapability();
 if(capability.available)console.log('NetherNet: interfaces de red accesibles para WebRTC.');
 else console.warn('NetherNet: '+capability.reason+' La negociación WebRTC puede fallar aunque el anuncio UDP responda. Si ocurre, prueba en otro dispositivo o entorno compatible.');
 const stat=fs.statfsSync(root);
 console.log('Espacio disponible: '+Math.round(stat.bavail*stat.bsize/1048576)+' MiB | RAM total visible: '+Math.round(os.totalmem()/1048576)+' MiB');
 if(fs.existsSync(path.join(root,'config.local.json'))){
  const cfg=loadConfig();assertSupported(cfg.version);
  if(cfg.firebaseCredentialPath&&!process.env.GOOGLE_APPLICATION_CREDENTIALS)loadServiceAccount(cfg.firebaseCredentialPath,root,cfg.firebaseProjectId);
  console.log('Configuración local válida | '+cfg.connection+' | versión '+cfg.version);
  if(!cfg.firebaseProjectId||!cfg.firebaseDatabaseUrl)throw Error('Faltan datos del proyecto Firebase.');
 }else console.log('Configuración privada pendiente: ejecuta start.js --setup.');
 console.log('Diagnóstico sin iniciar sesión ni conectarse a ningún mundo.');
}
if(require.main===module)try{main();}catch(e){console.error('Diagnóstico: '+e.message);process.exitCode=1;}
module.exports={main};
