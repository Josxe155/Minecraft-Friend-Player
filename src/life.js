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
 reset(){this.spawned=false;this.health=null;this.hunger=null;this.position=null;this.runtimeId=null;this.dimension=null;this.time=null;this.inventory=null;this.inventoryIds=null;this.inventoryStacks=null;this.selectedSlot=null;this.inventoryRevision=0;this.itemNames=new Map();}
 apply(event,p={}){
  if(!p||typeof p!=='object')return;
  if((event==='start_game'||event==='item_registry')&&Array.isArray(p.itemstates)){this.itemNames.clear();for(const item of p.itemstates.slice(0,30000))if(Number.isInteger(item?.runtime_id)&&typeof item?.name==='string')this.itemNames.set(item.runtime_id,item.name.slice(0,100));}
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
  if(event==='correct_player_move_prediction'&&p.prediction_type==='player')this.position=point(p.position)||this.position;
  if(event==='change_dimension'){
   this.dimension=dimension(p.dimension);this.position=point(p.position);
  }
  if(event==='respawn'&&this.runtimeId!==null&&identity(p.runtime_entity_id)===this.runtimeId)this.position=point(p.position)||this.position;
  if(event==='set_time'&&Number.isSafeInteger(p.time))this.time=p.time;
  if(event==='player_hotbar'&&Number.isInteger(p.selected_slot)&&p.selected_slot>=0&&p.selected_slot<9)this.selectedSlot=p.selected_slot;
  if(event==='mob_equipment'&&this.runtimeId!==null&&identity(p.runtime_entity_id)===this.runtimeId&&Number.isInteger(p.selected_slot)&&p.selected_slot>=0&&p.selected_slot<9)this.selectedSlot=p.selected_slot;
  if(event==='inventory_content'&&mainInventory(p.window_id)&&Array.isArray(p.input)&&p.input.length<=100){this.inventory=p.input.map(itemCount);this.inventoryIds=p.input.map(i=>Number.isInteger(i?.network_id)?i.network_id:0);this.inventoryStacks=p.input.map(i=>i&&typeof i==='object'?i:null);this.inventoryRevision++;}
  if(event==='inventory_slot'&&mainInventory(p.window_id)&&this.inventory&&Number.isInteger(p.slot)&&p.slot>=0&&p.slot<this.inventory.length){this.inventory[p.slot]=itemCount(p.item);this.inventoryIds[p.slot]=Number.isInteger(p.item?.network_id)?p.item.network_id:0;this.inventoryStacks[p.slot]=p.item??null;this.inventoryRevision++;}
 }
 objective(){
  if(!this.spawned)return 'esperar aparición';
  if(this.health!==null&&this.health<=0)return 'muerto; esperar respawn autorizado';
  if(this.health!==null&&this.health<=6)return 'buscar seguridad (pendiente de controlador)';
  if(this.hunger!==null&&this.hunger<=6)return 'buscar comida (pendiente de controlador)';
  return 'observar el mundo';
 }
 hotbar(){
  if(!this.inventoryStacks)return [];
  return this.inventoryStacks.slice(0,9).flatMap((item,slot)=>{
   const name=this.itemNames.get(item?.network_id);
   return itemCount(item)>0&&typeof name==='string'?[{slot,item,name:name.replace(/^minecraft:/,'')}]:[];
  });
 }
 resources(){
  if(!this.inventory||!this.inventoryIds)return null;
  const rows=new Map();
  for(let i=0;i<this.inventory.length;i++){
   const count=this.inventory[i],id=this.inventoryIds[i];if(!count)continue;
   const name=this.itemNames.get(id)||'ID '+id;rows.set(name,(rows.get(name)||0)+count);
  }
  return [...rows].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count).slice(0,20);
 }
 snapshot(){
  const inventory=this.inventory?{slots:this.inventory.length,occupied:this.inventory.filter(n=>n>0).length,items:this.inventory.reduce((a,b)=>a+b,0)}:null;
  return {spawned:this.spawned,health:this.health,hunger:this.hunger,position:this.position?{...this.position}:null,dimension:this.dimension,time:this.time,inventory,resources:this.resources(),objective:this.objective()};
 }
}
module.exports={LifeState};
