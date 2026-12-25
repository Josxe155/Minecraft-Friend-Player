'use strict';
const readline=require('node:readline/promises');
const DEFAULT_VERSION='1.26.52';
function normalizeVersion(input,{session=false}={}){
 let v=String(input??'').trim();
 if(!v)return '';
 // Public Bedrock release labels omit the leading 1. from 26.0 onward.
 if(/^\d{2}\.\d+(?:\.\d+)?$/.test(v))v='1.'+v;
 if(session&&/^1\.\d+\.\d+\.\d+$/.test(v))v=v.split('.').slice(0,3).join('.');
 if(!/^1\.\d+\.\d+$/.test(v))throw Error('Versión no válida. Ejemplo: 26.52 o 1.26.52.');
 return v;
}
function protocolVersionFor(input){
 const v=normalizeVersion(input);
 // 26.50–26.52 share protocol 2193; minecraft-data calls that schema 1.26.51.
 return ['1.26.50','1.26.52'].includes(v)?'1.26.51':v;
}
function compatibleVersion(requested,reported){
 try{return protocolVersionFor(requested)===protocolVersionFor(normalizeVersion(reported,{session:true}));}catch{return false;}
}
function assertSupported(version,versions=require('bedrock-protocol/src/options').Versions){
 const protocol=protocolVersionFor(version);
 if(!Object.prototype.hasOwnProperty.call(versions,protocol))throw Error('Versión de Bedrock no admitida por las dependencias instaladas: '+version+'. No se cambiará automáticamente.');
 return protocol;
}
async function askVersion(current,{input=process.stdin,output=process.stdout,enabled=input.isTTY||process.env.MFP_PROMPT_VERSION==='1',validate=assertSupported,timeoutMs=30000}={}){
 current=normalizeVersion(current)||DEFAULT_VERSION;
 validate(current);
 if(!enabled)return current;
 const rl=readline.createInterface({input,output});
 const controller=new AbortController();
 const ask=async label=>{
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{return await rl.question(label,{signal:controller.signal});}
  finally{clearTimeout(timer);}
 };
 try{
  const yes=(await ask('Versión actual '+current+'. ¿Quieres cambiar de versión? (s/N, 30 s): ')).trim().toLowerCase();
  if(!['s','si','sí','y','yes'].includes(yes))return current;
  const next=normalizeVersion(await ask('Introduce la versión (ej. 26.60): '));
  if(!next)return current;
  validate(next);return next;
 }catch(error){
  if(error.name==='AbortError'||error.code==='ERR_USE_AFTER_CLOSE')return current;
  output.write('No se cambió la versión: '+error.message+'\n');return current;
 }finally{rl.close();}
}
module.exports={DEFAULT_VERSION,normalizeVersion,protocolVersionFor,compatibleVersion,assertSupported,askVersion};
