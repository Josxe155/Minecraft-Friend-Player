'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {generateKeyPairSync}=require('node:crypto');
const {root}=require('./config');
const {showMicrosoftCode}=require('./bot');
// Same title/device flow used by bedrock-protocol; never accept passwords or tokens as input.
async function authenticateMicrosoft({account='nexus-bot',profilesFolder=path.join(root,'.data','auth'),logger=console,makeFlow}={}){
 fs.mkdirSync(profilesFolder,{recursive:true,mode:0o700});
 const factory=makeFlow||((username,cache,callback)=>{
  const {Authflow,Titles}=require('prismarine-auth');
  return new Authflow(username,cache,{flow:'live',authTitle:Titles.MinecraftNintendoSwitch,deviceType:'Nintendo'},callback);
 });
 logger.info('Paso 1 — Cuenta Microsoft/Xbox. Comprobando sesión guardada o solicitando el código oficial.');
 const flow=factory(account,profilesFolder,data=>showMicrosoftCode(data,logger));
 try{
  const token=await flow.getXboxToken();
  if(!token||typeof token.userHash!=='string'||!token.userHash||typeof token.XSTSToken!=='string'||!token.XSTSToken)throw Error('missing Xbox token');
 }catch(error){throw accountError(error,'Microsoft/Xbox');}
 logger.info('Cuenta Microsoft/Xbox vinculada. Ahora elige dónde jugará Nexus.');
 return flow;
}
function accountError(error,stage='Minecraft Bedrock'){
 const msg=String(error?.message||'');
 if(/expired_token|device code has expired|authentication failed, timed out|code.*expired/i.test(msg))return Object.assign(Error('El código oficial de Microsoft caducó. Vuelve a arrancar y autoriza el nuevo código; se conservará la sesión guardada.'),{code:'AUTH_EXPIRED'});
 return Object.assign(Error('No se confirmó la autorización de '+stage+'. Comprueba la cuenta del bot y los permisos de Minecraft; no se iniciará la conexión.'),{code:'AUTH_FAILED'});
}
function serializeAuthentication(flow,version){
 // Queue external auth calls only. Internal Authflow calls remain bound to the original
 // instance so nested Xbox/PlayFab requests do not deadlock on their own queue.
 let queue=Promise.resolve();
 const methods=new Set(['getXboxToken','getMinecraftBedrockChain','getMinecraftBedrockToken','getMinecraftBedrockServicesToken','getMinecraftBedrockMultiplayerToken','getPlayfabLogin','getMsaToken']);
 const wrappers=new Map();
 return new Proxy(flow,{get(target,name,receiver){
  if(name==='waitForAuthIdle')return ()=>queue;
  const value=Reflect.get(target,name,receiver);
  if(typeof value!=='function')return value;
  if(!methods.has(name))return value.bind(target);
  if(!wrappers.has(name))wrappers.set(name,(...args)=>{
   if(name==='getMinecraftBedrockToken'||name==='getMinecraftBedrockMultiplayerToken')args[1]={...(args[1]||{}),version};
   if(name==='getMinecraftBedrockServicesToken')args[0]={...(args[0]||{}),version};
   const next=queue.then(()=>value.apply(target,args));
   queue=next.then(()=>{},()=>{});
   return next;
  });
  return wrappers.get(name);
 }});
}
async function prepareMinecraftAuth(flow,version,{logger=console,makePublicKey=()=>generateKeyPairSync('ec',{namedCurve:'secp384r1'}).publicKey.export({type:'spki',format:'der'}).toString('base64')}={}){
 const serialized=serializeAuthentication(flow,version);
 logger.info('Verificando autorización de Minecraft Bedrock antes de conectar con el destino seleccionado. Si Microsoft solicita un código, complétalo ahora.');
 try{
  // Validate with an ephemeral key; the actual client later obtains a fresh token
  // bound to its own P-384 key without exposing or reusing this test credential.
  const result=await serialized.getMinecraftBedrockToken(makePublicKey(),{version});
  if(!Array.isArray(result?.chain)||result.chain.length<2||typeof result.token!=='string'||!result.token)throw Error('missing Minecraft token');
 }catch(error){throw accountError(error);}
 logger.info('Minecraft Bedrock: autorización confirmada. Ahora se buscará el destino seleccionado.');
 return serialized;
}
module.exports={authenticateMicrosoft,serializeAuthentication,prepareMinecraftAuth,accountError};
