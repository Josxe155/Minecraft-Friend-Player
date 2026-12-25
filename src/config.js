'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const {normalizeVersion,DEFAULT_VERSION}=require('./versions');
function checkConfig(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('La configuración debe ser un objeto JSON.');
 const clean=(key,max=100)=>{const v=value[key];if(v==null)return '';if(typeof v!=='string'||v.length>max||/[\x00-\x1f\x7f]/.test(v))throw Error('Configuración inválida: '+key);return v.trim();};
 const connection=clean('connection');if(!['friend','lan'].includes(connection))throw Error('connection debe ser friend o lan (no un servidor dedicado).');
 const account=clean('account');if(!account)throw Error('Indica un alias local para la cuenta del bot.');
 const friendHost=clean('friendHost'),worldName=clean('worldName'),version=normalizeVersion(clean('version'))||DEFAULT_VERSION,lanHost=clean('lanHost');
 const owner=clean('owner'),botAlias=clean('botAlias')||'Friend';
 const firebaseProjectId=clean('firebaseProjectId'),firebaseCredentialPath=clean('firebaseCredentialPath',500),firebaseDatabaseUrl=clean('firebaseDatabaseUrl',300);
 if(firebaseDatabaseUrl){let url;try{url=new URL(firebaseDatabaseUrl);}catch{throw Error('URL de Realtime Database no válida.');}
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||url.pathname!=='/'||!/(?:\.firebaseio\.com|\.firebasedatabase\.app)$/.test(url.hostname))throw Error('Usa la URL HTTPS oficial de Realtime Database.');
 }
 if(firebaseProjectId&&!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(firebaseProjectId))throw Error('ID de proyecto Firebase no válido.');
 if(!/^[\p{L}\p{N} _-]{1,32}$/u.test(botAlias))throw Error('Alias del bot no válido.');
 const chatAccess=clean('chatAccess')||'owner';if(!['owner','mentions'].includes(chatAccess))throw Error('chatAccess inválido.');
 if(version&&!/^\d+\.\d+(?:\.\d+)?$/.test(version))throw Error('version no válida.');
 const lanPort=value.lanPort??19132;if(!Number.isInteger(lanPort)||lanPort<1||lanPort>65535)throw Error('lanPort no válido.');
 if(connection==='lan'&&!lanHost)throw Error('Indica la dirección LAN del anfitrión, no un servidor público.');
 if(value.autoReconnect&&connection==='friend'&&!(friendHost&&worldName))throw Error('La reconexión automática exige anfitrión y mundo exactos.');
 return {account,connection,friendHost,worldName,version,lanHost,lanPort,autoReconnect:value.autoReconnect===true,owner,botAlias,chatAccess,firebaseProjectId,firebaseCredentialPath,firebaseDatabaseUrl,groqFreePlanConfirmed:value.groqFreePlanConfirmed===true,profilesFolder:path.join(root,'.data','auth')};
}
function loadConfig(file=path.join(root,'config.local.json')){
 try{return checkConfig(JSON.parse(fs.readFileSync(file,'utf8')));}
 catch(err){if(err.code==='ENOENT')throw Error('Copia config.example.json a config.local.json y configura el modo. No publiques config.local.json ni .data/.');throw err;}
}
module.exports={root,checkConfig,loadConfig};
