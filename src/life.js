'use strict';
// Observación de paquetes reales; sin movimiento ni inventario inventado.
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const point=v=>v&&['x','y','z'].every(k=>finite(v[k]))?{x:v.x,y:v.y,z:v.z}:null;
const dimension=v=>({0:'overworld',1:'nether',2:'end'})[v]??(typeof v==='string'?v:null);
const identity=v=>v==null?null:String(v);
const mainInventory=v=>v===0||v==='inventory';
function itemCount(item){
 if(!item||!Number.isInteger(item.network_id)||item.network_id===0)return 0;
 return Number.isInteger(item.count)&&item.count>0?Math.min(item.count,65535):0;
}
class LifeState {
 constructor(){this.reset();}
 reset(){this.spawned=false;this.health=null;this.hunger=null;this.position=null;this.runtimeId=null;this.dimension=null;this.time=null;this.inventory=null;}
 apply(event,p={}){
  if(!p||typeof p!=='object')return;
  if(event==='start_game'){
   this.runtimeId=identity(p.runtime_entity_id);
   this.position=point(p.player_position)||point(p.spawn_position);
   this.dimension=dimension(p.dimension);
  }
  if(event==='spawn')this.spawned=true;
  if(event==='set_health'&&finite(p.health))this.health=p.health;
  if(event==='move_player'&&this.runtimeId!==null&&identity(p.runtime_id??p.runtime_entity_id)===this.runtimeId)this.position=point(p.position)||this.position;
  if(event==='update_attributes'&&this.runtimeId!==null&&identity(p.runtime_entity_id??p.runtime_id)===this.runtimeId){
   for(const a of Array.isArray(p.attributes)?p.attributes:[]){
    if(!a||typeof a!=='object')continue;
    const n=String(a.name||'').split(':').at(-1),v=a.current??a.value;
    if(!finite(v))continue;
    if(n==='health')this.health=v;
    if(n==='player.hunger'||n==='hunger')this.hunger=v;
   }
  }
  if(event==='change_dimension'){
   this.dimension=dimension(p.dimension);this.position=point(p.position);
  }
  if(event==='respawn'&&this.runtimeId!==null&&identity(p.runtime_entity_id)===this.runtimeId)this.position=point(p.position)||this.position;
  if(event==='set_time'&&Number.isSafeInteger(p.time))this.time=p.time;
  if(event==='inventory_content'&&mainInventory(p.window_id)&&Array.isArray(p.input)&&p.input.length<=100)this.inventory=p.input.map(itemCount);
  if(event==='inventory_slot'&&mainInventory(p.window_id)&&this.inventory&&Number.isInteger(p.slot)&&p.slot>=0&&p.slot<this.inventory.length)this.inventory[p.slot]=itemCount(p.item);
 }
 objective(){
  if(!this.spawned)return 'esperar aparición';
  if(this.health!==null&&this.health<=0)return 'muerto; esperar respawn autorizado';
  if(this.health!==null&&this.health<=6)return 'buscar seguridad (pendiente de controlador)';
  if(this.hunger!==null&&this.hunger<=6)return 'buscar comida (pendiente de controlador)';
  return 'observar el mundo';
 }
 snapshot(){
  const inventory=this.inventory?{slots:this.inventory.length,occupied:this.inventory.filter(n=>n>0).length,items:this.inventory.reduce((a,b)=>a+b,0)}:null;
  return {spawned:this.spawned,health:this.health,hunger:this.hunger,position:this.position?{...this.position}:null,dimension:this.dimension,time:this.time,inventory,objective:this.objective()};
 }
}
module.exports={LifeState};
