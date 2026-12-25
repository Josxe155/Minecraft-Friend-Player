'use strict';
// Real Bedrock input packets. Experimental flat-ground control, never a teleport.
const {Terrain}=require('./terrain');
const {matchesMaterialBlock,materials}=require('./goals');
const {flatResourcePath,flatPointPath}=require('./navigation');
const {selectBreak,selectBuild,chooseTool,equip,placement,isAir,canHarvest}=require('./work');
const SUPPORTED=new Set(['1.26.51','1.26.60','1.26.70']);
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const point=p=>p&&['x','y','z'].every(k=>finite(p[k]))?{x:p.x,y:p.y,z:p.z}:null;
const uid=v=>v==null?null:String(v);
const normal=s=>String(s??'').replace(/§./g,'').normalize('NFKC').trim().toLowerCase();
const commandText=s=>normal(s).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[.!?¿¡]+$/g,'').trim();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const RAD=Math.PI/180;
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
function lookAngles(from,to){
 const dx=to.x-from.x,dz=to.z-from.z,dy=to.y-from.y;
 return {yaw:Math.atan2(-dx,dz)/RAD,pitch:clamp(-Math.atan2(dy,Math.hypot(dx,dz))/RAD,-90,90)};
}
function forward(yaw,pitch=0){return {x:-Math.sin(yaw*RAD)*Math.cos(pitch*RAD),y:-Math.sin(pitch*RAD),z:Math.cos(yaw*RAD)*Math.cos(pitch*RAD)};}
function authInput({position,pitch=0,yaw=0,tick,delta={x:0,y:0,z:0},walking=false,teleportAck=false,blockAction=null}){
 if(!point(position)||!point(delta)||!finite(pitch)||!finite(yaw)||typeof tick!=='bigint'||tick<0n)throw Error('Entrada de movimiento inválida.');
 const vector={x:0,z:walking?1:0};
 return {pitch,yaw,position:{...position},move_vector:vector,head_yaw:yaw,
  input_data:[...(walking?['up']:[]),...(teleportAck?['handled_teleport']:[]),...(blockAction?['block_action']:[])],
  ...(blockAction?{block_action:[blockAction]}:{}),
  input_mode:'game_pad',play_mode:'normal',interaction_model:'crosshair',
  interact_rotation:{x:pitch,z:yaw},tick,delta:{...delta},
  analogue_move_vector:{...vector},camera_orientation:forward(yaw,pitch),raw_move_vector:{...vector}};
}
function actionFor(input){
 const c=commandText(input);
 if(['sigueme','ven','ven conmigo','acercate','acompaname','sigue al propietario','sigue al dueno','modo companero'].includes(c))return 'follow';
 if(['mirame','mira hacia mi','gira hacia mi'].includes(c))return 'look';
 if(['para','parate','detente','quieto','espera','deja de seguirme','no me sigas','stop','quedate aqui'].includes(c))return 'stop';
 if(['saluda','mueve el brazo','saluda con la mano'].includes(c))return 'wave';
 if(['tala un arbol','tala arbol','corta un arbol','tala el arbol'].includes(c))return 'tree';
 if(['tala','corta madera','tala madera'].includes(c))return 'chop';
 if(['mina 3 bloques','mina tres bloques','mina tres','mina 3'].includes(c))return 'mine3';
 if(['mina','mina un bloque','pica piedra','mina piedra'].includes(c))return 'mine';
 if(['construye un muro','construye muro','haz un muro'].includes(c))return 'wall';
 if(['coloca mesa de crafteo','pon una mesa de crafteo','coloca una mesa de crafteo','pon mesa de crafteo'].includes(c))return 'table';
 if(['construye','coloca un bloque','construye un bloque'].includes(c))return 'build';
 if(['comportamiento','movimiento','modo actual'].includes(c))return 'status';
 return null;
}
function toTick(v){try{const t=BigInt(v??0);return t>=0n&&t<=(1n<<62n)?t:0n;}catch{return 0n;}}
class Companion {
 constructor(bot,{now=Date.now,interval=setInterval,clear=clearInterval,logger=console,terrain=new Terrain({now})}={}){
  this.bot=bot;this.now=now;this.interval=interval;this.clear=clear;this.logger=logger;this.terrain=terrain;this.reset();
 }
 reset(){
  this.halt('sin sesión',false);this.terrain.clear();
  this.client=null;this.self=null;this.owner=null;this.ownerXuid=null;this.ownerRosterUuid=null;this.drops=new Map();
  this.confirmed=null;this.predicted=null;this.grounded=null;this.tick=0n;
  this.rotation={pitch:0,yaw:0};this.corrections=0;this.invalidated=false;this.lastWalking=false;this.lastHealth=null;this.task=null;this.mode='idle';
 }
 attach(client){this.reset();this.client=client;}
 status(){return {mode:this.mode,reason:this.reason??'en espera',ownerVisible:!!this.owner,experimental:true,terrainSections:this.terrain.sections?.size??0,estimatedPosition:this.predicted?{...this.predicted}:null};}
 active(){return !!this.client&&this.bot.client===this.client&&this.bot.life.spawned;}
 supported(){return SUPPORTED.has(this.client?.options?.version);}
 isOwner(chat,packet){
  if(normal(chat)!==normal(this.bot.config.owner)||!normal(chat))return false;
  const xuid=packet?.xuid;
  return !this.ownerXuid||!xuid||String(xuid)===this.ownerXuid;
 }
 ownerPosition(){return this.owner&&this.owner.position?{...this.owner.position}:null;}
 setOwner(p){
  if(normal(p.username)!==normal(this.bot.config.owner)||uid(p.runtime_id)===this.self||!point(p.position))return;
  this.owner={runtimeId:uid(p.runtime_id),uniqueId:uid(p.unique_id),uuid:p.uuid??null,position:point(p.position),grounded:null,at:this.now()};
 }
 observe(event,p){
  if(!p||typeof p!=='object')return;
  const runtime=uid(p.runtime_id??p.runtime_entity_id);
  if(event==='start_game'){
   this.terrain.begin(this.client?.options?.version,p);this.self=uid(p.runtime_entity_id);this.confirmed=point(p.player_position);this.predicted=point(p.player_position);
   this.tick=toTick(p.current_tick);this.invalidated=false;
   if(finite(p.rotation?.x)&&finite(p.rotation?.z))this.rotation={pitch:clamp(p.rotation.x,-90,90),yaw:p.rotation.z};
  }
  if(['level_chunk','subchunk','update_block','update_subchunk_blocks'].includes(event)&&this.supported()){
   if(event!=='level_chunk'||!this.predicted||(Math.abs(p.x-Math.floor(this.predicted.x/16))<=2&&Math.abs(p.z-Math.floor(this.predicted.z/16))<=2))this.terrain.observe(event,p);
  }
  if(event==='add_player')this.setOwner(p);
  if(event==='add_item_entity'&&runtime&&point(p.position)&&Number.isInteger(p.item?.network_id)){
   this.drops.delete(runtime);this.drops.set(runtime,{runtimeId:runtime,uniqueId:uid(p.entity_id_self),itemId:p.item.network_id,position:point(p.position),at:this.now()});
   while(this.drops.size>64)this.drops.delete(this.drops.keys().next().value);
  }
  if(['move_entity','move_entity_delta'].includes(event)&&runtime&&this.drops.has(runtime)){
   const drop=this.drops.get(runtime),next=point(p.position)||(event==='move_entity_delta'?point({x:p.x??drop.position.x,y:p.y??drop.position.y,z:p.z??drop.position.z}):null);
   if(next)drop.position=next;
  }
  if(event==='take_item_entity'&&runtime)this.drops.delete(runtime);
  if(event==='remove_entity')for(const [id,drop] of this.drops)if(drop.uniqueId!==null&&uid(p.entity_id_self)===drop.uniqueId)this.drops.delete(id);
  if(event==='player_list'&&Array.isArray(p.records)){
   for(const r of p.records){
    if(r?.type==='add'&&normal(r.username)===normal(this.bot.config.owner)){
     this.ownerXuid=typeof r.xbox_user_id==='string'&&r.xbox_user_id!=='0'?r.xbox_user_id:null;this.ownerRosterUuid=r.uuid??null;
    }else if(r?.type==='remove'&&r.uuid!=null&&(this.owner?.uuid===r.uuid||this.ownerRosterUuid===r.uuid)){this.owner=null;this.ownerXuid=null;this.ownerRosterUuid=null;this.halt('el propietario salió');}
   }
  }
  if(event==='remove_entity'&&this.owner&&this.owner.uniqueId!==null&&uid(p.entity_id_self)===this.owner.uniqueId){this.owner=null;this.halt('el propietario salió del alcance');}
  if(['move_player','move_entity','move_entity_delta'].includes(event)&&this.owner&&runtime!==null&&runtime===this.owner.runtimeId){
   const next=point(p.position)||(event==='move_entity_delta'?point({x:p.x??this.owner.position.x,y:p.y??this.owner.position.y,z:p.z??this.owner.position.z}):null);
   if(next){
    this.owner.position=next;this.owner.at=this.now();if(typeof p.on_ground==='boolean')this.owner.grounded=p.on_ground;
    if(p.mode==='teleport'||p.mode==='reset'||p.force_move||p.force_move_local_entity)this.halt('el propietario se desplazó abruptamente');
   }
  }
  if(event==='move_player'&&this.self!==null&&runtime===this.self&&point(p.position)){
   this.confirmed=point(p.position);this.predicted=point(p.position);this.grounded=typeof p.on_ground==='boolean'?p.on_ground:null;this.invalidated=false;
   if(finite(p.yaw)&&finite(p.pitch))this.rotation={yaw:p.yaw,pitch:clamp(p.pitch,-90,90)};
   this.tick=this.tick>toTick(p.tick)?this.tick:toTick(p.tick);
   if(p.mode==='teleport'||p.mode==='reset'){this.halt('el mundo corrigió o cambió la posición',false);this.sendIdle(true);}
  }
  if(event==='correct_player_move_prediction'&&p.prediction_type==='player'&&point(p.position)){
   this.confirmed=point(p.position);this.predicted=point(p.position);this.grounded=typeof p.on_ground==='boolean'?p.on_ground:null;this.invalidated=false;this.corrections++;
   this.tick=this.tick>toTick(p.tick)?this.tick:toTick(p.tick);this.halt('corrección del servidor; movimiento detenido');
  }
  if(event==='set_entity_motion'&&this.self!==null&&runtime===this.self&&point(p.velocity)&&Math.hypot(p.velocity.x,p.velocity.y,p.velocity.z)>.1){
   this.invalidated=true;this.halt('movimiento externo detectado',false);
  }
  if(event==='change_dimension'||(event==='respawn'&&this.self!==null&&runtime===this.self)){
   this.owner=null;this.drops.clear();this.grounded=null;this.halt('cambio de dimensión o reaparición',false);if(event==='change_dimension')this.terrain.changeDimension(p.dimension);else this.terrain.changeDimension(this.bot.life.dimension);
   this.confirmed=point(p.position);this.predicted=point(p.position);this.invalidated=!this.confirmed;
  }
  if(['set_health','update_attributes'].includes(event)){const h=this.bot.life.health;if(this.lastHealth!==null&&finite(h)&&h<this.lastHealth)this.halt('daño recibido');else if(this.danger())this.halt('salud o hambre bajas');if(finite(h))this.lastHealth=h;}
 }
 danger(){const life=this.bot.life;return (life.health!==null&&life.health<=6)||(life.hunger!==null&&life.hunger<=6);}
 queue(packet){
  if(!this.active()||!this.supported()||this.invalidated||!this.predicted)return false;
  if(Array.isArray(this.client.sendQ)&&this.client.sendQ.length>20)return false;
  try{this.client.queue('player_auth_input',packet);return true;}catch{this.logger.warn('No se pudo enviar la entrada de movimiento.');return false;}
 }
 sendInput(delta,walking=false,teleportAck=false,blockAction=null){
  if(!this.predicted)return false;
  const next={x:this.predicted.x+delta.x,y:this.predicted.y+delta.y,z:this.predicted.z+delta.z};
  const tick=this.tick+1n;
  if(!this.queue(authInput({position:next,...this.rotation,tick,delta,walking,teleportAck,blockAction})))return false;
  this.tick=tick;this.predicted=next;this.lastWalking=walking;return true;
 }
 sendIdle(teleportAck=false){return this.sendInput({x:0,y:0,z:0},false,teleportAck);}
 halt(reason='detenido',sendIdle=true){
  const wasMoving=['follow','navigate'].includes(this.mode),task=this.task;this.task=null;
  if(this.timer!=null){this.clear(this.timer);this.timer=null;}
  this.mode='idle';this.reason=reason;
  if(task?.started&&!task.finished&&sendIdle&&task.mode!=='build')this.sendInput({x:0,y:0,z:0},false,false,{action:'abort_break',position:task.target.pos,face:task.target.face});
  if(wasMoving&&sendIdle&&this.lastWalking)this.sendIdle();this.lastWalking=false;
 }
 command(action){
  if(action==='status')return 'Comportamiento: '+this.mode+' | '+(this.reason??'en espera')+'.';
  if(action==='stop'){this.halt('orden de detenerse');return 'Movimiento y tarea detenidos.';}
  if(!this.active())return 'Aún no estoy dentro del mundo.';
  if(!this.supported())return 'Movimiento experimental no habilitado para esta versión de Bedrock.';
  if(['mine','chop','build','tree','mine3','wall','table'].includes(action))return this.startWork(action);
  if(action==='wave'){
   if(this.self===null)return 'Todavía no conozco mi jugador.';
   try{this.client.queue('animate',{action_id:'swing_arm',runtime_entity_id:BigInt(this.self),data:0,has_swing_source:false});return 'He enviado la animación de saludo.';}catch{return 'No se pudo enviar el saludo.';}
  }
  if(!this.owner||!this.predicted||this.invalidated)return 'Necesito verte y tener una posición confirmada antes de moverme.';
  if(this.danger())return 'Tengo poca salud o hambre; esperaré aquí.';
  if(this.now()-this.owner.at>20000)return 'No tengo una posición reciente del propietario.';
  if(action==='look'){
   this.halt('mirar al propietario');this.rotation=lookAngles(this.predicted,this.owner.position);
   return this.sendIdle()?'He enviado la orden de mirar hacia ti.':'No se pudo enviar esa orden.';
  }
  if(action==='follow'){
   if(this.timer!=null)return this.mode==='follow'?'Ya estoy intentando acompañarte.':'Detén la tarea actual primero.';
   this.mode='follow';this.reason='seguimiento experimental en terreno plano';this.startedAt=this.now();
   this.timer=this.interval(()=>this.step(),50);this.timer?.unref?.();
   this.step();
   return this.mode==='follow'?'Modo seguimiento activo. Avanzaré cuando confirme tu posición y suelo transitable.':'Seguimiento detenido: '+this.reason+'.';
  }
  return null;
 }
 pickupPath(material,near,since){
  if(!this.predicted||!near||!materials[material])return null;
  const target=Array.from(this.drops.values()).filter(d=>d.at>=since&&this.now()-d.at<15000&&Math.hypot(d.position.x-(near.x+.5),d.position.y-(near.y+.5),d.position.z-(near.z+.5))<2.5&&materials[material].match((this.bot.life.itemNames.get(d.itemId)||'').replace(/^minecraft:/,''))).sort((a,b)=>distance(this.predicted,a.position)-distance(this.predicted,b.position))[0];
  return target?flatPointPath(this.terrain,this.predicted,target.position):null;
 }
 resourcePath(material){if(!this.predicted||this.invalidated||!this.active())return null;return flatResourcePath(this.terrain,this.predicted,material);}
 navigate(path){
  if(!this.active()||this.timer!==null&&this.timer!==undefined||!Array.isArray(path)||!path.length||path.length>12||!this.predicted||!this.confirmed)return false;
  if(path.some(p=>!point(p)||Math.abs(p.y-this.predicted.y)>.001||distance(p,this.predicted)>12||this.terrain.safe(p)!==true))return false;
  this.path=path.map(p=>({...p}));this.startedAt=this.now();this.mode='navigate';this.reason='navegando por terreno conocido';
  this.timer=this.interval(()=>this.stepNavigation(),50);this.timer?.unref?.();this.stepNavigation();
  return this.mode==='navigate'||this.reason==='ruta alcanzada';
 }
 stepNavigation(){
  if(this.mode!=='navigate')return;
  if(!this.active()||!this.supported()||!this.predicted||!this.confirmed||this.invalidated||this.danger())return this.halt('navegación interrumpida');
  if(this.now()-this.startedAt>30000)return this.halt('límite de navegación');
  const from=this.predicted;let target=this.path?.[0];
  while(target&&distance(from,target)<.06){this.path.shift();target=this.path[0];}
  if(!target)return this.halt('ruta alcanzada');
  if(distance(this.confirmed,from)>=4)return this.halt('sin confirmación de posición del servidor');
  const dist=distance(from,target),speed=Math.min(.1,dist,4-distance(this.confirmed,from));
  if(speed<=.001)return this.halt('sin confirmación de posición del servidor');
  this.rotation=lookAngles(from,target);this.rotation.pitch=0;
  const delta={x:(target.x-from.x)/dist*speed,y:0,z:(target.z-from.z)/dist*speed},next={x:from.x+delta.x,y:from.y,z:from.z+delta.z};
  if(this.terrain.safe(from)!==true||this.terrain.safe(next)!==true)return this.halt('ruta bloqueada o terreno sin confirmar');
  if(!this.sendInput(delta,true))this.halt('no se pudo enviar navegación',false);
 }
 startWork(mode,plan=null){
  const kind=mode;if(mode==='tree')mode='chop';if(mode==='mine3')mode='mine';if(mode==='wall'||mode==='table')mode='build';
  if(this.timer!=null)return 'Detén la tarea actual primero.';
  if(this.danger()||!this.confirmed||!this.predicted||this.invalidated||distance(this.confirmed,this.predicted)>.3)return 'Necesito una posición confirmada y salud suficiente.';
  if(this.terrain.safe(this.predicted)!==true){this.terrain.request(this.client,[this.predicted]);return 'Espero datos de terreno transitable. Intenta nuevamente cuando lleguen.';}
  const tool=chooseTool(this.bot.life,kind==='table'?'table':mode);
  if(!tool)return mode==='build'?(kind==='table'?'No tengo una mesa de crafteo en la barra rápida.':'No tengo un bloque de construcción en la barra rápida.'):mode==='mine'?'Necesito un pico en la barra rápida.':'Necesito un hacha o una mano libre en la barra rápida.';
  const target=mode==='build'?selectBuild(this.terrain,this.predicted,this.ownerPosition(),plan?.next??null):selectBreak(this.terrain,this.predicted,mode,(pos,block)=>(mode!=='mine'||canHarvest(tool,block))&&matchesMaterialBlock(plan?.goalMaterial,block)&&(!plan?.column||(pos.x===plan.column.x&&pos.z===plan.column.z&&pos.y>plan.column.y)));
  if(!plan&&target&&kind==='tree')plan={kind,remaining:3,column:{...target.pos}};
  if(!plan&&kind==='mine3')plan={kind,remaining:3};
  if(!plan&&target&&kind==='wall'){
   const p=target.pos,dx=p.x-Math.floor(this.predicted.x),dz=p.z-Math.floor(this.predicted.z);
   const side=Math.abs(dx)>=Math.abs(dz)?{x:0,z:1}:{x:1,z:0};
   plan={kind,remaining:3,positions:[{x:p.x+side.x,y:p.y,z:p.z+side.z},{x:p.x-side.x,y:p.y,z:p.z-side.z}]};
  }
  if(!target)return 'No encuentro un bloque conocido, visible y al alcance para esa tarea.';
  try{equip(this.client,this.self,tool);}catch{return 'No se pudo seleccionar el objeto de la barra rápida.';}
  const focus=mode==='build'?target.support:target.pos;
  this.rotation=lookAngles(this.predicted,{x:focus.x+.5,y:focus.y+.5,z:focus.z+.5});
  this.mode=mode;this.reason='tarea experimental: esperando confirmación del mundo';
  this.task={mode,target,tool,at:this.now(),started:false,finished:false,plan,inventoryRevision:this.bot.life.inventoryRevision};
  if(mode==='build'){
   try{if(!this.sendIdle())throw Error();this.client.queue('inventory_transaction',placement(target,this.predicted,tool));this.task.started=true;this.task.finished=true;}catch{this.halt('no se pudo enviar colocación',false);return 'No se pudo enviar la colocación.';}
  }else{
   // Conservative delay; no zero-time break or invented drops.
   const delay=Math.max(4000,Math.min(10000,Math.ceil(target.block.hardness*3000)));
   this.task.delay=delay;
   if(!this.sendInput({x:0,y:0,z:0},false,false,{action:'start_break',position:target.pos,face:target.face})){this.halt('no se pudo iniciar rotura',false);return 'No pude iniciar la tarea.';}
   this.task.started=true;
  }
  this.timer=this.interval(()=>this.stepWork(),50);this.timer?.unref?.();
  return mode==='build'?'Orden de colocación enviada; comprobaré el bloque real.':'Tarea iniciada; esperaré la confirmación del bloque roto.';
 }
 finishWork(t,reason){
  const plan=t.plan;
  this.halt(reason,false);this.logger.info(reason+'.');
  if(!plan||plan.remaining<=1)return;
  const next={...plan,remaining:plan.remaining-1};
  if(t.mode==='chop')next.column={...t.target.pos};
  if(t.mode==='build'){next.next=next.positions?.[0];next.positions=next.positions?.slice(1);if(!next.next)return;}
  const response=this.startWork(plan.kind,next);
  if(this.mode==='idle')this.reason=reason+'; plan detenido: '+response;
 }
 stepWork(){
  const t=this.task;if(!t)return;
  if(!this.active()||this.invalidated||this.danger())return this.halt('tarea interrumpida');
  const p=t.target.pos,b=this.terrain.block(p.x,p.y,p.z);
  if(t.mode==='build'){
   if(b&&b.name===t.tool.name){
    if(t.plan?.remaining>1&&this.bot.life.inventoryRevision<=t.inventoryRevision){
     if(this.now()-t.at>5000)this.halt('bloque colocado confirmado; falta actualizar inventario',false);
     return;
    }
    this.finishWork(t,'bloque colocado confirmado por el mundo');
   }
   else if(b&&!isAir(b)){this.halt('el bloque cambió, pero no coincide con el material',false);}
   else if(this.now()-t.at>5000)this.halt('colocación no confirmada',false);
   return;
  }
  if(isAir(b)){this.finishWork(t,'bloque roto confirmado por el mundo');return;}
  if(!b||b.runtimeId!==t.target.block.runtimeId)return this.halt('el objetivo cambió o dejó de ser visible');
  if(this.now()-t.at>t.delay+4000)return this.halt('rotura no confirmada');
  if(this.terrain.safe(this.predicted)!==true)return this.halt('suelo cambió durante la tarea');
  if(!t.finished&&this.now()-t.at>=t.delay){
   if(!this.sendInput({x:0,y:0,z:0},false,false,{action:'predict_break',position:p,face:t.target.face}))return this.halt('no se pudo finalizar rotura');
   t.finished=true;
  }else if(!this.sendIdle())this.halt('no se pudo mantener la entrada');
 }
 step(){
  if(this.mode!=='follow')return;
  if(!this.active()||!this.supported()||!this.owner||!this.predicted||!this.confirmed||this.invalidated)return this.halt('posición o conexión no disponible',false);
  if(this.danger())return this.halt('salud o hambre bajas');
  if(this.now()-this.startedAt>=30000)return this.halt('límite de seguimiento de 30 segundos');
  if(this.now()-this.owner.at>=8000)return this.halt('posición del propietario desactualizada');
  const target=this.owner.position,from=this.predicted,dist=distance(target,from);
  // No jumping, sprinting, flying, crossing dimensions, or predicting a fall.
  if(Math.abs(target.y-from.y)>.45||this.owner.grounded===false||this.grounded===false)return this.halt('desnivel o movimiento aéreo detectado');
  if(this.owner.grounded!==true)return; // wait for an actual on-ground player packet
  if(dist>12)return this.halt('propietario fuera del alcance de seguimiento');
  if(dist<2.01){if(this.lastWalking&&!this.sendIdle())return this.halt('no se pudo detener la entrada',false);return;} // remain within two blocks without oscillating
  if(distance(this.confirmed,from)>=4)return this.halt('sin nueva confirmación de posición del servidor');
  this.rotation=lookAngles(from,target);this.rotation.pitch=0;
  const speed=Math.min(.10,dist-2,4-distance(this.confirmed,from));
  if(speed<=.001)return this.halt('límite de movimiento sin confirmar');
  const delta={x:(target.x-from.x)/dist*speed,y:0,z:(target.z-from.z)/dist*speed};
  const next={x:from.x+delta.x,y:from.y,z:from.z+delta.z};
  const safeFrom=this.terrain.safe(from),safeNext=this.terrain.safe(next);
  if(safeFrom===false||safeNext===false)return this.halt('obstáculo, desnivel o suelo no transitable');
  if(safeFrom===null||safeNext===null){if(this.lastWalking)this.sendIdle();this.reason='esperando datos de terreno';this.terrain.request(this.client,[from,next]);return;}
  this.reason='siguiendo al propietario por suelo comprobado';
  if(!this.sendInput(delta,true))return this.halt('no se pudo transmitir entrada',false);
 }
}
module.exports={Companion,authInput,actionFor,lookAngles,SUPPORTED};
