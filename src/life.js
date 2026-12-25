'use strict';
// Estado observado en paquetes del juego; nunca inventa inventario ni ejecuta acciones aún.
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const point=v=>v&&['x','y','z'].every(k=>finite(v[k]))?{x:v.x,y:v.y,z:v.z}:null;
class LifeState {
 constructor(){this.reset();}
 reset(){this.spawned=false;this.health=null;this.hunger=null;this.position=null;this.runtimeId=null;this.dimension=null;}
 apply(event,p={}){
  if(event==='start_game'){
   this.runtimeId=p.runtime_entity_id==null?null:String(p.runtime_entity_id);
   this.position=point(p.player_position)||point(p.spawn_position);
   this.dimension=typeof p.dimension==='bigint'?String(p.dimension):p.dimension??null;
  }
  if(event==='spawn')this.spawned=true;
  if(event==='set_health'&&finite(p.health))this.health=p.health;
  if(event==='move_player'&&this.runtimeId!==null&&String(p.runtime_id??p.runtime_entity_id)===this.runtimeId){
   this.position=point(p.position)||this.position;
  }
  if(event==='update_attributes'&&this.runtimeId!==null&&String(p.runtime_entity_id??p.runtime_id)===this.runtimeId){
   for(const a of p.attributes||[]){
    const n=String(a.name||'').split(':').at(-1),v=a.current??a.value;
    if(!finite(v))continue;
    if(n==='health')this.health=v;
    if(n==='player.hunger'||n==='hunger')this.hunger=v;
   }
  }
 }
 objective(){
  if(!this.spawned)return 'esperar aparición';
  if(this.health!==null&&this.health<=0)return 'muerto; esperar respawn autorizado';
  if(this.health!==null&&this.health<=6)return 'buscar seguridad (pendiente de controlador)';
  if(this.hunger!==null&&this.hunger<=6)return 'buscar comida (pendiente de controlador)';
  return 'observar el mundo';
 }
 snapshot(){return {spawned:this.spawned,health:this.health,hunger:this.hunger,position:this.position,dimension:this.dimension,objective:this.objective()};}
}
module.exports={LifeState};
