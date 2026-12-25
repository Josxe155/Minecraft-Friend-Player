'use strict';
const readline=require('node:readline/promises');
const {compatibleVersion}=require('./versions');
const norm=v=>String(v||'').normalize('NFKC').trim().toLowerCase();
function worldWaiting(message){const error=Error(message);error.code='WORLD_WAITING';return error;}
function display(value,fallback,max){return String(value||fallback).replace(/[\x00-\x1f\x7f-\x9f]/g,' ').trim().slice(0,max)||fallback;}
function summarize(s){
 const p=s?.customProperties||{};
 return {host:display(p.hostName,'(sin nombre)',80),world:display(p.worldName,'(sin nombre)',80),version:display(p.version,'(sin versión)',40)};
}
async function selectWorld(sessions,{friendHost='',worldName='',version='',choose=null}={}){
 if(!Array.isArray(sessions))throw Error('Xbox devolvió una lista de mundos inválida.');
 if(!sessions.length)throw worldWaiting('No hay mundos de amigos disponibles. Abre el mundo y comprueba la amistad y permisos.');
 const candidates=sessions.filter(s=>{
  const p=summarize(s);
  return (!friendHost||norm(p.host)===norm(friendHost))&&(!worldName||norm(p.world)===norm(worldName));
 });
 if(!candidates.length)throw worldWaiting('El mundo configurado no está disponible; no se intentará otro mundo.');
 const list=candidates.filter(s=>!version||compatibleVersion(version,summarize(s).version));
 if(!list.length)throw Error('El mundo configurado no coincide con la versión seleccionada; no se intentará otro mundo.');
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
