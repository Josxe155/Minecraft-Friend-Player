'use strict';
try{
 const major=Number(process.versions.node.split('.')[0]);
 if(major<24)throw Error('Se requiere Node.js 24 o posterior.');
 const p=require('bedrock-protocol/package.json');
 const lib=require('bedrock-protocol');
 if(typeof lib.createClient!=='function')throw Error('La biblioteca no expone createClient.');
 console.log('Node.js '+process.version+' | bedrock-protocol '+p.version+' | importación correcta.');
 console.log('Sin iniciar sesión, sin conectarse a ningún mundo.');
}catch(e){console.error('Diagnóstico: '+e.message);process.exitCode=1;}
