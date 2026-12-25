'use strict';
const fs=require('node:fs');
const path=require('node:path');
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
 }catch{throw Error('No se confirmó el inicio de sesión Microsoft/Xbox. Comprueba la cuenta y el código oficial y vuelve a iniciar.');}
 logger.info('Cuenta Microsoft/Xbox vinculada. Ahora elige dónde jugará Nexus.');
 return flow;
}
module.exports={authenticateMicrosoft};
