'use strict';
const norm=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
const display=v=>v??'sin datos';
function describeCommand(input,state){
 const command=norm(input);
 if(['ayuda','help','comandos'].includes(command))return 'Estado, salud, inventario, recursos, hora, ubicación. Owner: sígueme, quieto, tala, mina, construye, consigue 16 troncos, objetivo. Info: wiki, Chunk Base.';
 if(command==='estado')return 'Estado: '+(state.spawned?'en el mundo':'sin aparecer')+' | Salud: '+display(state.health)+' | Hambre: '+display(state.hunger)+' | '+state.objective;
 if(command==='salud')return 'Salud: '+display(state.health);
 if(command==='hambre')return 'Hambre: '+display(state.hunger);
 if(['ubicacion','posicion','coordenadas'].includes(command))return state.position?'Posición: '+['x','y','z'].map(k=>k.toUpperCase()+' '+Math.round(state.position[k])).join(', ')+' | '+display(state.dimension):'Todavía no tengo una posición confirmada.';
 if(command==='inventario')return state.inventory?'Inventario: '+state.inventory.occupied+'/'+state.inventory.slots+' espacios ocupados, '+state.inventory.items+' objetos.':'Inventario aún no recibido.';
 if(command==='recursos')return state.resources===null||state.resources===undefined?'Inventario aún no recibido.':state.resources.length?state.resources.slice(0,6).map(r=>r.name.replace(/^minecraft:/,'')+' ×'+r.count).join(', '):'No hay objetos registrados en el inventario principal.';
 if(['hora','tiempo'].includes(command))return state.time==null?'Todavía no he recibido la hora del mundo.':'Tiempo del mundo: '+(((state.time%24000)+24000)%24000)+' ticks.';
 return null;
}
module.exports={describeCommand};
