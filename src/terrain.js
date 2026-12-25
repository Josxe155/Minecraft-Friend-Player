'use strict';
// Bounded read-only Bedrock network subchunk cache. Unknown/cached/custom data
// never becomes air. Coordinates are blocks; movement input uses the eye position.
const AIR=new Set(['air','cave_air','void_air']);
const FLOOR=new Set(['stone','dirt','grass_block','grass','cobblestone','deepslate','cobbled_deepslate','bedrock','sandstone','red_sandstone','granite','diorite','andesite','polished_granite','polished_diorite','polished_andesite','stonebrick','stone_bricks','bricks','brick_block','oak_planks','spruce_planks','birch_planks','jungle_planks','acacia_planks','dark_oak_planks','mangrove_planks','cherry_planks','planks','netherrack','end_stone','obsidian','smooth_stone','concrete','terracotta','white_concrete','white_terracotta','glass']);
const bitsAllowed=new Set([0,1,2,3,4,5,6,8,16]);
const key=(x,y,z)=>x+','+y+','+z;
const index=(x,y,z)=>((x&15)<<8)|((z&15)<<4)|(y&15);
const dim=v=>({overworld:0,nether:1,end:2})[v]??(Number.isInteger(v)?v:null);
function decodeSection(buffer,offset=0){
 if(!Buffer.isBuffer(buffer)||buffer.length>2*1024*1024)throw Error('Subchunk inválido.');
 let at=offset;
 const byte=()=>{if(at>=buffer.length)throw Error('Subchunk incompleto.');return buffer[at++];};
 const signed=()=>{
  let n=0;
  for(let i=0;i<5;i++){const b=byte();if(i===4&&(b&0xf0))throw Error('Varint demasiado largo.');n|=(b&127)<<(7*i);if((b&128)===0)return (n>>>1)^-(n&1);}
  throw Error('Varint sin terminar.');
 };
 const version=byte();if(version!==9)throw Error('Versión de subchunk desconocida.');
 const count=byte();if(count<1||count>2)throw Error('Capas desconocidas.');
 const rawY=byte(),y=rawY>127?rawY-256:rawY;
 const layers=[];
 for(let i=0;i<count;i++){
  const header=byte(),bits=header>>>1;
  if(!(header&1)||!bitsAllowed.has(bits))throw Error('Paleta de red no admitida.');
  const per=bits?Math.floor(32/bits):0;
  const words=bits?Math.ceil(4096/per):0;
  const start=at;at+=words*4;if(at>buffer.length)throw Error('Datos de bloques truncados.');
  const size=bits?signed():1;if(size<1||size>4096||(bits&&size>2**bits))throw Error('Paleta fuera de rango.');
  const palette=Array.from({length:size},signed);
  const ids=new Int32Array(4096);
  if(!bits)ids.fill(palette[0]);
  else for(let j=0;j<4096;j++){
   const word=buffer.readUInt32LE(start+4*Math.floor(j/per));
   const id=(word>>>((j%per)*bits))&((1<<bits)-1);
   if(id>=size)throw Error('Índice de bloque inválido.');ids[j]=palette[id];
  }
  layers.push(ids);
 }
 return {y,layers,offset:at};
}
class Terrain {
 constructor({now=Date.now,maxSections=96,registryFactory=v=>require('prismarine-registry')('bedrock_'+v)}={}){this.now=now;this.maxSections=maxSections;this.registryFactory=registryFactory;this.clear();}
 clear(){this.sections=new Map();this.dimension=null;this.registry=null;this.registryFailed=false;this.version=null;this.hashes=null;this.requested=new Map();this.lastRequest=-Infinity;}
 begin(version,p){this.clear();this.version=version;this.dimension=dim(p.dimension);this.hashes=typeof p.block_network_ids_are_hashes==='boolean'?p.block_network_ids_are_hashes:null;}
 changeDimension(v){this.sections.clear();this.requested.clear();this.dimension=dim(v);this.lastRequest=-Infinity;}
 ensureRegistry(){
  if(this.registry)return true;if(this.registryFailed||!this.version||this.hashes===null)return false;
  try{
   const r=this.registryFactory(this.version);r.handleStartGame({itemstates:[],block_network_ids_are_hashes:this.hashes});
   if(!r.blocksByRuntimeId)return false;this.registry=r;return true;
  }catch{this.registryFailed=true;return false;}
 }
 put(x,y,z,section){const k=key(x,y,z);this.sections.delete(k);this.sections.set(k,{...section,at:this.now()});this.requested.delete(k);while(this.sections.size>this.maxSections)this.sections.delete(this.sections.keys().next().value);}
 section(x,y,z){const k=key(x,y,z),s=this.sections.get(k);if(!s||this.now()-s.at>90000)return null;return s;}
 observe(event,p){
  if(!p||typeof p!=='object'||this.dimension===null)return;
  if(event==='level_chunk'){
   if(p.dimension!==undefined&&dim(p.dimension)!==this.dimension)return;
   if(!Number.isInteger(p.x)||!Number.isInteger(p.z))return;
   // A new column supersedes stale sections; sentinel counts mean explicit subchunk requests.
   for(const k of this.sections.keys()){const [x,,z]=k.split(',').map(Number);if(x===p.x&&z===p.z)this.sections.delete(k);}
   if(p.cache_enabled||!Number.isInteger(p.sub_chunk_count)||p.sub_chunk_count<1||p.sub_chunk_count>64||!Buffer.isBuffer(p.payload))return;
   try{
    let at=0;const decoded=[];
    for(let i=0;i<p.sub_chunk_count;i++){const s=decodeSection(p.payload,at);at=s.offset;decoded.push(s);}
    for(const s of decoded)this.put(p.x,s.y,p.z,s);
   }catch{/* Do not guess blocks. */}
  }
  if(event==='subchunk'){
   if(p.cache_enabled||dim(p.dimension)!==this.dimension||!p.origin||!Array.isArray(p.entries))return;
   const o=p.origin;
   if(!['x','y','z'].every(k=>Number.isInteger(o[k])))return;
   for(const e of p.entries.slice(0,64)){
    if(!e||!['dx','dy','dz'].every(k=>Number.isInteger(e[k])))continue;
    const x=o.x+e.dx,y=o.y+e.dy,z=o.z+e.dz;const k=key(x,y,z);
    // Only cache explicit requests from this client; don't treat absent data as air.
    if(!this.requested.has(k))continue;
    if(e.result==='success_all_air'){this.put(x,y,z,{allAir:true,layers:[]});continue;}
    if(e.result!=='success'){this.sections.delete(k);continue;}
    try{const s=decodeSection(e.payload);if(s.y!==y)throw Error('Sección diferente.');this.put(x,y,z,s);}catch{this.sections.delete(k);}
   }
  }
  if(event==='update_block'){
   const b=p.position;if(!b||!['x','y','z'].every(k=>Number.isInteger(b[k])))return;
   const x=b.x>>4,y=b.y>>4,z=b.z>>4,s=this.section(x,y,z);
   if(!s)return;
   if(s.allAir||!Number.isInteger(p.block_runtime_id)||!s.layers[p.layer??0]){this.sections.delete(key(x,y,z));return;}
   s.layers[p.layer??0][index(b.x,b.y,b.z)]=p.block_runtime_id|0;
  }
  if(event==='update_subchunk_blocks'&&['x','y','z'].every(k=>Number.isInteger(p[k]))){this.sections.delete(key(p.x,p.y,p.z));this.sections.delete(key(p.x>>4,p.y>>4,p.z>>4));}
 }
 block(x,y,z){
  const s=this.section(x>>4,y>>4,z>>4);if(!s)return null;
  if(s.allAir)return {name:'air',runtimeId:null};
  if(!this.ensureRegistry())return null;
  const id=s.layers[0][index(x,y,z)];
  const b=this.registry.blocksByRuntimeId[id]??this.registry.blocksByRuntimeId[id>>>0];
  if(!b||typeof b.name!=='string')return null;
  for(const layer of s.layers.slice(1)){const extra=layer[index(x,y,z)],v=this.registry.blocksByRuntimeId[extra]??this.registry.blocksByRuntimeId[extra>>>0];if(!v||!AIR.has(v.name.replace(/^minecraft:/,'')))return null;}
  return {name:b.name.replace(/^minecraft:/,''),runtimeId:id>>>0,hardness:b.hardness,boundingBox:b.boundingBox};
 }
 classify(x,y,z){
  const s=this.section(x>>4,y>>4,z>>4);if(!s)return null;
  if(s.allAir)return 'air';
  if(!this.ensureRegistry())return null;
  const ids=s.layers.map(layer=>layer[index(x,y,z)]);let base=null;
  for(let i=0;i<ids.length;i++){
   const b=this.registry.blocksByRuntimeId[ids[i]]??this.registry.blocksByRuntimeId[ids[i]>>>0];
   if(!b||typeof b.name!=='string')return null;
   const name=b.name.replace(/^minecraft:/,'');
   if(i>0&&!AIR.has(name))return 'blocked';
   if(i===0)base=AIR.has(name)?'air':FLOOR.has(name)&&b.boundingBox==='block'?'floor':'blocked';
  }
  return base;
 }
 // A conservative rectangular player footprint, eye offset 1.62. Only full,
 // known support and two blocks of air are allowed; slabs/slopes are unknown.
 safe(position){
  if(!position||!['x','y','z'].every(k=>Number.isFinite(position[k])))return false;
  const feet=position.y-1.62,y=Math.round(feet);if(Math.abs(feet-y)>.09)return false;
  let unknown=false;
  for(const x of new Set([Math.floor(position.x-.31),Math.floor(position.x+.31)]))for(const z of new Set([Math.floor(position.z-.31),Math.floor(position.z+.31)])){
   const below=this.classify(x,y-1,z),a=this.classify(x,y,z),b=this.classify(x,y+1,z);
   if((below!==null&&below!=='floor')||(a!==null&&a!=='air')||(b!==null&&b!=='air'))return false;
   if(below===null||a===null||b===null)unknown=true;
  }
  return unknown?null:true;
 }
 request(client,positions){
  if(this.dimension===null||this.now()-this.lastRequest<1500||!Array.isArray(positions)||!positions.length)return false;
  const p=positions[0],origin={x:Math.floor(p.x/16),y:Math.floor((p.y-1.62)/16),z:Math.floor(p.z/16)};
  const requests=[];const marked=[];
  for(const pos of positions.slice(0,8)){
   const feet=Math.round(pos.y-1.62);
   for(const x of new Set([Math.floor(pos.x-.31)>>4,Math.floor(pos.x+.31)>>4]))for(const z of new Set([Math.floor(pos.z-.31)>>4,Math.floor(pos.z+.31)>>4]))for(const y of new Set([(feet-1)>>4,feet>>4,(feet+1)>>4])){
    const k=key(x,y,z);if(this.section(x,y,z)||(this.requested.has(k)&&this.now()-this.requested.get(k)<5000)||marked.includes(k))continue;
    const d={x:x-origin.x,y:y-origin.y,z:z-origin.z};if(Object.values(d).some(v=>Math.abs(v)>8)||requests.length>=8)continue;
    requests.push(d);marked.push(k);
   }
  }
  if(!requests.length)return false;
  try{client.queue('subchunk_request',{dimension:this.dimension,requests,origin});this.lastRequest=this.now();for(const k of marked)this.requested.set(k,this.now());while(this.requested.size>128)this.requested.delete(this.requested.keys().next().value);return true;}catch{return false;}
 }
}
module.exports={Terrain,decodeSection};
