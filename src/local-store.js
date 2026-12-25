'use strict';
const fs=require('node:fs');
const path=require('node:path');
function readObject(file){try{const v=JSON.parse(fs.readFileSync(file,'utf8'));return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch(err){if(err.code==='ENOENT')return {};throw Error('No se pudo leer el archivo local; no se sobrescribirá automáticamente.');}}
function atomicWrite(file,value){
 fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
 const tmp=file+'.'+process.pid+'.tmp';try{fs.writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{mode:0o600});fs.renameSync(tmp,file);}finally{try{fs.unlinkSync(tmp);}catch{}}
}
module.exports={readObject,atomicWrite};
