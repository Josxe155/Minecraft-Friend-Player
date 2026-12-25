'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {Companion,authInput,actionFor,lookAngles}=require('../src/movement');
const {Terrain,decodeSection}=require('../src/terrain');
const {LifeState}=require('../src/life');
const {selectBreak,selectBuild,placement,equip}=require('../src/work');
const {attachChat}=require('../src/game-chat');
const {createSerializer,createDeserializer}=require('bedrock-protocol/src/transforms/serializer');
const version='1.26.51',eye={x:4.5,y:66.62,z:4.5};
const quiet={info(){},warn(){}};
const empty={network_id:0,count:0,metadata:0,has_stack_id:false,block_runtime_id:0,extra:{has_nbt:false,can_place_on:[],can_destroy:[]}};
const item=(id=1)=>({...empty,network_id:id,count:5,block_runtime_id:1});
function zz(num){let n=((num<<1)^(num>>31))>>>0;const bytes=[];while(n>=128){bytes.push((n&127)|128);n>>>=7;}bytes.push(n);return Buffer.from(bytes);}
function flat(air,stone,layer=4){
 const words=Buffer.alloc(512);
 for(let x=0;x<16;x++)for(let z=0;z<16;z++){const i=(x<<8)|(z<<4);const at=Math.floor(i/32)*4;words.writeUInt32LE((words.readUInt32LE(at)|(1<<(i%32)))>>>0,at);}
 return Buffer.concat([Buffer.from([9,1,layer&255,3]),words,zz(2),zz(air),zz(stone)]);
}
function fixture({terrain}={}){
 let time=0,cb=null;const sent=[];const life=new LifeState();const client={options:{version},username:'Bot',queue:(name,params)=>sent.push({name,params})};
 const bot=new EventEmitter();Object.assign(bot,{config:{owner:'Alex',botAlias:'Nexus',chatAccess:'mentions'},life,client,worldIdentity:'test'});
 const c=new Companion(bot,{now:()=>time,interval:f=>{cb=f;return 1;},clear:()=>{cb=null;},logger:quiet,...(terrain?{terrain}:{})});
 bot.companion=c;c.attach(client);const start={runtime_entity_id:10n,player_position:eye,current_tick:3n,dimension:'overworld',block_network_ids_are_hashes:false};life.apply('start_game',start);c.observe('start_game',start);life.apply('spawn');
 const data=require('minecraft-data')('bedrock_'+version),air=data.blocksByName.air.defaultState,stone=data.blocksByName.stone.defaultState;
 if(!terrain)c.observe('level_chunk',{x:0,z:0,dimension:0,sub_chunk_count:1,cache_enabled:false,payload:flat(air,stone)});
 c.observe('add_player',{username:'Alex',runtime_id:20n,unique_id:21n,uuid:'owner',position:{x:8.5,y:66.62,z:4.5}});
 c.observe('move_player',{runtime_id:20n,on_ground:true,position:{x:8.5,y:66.62,z:4.5}});
 return {c,bot,sent,life,client,air,stone,advance(ms=50){time+=ms;cb?.();},timer:()=>cb};
}
test('serialización y decodificación real de movimiento, rotación, tala y construcción en Bedrock 26.x',()=>{
 for(const v of ['1.26.51','1.26.60','1.26.70']){
  const s=createSerializer(v),d=createDeserializer(v);
  const p=authInput({position:eye,pitch:5,yaw:90,tick:10n,delta:{x:-.1,y:0,z:0},walking:true});
  let decoded=d.parsePacketBuffer(s.createPacketBuffer({name:'player_auth_input',params:p})).data.params;
  assert.deepEqual(decoded.input_data,['up']);assert.equal(decoded.tick,10n);
  const dig=authInput({position:eye,pitch:0,yaw:0,tick:11n,blockAction:{action:'start_break',position:{x:5,y:65,z:5},face:4}});
  decoded=d.parsePacketBuffer(s.createPacketBuffer({name:'player_auth_input',params:dig})).data.params;
  assert.equal(decoded.block_action[0].action,'start_break');
  const target={support:{x:6,y:64,z:4},block:{runtimeId:1}},tool={slot:0,item:item()};
  assert.ok(s.createPacketBuffer({name:'inventory_transaction',params:placement(target,eye,tool)}).length>0);
  equip({queue:(name,params)=>assert.ok(s.createPacketBuffer({name,params}).length>0)},10n,tool);
  assert.ok(s.createPacketBuffer({name:'animate',params:{action_id:'swing_arm',runtime_entity_id:10n,data:0,has_swing_source:false}}).length>0);
 }
 assert.throws(()=>authInput({position:{x:NaN,y:0,z:0},tick:0n}),/inválida/);
});
test('rotaciones y órdenes naturales se distinguen de conversación',()=>{
 assert.equal(actionFor('Sígueme!'),'follow');assert.equal(actionFor('Mírame'),'look');assert.equal(actionFor('quieto'),'stop');assert.equal(actionFor('tala un árbol'),'tree');
 assert.equal(actionFor('cómo se tala un árbol'),null);assert.equal(actionFor('construye'),'build');
 assert.equal(lookAngles(eye,{...eye,x:eye.x+1}).yaw,-90);
});
test('decodifica paletas de red cero bits, índices negativos y bloques mixtos',()=>{
 const single=decodeSection(Buffer.concat([Buffer.from([9,1,255,1]),zz(-1234)]));
 assert.equal(single.y,-1);assert.equal(single.layers[0][4095],-1234);
 const mixed=decodeSection(flat(1,2));assert.equal(mixed.layers[0][0],2);assert.equal(mixed.layers[0][1],1);assert.equal(mixed.layers[0][(15<<8)|(15<<4)],2);
 assert.throws(()=>decodeSection(Buffer.from([9,1,4,3,0])),/truncados/);
 assert.throws(()=>decodeSection(Buffer.from([8,1,1])),/desconocida/);
});
test('terreno conocido exige soporte y aire; desconocido, hueco y obstáculo no se recorren',()=>{
 const {c,air,stone}=fixture();assert.equal(c.terrain.safe(eye),true);
 assert.equal(c.terrain.safe({x:40,y:eye.y,z:40}),null);
 c.terrain.observe('update_block',{position:{x:4,y:65,z:4},block_runtime_id:stone,layer:0});assert.equal(c.terrain.safe(eye),false);
 c.terrain.observe('update_block',{position:{x:4,y:65,z:4},block_runtime_id:air,layer:0});assert.equal(c.terrain.safe(eye),true);
 c.terrain.observe('update_block',{position:{x:4,y:64,z:4},block_runtime_id:air,layer:0});assert.equal(c.terrain.safe(eye),false);
});
test('paleta de runtime IDs hash de Bedrock 26.52 se resuelve con datos reales',()=>{
 const reg=require('prismarine-registry')('bedrock_'+version);reg.handleStartGame({itemstates:[],block_network_ids_are_hashes:true});
 const find=name=>Number(Object.keys(reg.blocksByRuntimeId).find(id=>reg.blocksByRuntimeId[id].name===name));
 const t=new Terrain({registryFactory:()=>reg});t.begin(version,{dimension:0,block_network_ids_are_hashes:true});
 t.observe('level_chunk',{x:0,z:0,dimension:0,sub_chunk_count:1,cache_enabled:false,payload:flat(find('air'),find('stone'))});
 assert.equal(t.safe(eye),true);
});
test('petición de subchunk limitada, datos sin solicitar ignorados y cambio de dimensión limpia caché',()=>{
 let now=0,requests=[];const t=new Terrain({now:()=>now});t.begin(version,{dimension:0,block_network_ids_are_hashes:false});
 const client={queue:(name,params)=>requests.push({name,params})};
 const unseen={origin:{x:9,y:4,z:9},dimension:0,cache_enabled:false,entries:[{dx:0,dy:0,dz:0,result:'success_all_air'}]};
 t.observe('subchunk',unseen);assert.equal(t.sections.size,0);
 assert.equal(t.request(client,[eye]),true);assert.equal(t.request(client,[eye]),false);assert.equal(requests[0].name,'subchunk_request');
 t.observe('subchunk',{...unseen,origin:{x:0,y:4,z:0}});assert.equal(t.sections.size,1);
 assert.equal(t.safe(eye),false);now=100000;assert.equal(t.safe(eye),null);t.changeDimension('nether');assert.equal(t.sections.size,0);
});
test('seguimiento produce pequeños desplazamientos, nunca modifica coordenadas confirmadas',()=>{
 const f=fixture();assert.match(f.c.command('follow'),/Modo seguimiento/);
 for(let i=0;i<6;i++)f.advance();
 const moves=f.sent.filter(x=>x.name==='player_auth_input'&&x.params.input_data.includes('up'));
 assert.ok(moves.length>=6);assert.ok(moves.every(x=>Math.hypot(x.params.delta.x,x.params.delta.z)<=.10001&&x.params.delta.y===0));
 assert.ok(f.c.predicted.x>eye.x);assert.equal(f.life.snapshot().position.x,eye.x);
 f.c.command('stop');assert.equal(f.timer(),null);assert.equal(f.sent.at(-1).params.input_data.length,0);
});
test('movimiento no camina sobre terreno desconocido; solicita datos y no inventa aire',()=>{
 const t=new Terrain();const f=fixture({terrain:t});f.c.command('follow');f.advance();
 assert.ok(f.sent.some(x=>x.name==='subchunk_request'));assert.ok(!f.sent.some(x=>x.name==='player_auth_input'&&x.params.input_data.includes('up')));
});
test('un obstáculo, corrección, daño, desconexión o propietario fuera del alcance detienen seguimiento',()=>{
 const f=fixture();f.c.command('follow');f.c.observe('correct_player_move_prediction',{prediction_type:'player',position:eye,on_ground:true,tick:8n});assert.equal(f.c.mode,'idle');assert.equal(f.timer(),null);
 f.c.command('follow');f.life.apply('set_health',{health:20});f.c.observe('set_health',{health:20});
 f.life.apply('set_health',{health:18});f.c.observe('set_health',{health:18});assert.equal(f.c.mode,'idle');
 const g=fixture();g.c.command('follow');g.c.observe('remove_entity',{entity_id_self:21n});assert.equal(g.c.mode,'idle');
 const h=fixture();h.c.command('follow');h.bot.client=null;h.advance();assert.equal(h.c.mode,'idle');
});
test('propietario usa gamertag y XUID cuando está disponible',()=>{
 const {c}=fixture();c.observe('player_list',{records:[{type:'add',username:'Alex',xbox_user_id:'123',uuid:'owner'}]});
 assert.ok(c.isOwner('alex',{xuid:'123'}));assert.ok(!c.isOwner('alex',{xuid:'999'}));assert.ok(!c.isOwner('alex',{xuid:''}));assert.ok(!c.isOwner('alex',{}));assert.ok(!c.isOwner('Otro',{xuid:'123'}));
});
test('acciones de juego nunca se delegan al modelo y parar ignora el bloqueo del chatbot',async()=>{
 const f=fixture();let sends=[];let release;let aiCalls=0;
 attachChat(f.bot,{config:f.bot.config,logger:quiet,send:(_c,msg)=>sends.push(msg),ai:{complete:async()=>{aiCalls++;return null}},memory:{read:()=>new Promise(r=>release=r)}});
 f.bot.emit('game-chat',{type:'chat',source_name:'Alex',message:'@Nexus hola'},f.client);
 await new Promise(r=>setImmediate(r));
 f.bot.emit('game-chat',{type:'chat',source_name:'Otro',message:'@Nexus sígueme'},f.client);assert.equal(f.c.mode,'idle');
 f.bot.emit('game-chat',{type:'chat',source_name:'Alex',message:'@Nexus sígueme'},f.client);assert.equal(f.c.mode,'follow');
 f.bot.emit('game-chat',{type:'chat',source_name:'Alex',message:'@Nexus quieto'},f.client);assert.equal(f.c.mode,'idle');assert.ok(sends.some(x=>/propietario/.test(x)));
 release([]);await new Promise(r=>setImmediate(r));assert.equal(aiCalls,1);
});
test('recursos de inventario usan nombres del registro y conservan la barra rápida real',()=>{
 const life=new LifeState();life.apply('item_registry',{itemstates:[{name:'minecraft:wooden_pickaxe',runtime_id:1}]});
 life.apply('inventory_content',{window_id:'inventory',input:[item(),empty]});assert.deepEqual(life.resources(),[{name:'minecraft:wooden_pickaxe',count:5}]);assert.equal(life.hotbar()[0].slot,0);
});
test('tala y minería seleccionan solo bloques observados y visibles al alcance',()=>{
 const f=fixture(),d=require('minecraft-data')('bedrock_'+version);const log=d.blocksByName.oak_log.defaultState;
 f.c.terrain.observe('update_block',{position:{x:6,y:65,z:4},block_runtime_id:log,layer:0});
 assert.equal(selectBreak(f.c.terrain,eye,'chop').block.name,'oak_log');
 f.c.terrain.observe('update_block',{position:{x:6,y:65,z:4},block_runtime_id:f.stone,layer:0});
 assert.equal(selectBreak(f.c.terrain,eye,'mine').block.name,'stone');
 assert.equal(selectBreak(f.c.terrain,eye,'chop'),null);
});
test('tarea de tala espera actualización real antes de declarar bloque roto',()=>{
 const f=fixture(),d=require('minecraft-data')('bedrock_'+version);const log=d.blocksByName.oak_log.defaultState;
 f.life.apply('inventory_content',{window_id:'inventory',input:[empty]});
 f.c.terrain.observe('update_block',{position:{x:6,y:65,z:4},block_runtime_id:log,layer:0});
 assert.match(f.c.command('chop'),/Tarea iniciada/);assert.equal(f.c.mode,'chop');assert.equal(f.sent.find(x=>x.name==='player_auth_input').params.block_action[0].action,'start_break');
 f.advance(7000);assert.ok(f.sent.some(x=>x.params.block_action?.[0].action==='predict_break'));assert.equal(f.c.mode,'chop');
 f.c.terrain.observe('update_block',{position:{x:6,y:65,z:4},block_runtime_id:f.air,layer:0});f.advance();
 assert.equal(f.c.mode,'idle');assert.match(f.c.reason,/confirmado/);
});
test('colocación no altera inventario local y requiere confirmación exacta',()=>{
 const f=fixture(),d=require('minecraft-data')('bedrock_'+version);
 f.life.apply('item_registry',{itemstates:[{name:'minecraft:cobblestone',runtime_id:1}]});f.life.apply('inventory_content',{window_id:'inventory',input:[item()]});
 const target=selectBuild(f.c.terrain,eye,f.c.ownerPosition());assert.ok(target);
 assert.match(f.c.command('build'),/colocación enviada/);assert.equal(f.life.resources()[0].count,5);assert.equal(f.c.mode,'build');
 f.c.terrain.observe('update_block',{position:target.pos,block_runtime_id:d.blocksByName.cobblestone.defaultState,layer:0});f.advance();
 assert.equal(f.c.mode,'idle');assert.match(f.c.reason,/confirmado/);assert.equal(f.life.resources()[0].count,5);
});
test('plan de árbol continúa solo por el mismo tronco y tras confirmación del primer bloque',()=>{
 const f=fixture(),d=require('minecraft-data')('bedrock_'+version),log=d.blocksByName.oak_log.defaultState;
 f.life.apply('inventory_content',{window_id:'inventory',input:[empty]});
 for(const pos of [{x:6,y:65,z:4},{x:6,y:66,z:4},{x:7,y:65,z:4}])f.c.terrain.observe('update_block',{position:pos,block_runtime_id:log,layer:0});
 assert.match(f.c.command('tree'),/Tarea iniciada/);
 const first=f.c.task.target.pos;assert.equal(first.x,6);assert.equal(first.y,65);
 f.c.terrain.observe('update_block',{position:first,block_runtime_id:f.air,layer:0});f.advance();
 assert.equal(f.c.mode,'chop');assert.equal(f.c.task.target.pos.x,6);assert.equal(f.c.task.target.pos.y,66);
 f.c.command('stop');assert.equal(f.c.mode,'idle');
});
test('plan de muro espera inventario real antes de colocar el siguiente bloque',()=>{
 const f=fixture(),d=require('minecraft-data')('bedrock_'+version);
 f.life.apply('item_registry',{itemstates:[{name:'minecraft:cobblestone',runtime_id:1}]});f.life.apply('inventory_content',{window_id:'inventory',input:[item()]});
 assert.match(f.c.command('wall'),/colocación enviada/);
 const first=f.c.task.target.pos;
 f.c.terrain.observe('update_block',{position:first,block_runtime_id:d.blocksByName.cobblestone.defaultState,layer:0});f.advance();
 assert.equal(f.sent.filter(x=>x.name==='inventory_transaction').length,1);
 f.life.apply('inventory_slot',{window_id:'inventory',slot:0,item:{...item(),count:4}});f.advance();
 assert.equal(f.sent.filter(x=>x.name==='inventory_transaction').length,2,f.c.reason);
 f.c.command('stop');
});
test('plan de minería descarta minerales que no puede cosechar el pico equipado',()=>{
 const {canHarvest}=require('../src/work');
 assert.equal(canHarvest({name:'wooden_pickaxe'},{name:'iron_ore'}),false);
 assert.equal(canHarvest({name:'stone_pickaxe'},{name:'deepslate_diamond_ore'}),false);
 assert.equal(canHarvest({name:'iron_pickaxe'},{name:'deepslate_diamond_ore'}),true);
});
