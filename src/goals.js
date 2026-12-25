'use strict';
const clean=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/[.!?¿¡]+$/g,'');
const materials={
 wood:{label:'troncos',match:name=>/^(?:stripped_)?(?:[a-z_]+_)?log$/.test(name),block:name=>/^(?:stripped_)?(?:[a-z_]+_)?log$/.test(name),mode:'chop'},
 diamond:{label:'diamantes',match:name=>name==='diamond',block:name=>['diamond_ore','deepslate_diamond_ore'].includes(name),mode:'mine'},
 stone:{label:'piedra/adoquín',match:name=>['stone','cobblestone','deepslate','cobbled_deepslate'].includes(name),block:name=>['stone','cobblestone','deepslate','cobbled_deepslate'].includes(name),mode:'mine'},
 iron:{label:'hierro bruto',match:name=>name==='raw_iron',block:name=>['iron_ore','deepslate_iron_ore'].includes(name),mode:'mine'}
};
function goalFor(input){
 const c=clean(input);
 if(['objetivo','progreso','estado del objetivo'].includes(c))return {type:'status'};
 if(['continua objetivo','continua el objetivo','reanuda objetivo','reanuda el objetivo'].includes(c))return {type:'resume'};
 if(['cancela objetivo','cancela el objetivo','deten objetivo','pausa objetivo'].includes(c))return {type:'cancel'};
 if(['anda a la madera','andar a la madera','ve a la madera','ir a la madera','anda por madera','ve por madera'].includes(c))return {type:'collect',material:'wood',amount:16};
 const m=c.match(/^(?:consigue(?:me)?|conseguir|recolecta|recolectar|busca|buscar|trae|traer|ve a conseguir|anda a conseguir|ve a buscar|anda a buscar|recoge|recoger)\s+(?:(\d{1,6})\s+)?(?:(stacks?|pilas?)\s+(?:de\s+)?)?(?:de\s+)?(?:los\s+|la\s+)?(madera|troncos|diamantes?|piedra|adoquin|hierro(?: bruto)?)$/);
 if(!m)return null;
 const material=/^(madera|troncos)$/.test(m[3])?'wood':/^diamante/.test(m[3])?'diamond':/^hierro/.test(m[3])?'iron':'stone';
 const amount=Number(m[1]||1)*(m[2]?64:1);
 if(!Number.isSafeInteger(amount)||amount<1||amount>4096)return {type:'invalid'};
 return {type:'collect',material,amount};
}
function countMatching(life,material){
 if(!life.inventoryStacks)return null;
 const m=materials[material];if(!m)return null;
 let n=0;for(let i=0;i<life.inventoryStacks.length;i++){const item=life.inventoryStacks[i],name=life.itemNames.get(item?.network_id)?.replace(/^minecraft:/,'');if(item?.count>0&&item?.network_id!==0&&!name)return null;if(name&&m.match(name)&&Number.isInteger(item?.count)&&item.count>0)n+=item.count;}
 return n;
}
function matchesMaterialBlock(material,block){return !material||!!block&&!!materials[material]?.block(block.name);}
function mMatch(material,name){return typeof name==='string'&&materials[material].match(name.replace(/^minecraft:/,''));}
class GoalDirector {
 constructor(bot,{now=Date.now,interval=setInterval,clear=clearInterval,logger=console}={}){this.bot=bot;this.now=now;this.interval=interval;this.clear=clear;this.logger=logger;this.goal=null;this.timer=null;}
 status(){
  if(!this.goal)return 'Sin objetivo de recolección.';
  const g=this.goal,count=countMatching(this.bot.life,g.material);
  return 'Objetivo: '+(count??'sin inventario')+'/'+g.amount+' '+materials[g.material].label+' | '+g.state+' | '+g.reason;
 }
 pause(reason='pausado por el propietario',stopTask=true){
  if(this.timer!==null){this.clear(this.timer);this.timer=null;}
  if(!this.goal||this.goal.state!=='active')return;
  this.goal.state='paused';this.goal.reason=reason;this.goal.pending=null;
  if(stopTask&&this.bot.companion.mode!=='idle')this.bot.companion.halt(reason);
  this.logger.info(this.status());
 }
 complete(){this.pause('objetivo comprobado');if(this.goal)this.goal.state='complete';}
 start(spec){
  if(!materials[spec?.material]||!Number.isInteger(spec.amount)||spec.amount<1||spec.amount>4096)return 'Cantidad válida: de 1 a 4096 objetos (64 stacks).';
  this.pause('objetivo anterior reemplazado');
  this.goal={material:spec.material,amount:spec.amount,state:'paused',reason:'nuevo objetivo',pending:null};
  return this.resume();
 }
 resume(){
  if(!this.goal)return 'No tengo un objetivo para reanudar.';
  if(!this.bot.life.spawned)return 'Primero debo entrar al mundo.';
  if(this.goal.state==='active')return this.status();
  if(this.bot.companion.mode!=='idle')return 'Detén la tarea actual primero.';
  const count=countMatching(this.bot.life,this.goal.material);
  if(count===null)return 'Necesito el inventario real del juego para medir el objetivo.';
  if(count>=this.goal.amount){this.goal.state='complete';this.goal.reason='cantidad ya comprobada';return this.status();}
  this.goal.state='active';this.goal.reason='buscando recursos visibles';this.goal.startedAt=this.now();this.goal.pending=null;
  this.timer=this.interval(()=>this.safeTick(),1000);this.timer?.unref?.();
  this.safeTick();
  return this.status()+(this.goal.amount>2304?' | Requiere espacio de almacenamiento adicional.':'');
 }
 command(spec){
  if(spec.type==='status')return this.status();
  if(spec.type==='cancel'){this.pause('cancelado por el propietario');if(this.goal)this.goal.state='cancelled';return this.status();}
  if(spec.type==='resume')return this.resume();
  if(spec.type==='collect')return this.start(spec);
  return 'Cantidad válida: de 1 a 4096 objetos (64 stacks).';
 }
 safeTick(){try{this.tick();}catch{this.pause('error controlado en la planificación');}}
 tick(){
  const g=this.goal;if(!g||g.state!=='active')return;
  const c=this.bot.companion,life=this.bot.life,count=countMatching(life,g.material);
  if(!life.spawned||!this.bot.client||c.danger())return this.pause('sin conexión o salud insuficiente');
  if(count===null)return this.pause('sin inventario confirmado');
  if(count>=g.amount)return this.complete();
  if(this.now()-g.startedAt>=300000)return this.pause('límite de cinco minutos; puedes reanudar');
  if(c.mode!=='idle')return;
  if(g.pending){
   if(g.pending.kind==='pickup'){
    if(count>g.pending.before){g.pending=null;}
    else if(c.reason!=='ruta alcanzada'&&c.reason!=='navegando por terreno conocido')return this.pause('ruta de recogida detenida: '+c.reason,false);
    else if(this.now()-g.pending.at>20000)return this.pause('no se confirmó la recogida del objeto',false);
    else return;
   }else if(g.pending.kind==='navigation'){
    if(c.reason!=='ruta alcanzada')return this.pause('navegación detenida: '+c.reason,false);
    g.pending=null;
   }else{
    // A destroyed block is NOT a collected item. Only actual inventory progress counts.
    if(count>g.pending.before){g.pending=null;}
    else if(!String(c.reason).includes('bloque roto confirmado'))return this.pause('acción no confirmada: '+c.reason,false);
    else if(this.now()-g.pending.at>20000)return this.pause('no se confirmó la recogida del objeto',false);
    else{
     const route=c.pickupPath?.(g.material,g.pending.target,g.pending.at);
     if(route?.length&&c.navigate?.(route)){g.pending.kind='pickup';g.reason='acercándome al objeto caído';}
     return;
    }
   }
  }
  if(life.inventory?.length&&!life.inventory.some(n=>n===0)&&!life.inventoryStacks?.some(item=>item?.count<64&&mMatch(g.material,life.itemNames.get(item?.network_id))))return this.pause('inventario lleno; necesito almacenamiento');
  const m=materials[g.material];const answer=c.startWork(m.mode,{kind:m.mode,remaining:1,goalMaterial:g.material});
  if(c.mode!=='idle'){g.reason='recolectando '+m.label;g.pending={kind:'block',before:count,at:this.now(),target:c.task?.target.pos};return;}
  // The controller may discover a locally known route to a resource, but never guesses chunks or Y levels.
  const path=/Necesito un pico|Necesito un hacha|Necesito una posición|salud suficiente/.test(answer)?null:c.resourcePath?.(g.material);
  if(path?.length&&c.navigate?.(path)){g.reason='caminando hacia un recurso conocido';g.pending={kind:'navigation',at:this.now()};return;}
  this.pause(answer+(g.material==='diamond'?' Los diamantes se generan bajo Y16; necesito acceso seguro a una zona con mineral observado.':''),false);
 }
}
module.exports={GoalDirector,goalFor,countMatching,matchesMaterialBlock,materials};
