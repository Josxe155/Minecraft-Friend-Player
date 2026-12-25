'use strict';
// Single-block, owner-initiated world tasks. No speculative inventory writes.
const blocksToMine=new Set(['stone','deepslate','coal_ore','deepslate_coal_ore','iron_ore','deepslate_iron_ore','copper_ore','deepslate_copper_ore','gold_ore','deepslate_gold_ore','redstone_ore','deepslate_redstone_ore','lapis_ore','deepslate_lapis_ore','diamond_ore','deepslate_diamond_ore','emerald_ore','deepslate_emerald_ore','cobblestone','cobbled_deepslate']);
const building=new Set(['dirt','cobblestone','cobbled_deepslate','stone','oak_planks','spruce_planks','birch_planks','jungle_planks','dark_oak_planks','acacia_planks','mangrove_planks','cherry_planks','planks','bricks','brick_block']);
const isAir=b=>b?.name==='air'||b?.name==='cave_air'||b?.name==='void_air';
const same=(a,b)=>a&&b&&a.x===b.x&&a.y===b.y&&a.z===b.z;
const center=p=>({x:p.x+.5,y:p.y+.5,z:p.z+.5});
function ray(terrain,eye,target,hitPoint=center(target)){
 const c=hitPoint,dx=c.x-eye.x,dy=c.y-eye.y,dz=c.z-eye.z,n=Math.hypot(dx,dy,dz);
 if(n>3.5||n<.2)return null;
 let previous=null;
 for(let i=1;i<=Math.ceil(n/.08);i++){const t=Math.min(n,i*.08);
  const p={x:Math.floor(eye.x+dx*t/n),y:Math.floor(eye.y+dy*t/n),z:Math.floor(eye.z+dz*t/n)};
  if(same(p,target)){
   // face entered by ray; only an actual adjacent voxel is accepted.
   if(!previous)return null;
   const off={x:previous.x-p.x,y:previous.y-p.y,z:previous.z-p.z};
   const face=off.y===-1?0:off.y===1?1:off.z===-1?2:off.z===1?3:off.x===-1?4:off.x===1?5:-1;
   return face<0||Math.abs(off.x)+Math.abs(off.y)+Math.abs(off.z)!==1?null:{face};
  }
  if(!same(p,previous)){const b=terrain.block(p.x,p.y,p.z);if(!isAir(b))return null;previous=p;}
 }
 return null;
}
function selectBreak(terrain,eye,mode,predicate=()=>true){
 const feet=Math.round(eye.y-1.62),x0=Math.floor(eye.x),z0=Math.floor(eye.z),targets=[];
 for(let x=x0-3;x<=x0+3;x++)for(let z=z0-3;z<=z0+3;z++)for(let y=feet;y<=feet+3;y++){
  const pos={x,y,z},block=terrain.block(x,y,z);if(!predicate(pos,block))continue;
  if(!block||!Number.isFinite(block.hardness)||block.hardness<0)continue;
  if(mode==='chop'?!/^(?:stripped_)?(?:[a-z_]+_)?log$/.test(block.name):!blocksToMine.has(block.name))continue;
  const hit=ray(terrain,eye,pos);if(!hit)continue;
  const c=center(pos);targets.push({pos,block,face:hit.face,distance:Math.hypot(c.x-eye.x,c.y-eye.y,c.z-eye.z)});
 }
 return targets.sort((a,b)=>mode==='chop'?a.pos.y-b.pos.y||a.distance-b.distance:a.distance-b.distance)[0]??null;
}
function selectBuild(terrain,eye,owner,explicit=null){
 const feet=Math.round(eye.y-1.62),x0=Math.floor(eye.x),z0=Math.floor(eye.z);
 for(const [dx,dz] of explicit?[[explicit.x-x0,explicit.z-z0]]:[[2,0],[-2,0],[0,2],[0,-2],[1,1],[-1,1],[1,-1],[-1,-1]]){
  if(explicit&&explicit.y!==feet)continue;
  const pos={x:x0+dx,y:feet,z:z0+dz},support={x:pos.x,y:pos.y-1,z:pos.z};
  if(Math.hypot(eye.x-(pos.x+.5),eye.z-(pos.z+.5))<1.2)continue;
  if(owner&&Math.hypot(owner.x-(pos.x+.5),owner.z-(pos.z+.5))<1.4)continue;
  const floor=terrain.block(support.x,support.y,support.z);
  if(!floor||floor.runtimeId===null||terrain.classify(support.x,support.y,support.z)!=='floor'||!isAir(terrain.block(pos.x,pos.y,pos.z)))continue;
  const hit=ray(terrain,eye,support,{x:support.x+.5,y:support.y+.97,z:support.z+.5});if(hit?.face!==1)continue;
  return {pos,support,block:floor,face:1};
 }
 return null;
}
const tier=name=>name.startsWith('netherite_')?5:name.startsWith('diamond_')?4:name.startsWith('iron_')?3:name.startsWith('stone_')?2:1;
function canHarvest(tool,block){if(!tool||!block)return false;const n=block.name.replace(/^deepslate_/,'');const required=/^(?:diamond|emerald|redstone|gold)_ore$/.test(n)?3:/^(?:iron|copper|lapis)_ore$/.test(n)?2:1;return tier(tool.name)>=required;}
function chooseTool(life,mode){
 const items=life.hotbar();
 if(mode==='chop'){const axe=items.find(i=>/_axe$/.test(i.name));if(axe)return axe;const slot=life.inventoryStacks?.slice(0,9).findIndex(i=>i?.network_id===0);if(slot>=0)return {slot,item:life.inventoryStacks[slot],name:'mano'};return null;}
 if(mode==='table')return items.find(i=>i.name==='crafting_table')??null;
 if(mode==='mine')return items.filter(i=>/_pickaxe$/.test(i.name)).sort((a,b)=>tier(b.name)-tier(a.name))[0]??null;
 return items.find(i=>building.has(i.name))??null;
}
function equip(client,runtimeId,tool){
 client.queue('mob_equipment',{runtime_entity_id:BigInt(runtimeId),item:tool.item,slot:tool.slot,selected_slot:tool.slot,window_id:'inventory'});
}
function placement(target,eye,tool){
 return {transaction:{legacy:{legacy_request_id:0},transaction_type:'item_use',actions:[],transaction_data:{action_type:'click_block',trigger_type:'player_input',block_position:target.support,face:1,hotbar_slot:tool.slot,hand:'main_hand',held_item:tool.item,player_pos:{x:eye.x,y:eye.y-1.62,z:eye.z},click_pos:{x:.5,y:1,z:.5},block_runtime_id:target.block.runtimeId,client_prediction:'success',client_cooldown_state:'off'}}};
}
module.exports={selectBreak,selectBuild,chooseTool,equip,placement,isAir,canHarvest,ray};
