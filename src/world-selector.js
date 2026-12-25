'use strict';
const readline=require('node:readline/promises');
const {compatibleVersion}=require('./versions');
const norm=v=>String(v||'').normalize('NFKC').trim().toLowerCase();
function summarize(s){
 const p=s?.customProperties||{};
 return {host:String(p.hostName||'(sin nombre)').slice(0,80),world:String(p.worldName||'(sin nombre)').slice(0,80),version:String(p.version||'(sin versión)').slice(0,40)};
}
async function selectWorld(sessions,{friendHost='',worldName='',version='',choose=null}={}){
 if(!Array.isArray(sessions)||!sessions.length)throw Error('No hay mundos de amigos disponibles. Abre el mundo y comprueba la amistad y permisos.');
 const list=sessions.filter(s=>{
  const p=summarize(s);
  return (!friendHost||norm(p.host)===norm(friendHost))&&(!worldName||norm(p.world)===norm(worldName))&&(!version||compatibleVersion(version,p.version));
 });
 if(!list.length)throw Error('El mundo configurado no está disponible o no coincide con la versión; no se intentará otro mundo.');
 if(friendHost&&worldName&&list.length===1)return list[0];
 if(typeof choose!=='function')throw Error('No se puede elegir el mundo sin confirmación. Configura friendHost y worldName exactos.');
 const index=await choose(list.map(summarize));
 if(!Number.isInteger(index)||index<0||index>=list.length)throw Error('Selección inválida; conexión cancelada.');
 return list[index];
}
async function chooseInteractively(list){
 if(!process.stdin.isTTY)throw Error('No hay terminal interactiva. Configura el anfitrión y mundo exactos.');
 console.log('Mundos disponibles para tu cuenta:');
 list.forEach((s,i)=>console.log((i+1)+'. '+s.host+' — '+s.world+' ('+s.version+')'));
 const rl=readline.createInterface({input:process.stdin,output:process.stdout});
 try{const raw=(await rl.question('Número del mundo (0 para cancelar): ')).trim();return /^\d+$/.test(raw)?Number(raw)-1:-1;}
 finally{rl.close();}
}
module.exports={summarize,selectWorld,chooseInteractively};
