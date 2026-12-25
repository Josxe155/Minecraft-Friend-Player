'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {isIPv4,isIP}=require('node:net');
const root=path.resolve(__dirname,'..');
const {normalizeVersion,DEFAULT_VERSION}=require('./versions');
const DEFAULT_FIREBASE_PROJECT='minecraft-friend-player';
const DEFAULT_FIREBASE_URL='https://minecraft-friend-player-default-rtdb.firebaseio.com/';
function defaultFirebaseUrl(projectId){return projectId===DEFAULT_FIREBASE_PROJECT?DEFAULT_FIREBASE_URL:'';}
function checkConfig(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('La configuración debe ser un objeto JSON.');
 const clean=(key,max=100)=>{const v=value[key];if(v==null)return '';if(typeof v!=='string'||v.length>max||/[\x00-\x1f\x7f]/.test(v))throw Error('Configuración inválida: '+key);return v.trim();};
 const connection=clean('connection');if(!['friend','lan','server'].includes(connection))throw Error('connection debe ser friend, lan o server.');
 const account=clean('account')||'nexus-bot';
 const friendHost=clean('friendHost'),worldName=clean('worldName'),version=normalizeVersion(clean('version'))||DEFAULT_VERSION,lanHost=clean('lanHost');
 const serverHost=clean('serverHost',253),serverPort=value.serverPort??19132;
 if(!Number.isInteger(serverPort)||serverPort<1||serverPort>65535)throw Error('Puerto del servidor inválido.');
 if(connection==='server'&&(!serverHost||(!isIP(serverHost)&&!(/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(serverHost)&&!serverHost.includes('..')))))throw Error('Indica el dominio o IP del servidor, sin URL ni contraseña.');
 if(connection==='server'&&/^(?:www\.)?aternos\.me$/i.test(serverHost))throw Error('Introduce la dirección completa de TU servidor Aternos (nombre.aternos.me), no aternos.me.');
 const worldSeed=clean('worldSeed',25);if(worldSeed){try{if(!/^-?\d{1,19}$/.test(worldSeed)||BigInt(worldSeed)<-(1n<<63n)||BigInt(worldSeed)>=(1n<<63n))throw Error();}catch{throw Error('Semilla no válida: usa el número de 64 bits de tu mundo.');}}
 const owner=clean('owner'),botAlias='Nexus';
 const firebaseProjectId=clean('firebaseProjectId')||DEFAULT_FIREBASE_PROJECT,firebaseCredentialPath=clean('firebaseCredentialPath',500),firebaseDatabaseUrl=clean('firebaseDatabaseUrl',300)||defaultFirebaseUrl(firebaseProjectId);
 if(firebaseDatabaseUrl){let url;try{url=new URL(firebaseDatabaseUrl);}catch{throw Error('URL de Realtime Database no válida.');}
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||url.pathname!=='/'||!/(?:\.firebaseio\.com|\.firebasedatabase\.app)$/.test(url.hostname))throw Error('Usa la URL HTTPS oficial de Realtime Database.');
 }
 if(firebaseProjectId&&!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(firebaseProjectId))throw Error('ID de proyecto Firebase no válido.');
 if(!/^[\p{L}\p{N} _-]{1,32}$/u.test(botAlias))throw Error('Alias del bot no válido.');
 const chatAccess=clean('chatAccess')||'owner';if(!['owner','mentions'].includes(chatAccess))throw Error('chatAccess inválido.');
 if(version&&!/^\d+\.\d+(?:\.\d+)?$/.test(version))throw Error('version no válida.');
 const lanTransport=clean('lanTransport')||'nethernet';if(!['nethernet','raknet'].includes(lanTransport))throw Error('Transporte LAN inválido.');
 const lanPort=value.lanPort??19132;if(!Number.isInteger(lanPort)||lanPort<1||lanPort>65535)throw Error('lanPort no válido.');
 if(connection==='lan'&&(!isIPv4(lanHost)||!(/^(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/.test(lanHost))))throw Error('Indica una IP IPv4 privada del anfitrión, por ejemplo 127.0.0.1 o 192.168.1.20.');
 if(value.autoReconnect&&connection==='friend'&&!(friendHost&&worldName))throw Error('La reconexión automática exige anfitrión y mundo exactos.');
 return {account,connection,friendHost,worldName,version,lanHost,lanPort,lanTransport,serverHost,serverPort,worldSeed,autoReconnect:value.autoReconnect===true,owner,botAlias,chatAccess,firebaseProjectId,firebaseCredentialPath,firebaseDatabaseUrl,groqFreePlanConfirmed:value.groqFreePlanConfirmed===true,profilesFolder:path.join(root,'.data','auth')};
}
function loadConfig(file=path.join(root,'config.local.json')){
 try{return checkConfig(JSON.parse(fs.readFileSync(file,'utf8')));}
 catch(err){if(err.code==='ENOENT')throw Error('Copia config.example.json a config.local.json y configura el modo. No publiques config.local.json ni .data/.');throw err;}
}
module.exports={root,checkConfig,loadConfig,DEFAULT_FIREBASE_PROJECT,DEFAULT_FIREBASE_URL,defaultFirebaseUrl};
