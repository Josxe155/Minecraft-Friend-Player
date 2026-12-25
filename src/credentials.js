'use strict';
const {createPrivateKey}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
function parseServiceAccount(raw,projectId){
 let parsed;
 try{parsed=JSON.parse(raw);}catch{throw Error('El JSON de la cuenta de servicio no es válido.');}
 if(!parsed||parsed.type!=='service_account'||typeof parsed.project_id!=='string'||typeof parsed.client_email!=='string'||typeof parsed.private_key!=='string'||!parsed.client_email.includes('@'))throw Error('Se requiere un JSON de cuenta de servicio de Firebase Admin, no la configuración de una app web.');
 if(projectId&&parsed.project_id!==projectId)throw Error('La cuenta de servicio pertenece a otro proyecto Firebase.');
 try{const key=createPrivateKey(parsed.private_key);if(key.asymmetricKeyType!=='rsa')throw Error();}catch{throw Error('La clave privada de la cuenta de servicio no es válida.');}
 // Preserve only the attributes required by Firebase Admin.
 return {type:'service_account',project_id:parsed.project_id,client_email:parsed.client_email,private_key:parsed.private_key};
}
function credentialPath(value,root){
 return path.resolve(root,String(value).replace(/^~[/\\]/,os.homedir()+path.sep));
}
function loadServiceAccount(value,root,projectId){
 let raw;
 try{raw=fs.readFileSync(credentialPath(value,root),'utf8');}catch{throw Error('No se pudo leer el JSON privado de Firebase. Comprueba la ruta y los permisos.');}
 return parseServiceAccount(raw,projectId);
}
module.exports={parseServiceAccount,credentialPath,loadServiceAccount};
