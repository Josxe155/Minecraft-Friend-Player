'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {checkConfig}=require('../src/config');
const {optionsFor}=require('../src/bot');
const {GoalDirector,goalFor,countMatching,matchesMaterialBlock}=require('../src/goals');
const {flatResourcePath}=require('../src/navigation');
const {LifeState}=require('../src/life');
const {knowledgeFor,searchWiki,recipePlan,RecipeBook}=require('../src/knowledge');
const quiet={info(){},warn(){}};
test('servidores Bedrock explícitos con RakNet JS y Microsoft; no contraseña en configuración',()=>{
 const c=checkConfig({account:'local',connection:'server',serverHost:'example.invalid',serverPort:19133,version:'26.52',password:'not used'});
 const o=optionsFor(c);assert.equal(o.host,'example.invalid');assert.equal(o.port,19133);assert.equal(o.offline,false);assert.equal(o.raknetBackend,'jsp-raknet');assert.equal(o.skipPing,true);assert.equal(o.password,undefined);assert.equal(c.password,undefined);
 assert.throws(()=>checkConfig({account:'x',connection:'server',serverHost:'https://user:pass@example.invalid'}),/dominio/);
 assert.throws(()=>checkConfig({account:'x',connection:'server',serverHost:'example.invalid',serverPort:0}),/Puerto/);
});
test('semilla privada validada como entero de 64 bits, nunca se envía a protocolo',()=>{
 const cfg=checkConfig({account:'local',connection:'friend',worldSeed:'-9223372036854775808'});
 assert.equal(cfg.worldSeed,'-9223372036854775808');assert.equal(optionsFor(cfg).worldSeed,undefined);
 assert.throws(()=>checkConfig({account:'local',connection:'friend',worldSeed:'9223372036854775808'}),/Semilla/);
});
test('objetivos naturales: 64 stacks son 4096; límites y recursos exactos',()=>{
 assert.deepEqual(goalFor('consigue 64 stacks de madera'),{type:'collect',material:'wood',amount:4096});
 assert.deepEqual(goalFor('consígueme 12 diamantes'),{type:'collect',material:'diamond',amount:12});
 assert.deepEqual(goalFor('anda a la madera'),{type:'collect',material:'wood',amount:16});
 assert.deepEqual(goalFor('consigue 65 stacks de madera'),{type:'invalid'});
 assert.equal(goalFor('qué son los diamantes'),null);assert.equal(matchesMaterialBlock('diamond',{name:'deepslate_diamond_ore'}),true);assert.equal(matchesMaterialBlock('diamond',{name:'stone'}),false);
});
test('cuenta objetos reales, no bloques rotos ni objetos de nombre desconocido',()=>{
 const life=new LifeState();life.apply('item_registry',{itemstates:[{runtime_id:7,name:'minecraft:oak_log'},{runtime_id:8,name:'minecraft:diamond'}]});
 life.apply('inventory_content',{window_id:'inventory',input:[{network_id:7,count:64},{network_id:8,count:2}]});
 assert.equal(countMatching(life,'wood'),64);assert.equal(countMatching(life,'diamond'),2);
 life.apply('inventory_slot',{window_id:'inventory',slot:1,item:{network_id:7,count:3}});assert.equal(countMatching(life,'wood'),67);
 life.apply('inventory_slot',{window_id:'inventory',slot:1,item:{network_id:99,count:3}});assert.equal(countMatching(life,'wood'),null);
});
test('director detiene al comprobar cantidad real o falta de recogida',()=>{
 const life=new LifeState();life.apply('spawn');life.apply('item_registry',{itemstates:[{runtime_id:7,name:'minecraft:oak_log'}]});life.apply('inventory_content',{window_id:'inventory',input:[{network_id:7,count:2},{network_id:0,count:0}]});
 let now=0;let calls=0;const companion={mode:'idle',reason:'',danger:()=>false,halt(reason){this.mode='idle';this.reason=reason;},startWork(mode,plan){assert.equal(plan.goalMaterial,'wood');calls++;this.mode=mode;return 'iniciada';}};
 const bot={life,client:{},companion};
 const g=new GoalDirector(bot,{now:()=>now,interval:()=>1,clear(){},logger:quiet});
 assert.match(g.start({material:'wood',amount:3}),/2\/3/);assert.equal(calls,1);
 companion.mode='idle';companion.reason='bloque roto confirmado por el mundo';g.tick();assert.equal(calls,1); // No pickup yet.
 life.apply('inventory_slot',{window_id:'inventory',slot:0,item:{network_id:7,count:3}});g.tick();assert.equal(g.goal.state,'complete');
 const g2=new GoalDirector(bot,{now:()=>now,interval:()=>1,clear(){},logger:quiet});g2.start({material:'wood',amount:4});companion.mode='idle';companion.reason='bloque roto confirmado por el mundo';now+=21000;g2.tick();assert.equal(g2.goal.state,'paused');assert.match(g2.goal.reason,/recogida/);
});
test('navegación plana rodea obstáculo conocido en vez de atravesarlo',()=>{
 // Floor y=64 and air above, a wall at x=2,z=0; resource at x=6,z=0.
 const terrain={safe:p=>!(Math.floor(p.x)===2&&Math.floor(p.z)===0)&&Math.abs(p.x)<9&&Math.abs(p.z)<9,
 block:(x,y,z)=>({name:y===65&&x===6&&z===0?'oak_log':y===65&&x===2&&z===0?'stone':y<=64?'stone':'air'})};
 const route=flatResourcePath(terrain,{x:.5,y:66.62,z:.5},'wood');
 assert.ok(route?.length);assert.ok(route.every(p=>terrain.safe(p)));assert.ok(route.some(p=>Math.floor(p.z)!==0));
});
test('consulta pública de Wiki usa origen fijo, timeout y datos mínimos',async()=>{
 assert.deepEqual(knowledgeFor('busca en wiki diamante'),{type:'wiki',query:'diamante'});
 let calls=0;
 const answer=await searchWiki('Diamond Ore',{fetchImpl:async url=>{calls++;assert.equal(url.hostname,'minecraft.wiki');assert.equal(url.searchParams.get('srsearch'),'Diamond Ore');return {ok:true,json:async()=>({query:{search:[{title:'Diamond Ore',snippet:'<b>Diamond</b> ore'}]}})};}});
 assert.match(answer,/https:\/\/minecraft.wiki\/w\/Diamond%20Ore/);assert.equal(calls,1);
 await searchWiki('private@example.invalid',{fetchImpl:async()=>{calls++;}});assert.equal(calls,1);
 assert.match(await searchWiki('diamante',{fetchImpl:async()=>{throw Error('unavailable')}}),/No pude consultar/);
});
test('recetas informan materiales reales y nunca simulan fabricación',()=>{
 const life=new LifeState();life.apply('item_registry',{itemstates:[{runtime_id:3,name:'minecraft:oak_planks'},{runtime_id:9,name:'minecraft:wooden_axe'}]});life.apply('inventory_content',{window_id:'inventory',input:[{network_id:3,count:3}]});
 const book=new RecipeBook();book.observe({clear_recipes:true,shaped_recipes:[{network_id:100,block:'crafting_table',output:[{network_id:9}]}]});
 assert.deepEqual(book.lookup('wooden_axe',life),[100]);assert.match(recipePlan('axe',life,book),/2 palos/);assert.match(recipePlan('axe',life,book),/pendiente/);
 assert.deepEqual(knowledgeFor('craftea un hacha'),{type:'recipe',key:'axe'});
});
test('objeto caído conocido permite ruta de recogida sin sumar inventario ficticio',()=>{
 const {flatPointPath}=require('../src/navigation');
 const terrain={safe:p=>Math.abs(p.x)<10&&Math.abs(p.z)<10};
 const route=flatPointPath(terrain,{x:.5,y:66.62,z:.5},{x:3.5,y:65.1,z:.5});
 assert.ok(route?.length);assert.equal(route.at(-1).x,3.5);
 assert.equal(flatPointPath(terrain,{x:.5,y:66.62,z:.5},{x:3.5,y:62,z:.5}),null);
});

test('órdenes naturales nuevas conservan cantidad y material',()=>{
 assert.deepEqual(goalFor('andar a la madera'),{type:'collect',material:'wood',amount:16});
 assert.deepEqual(goalFor('recoge 64 stacks de troncos'),{type:'collect',material:'wood',amount:4096});
 assert.deepEqual(goalFor('conseguir 12 diamantes'),{type:'collect',material:'diamond',amount:12});
});
test('ruta de recogida puede alcanzar una celda por otra dirección cuando un borde está bloqueado',()=>{
 const {flatPointPath}=require('../src/navigation');
 const eye={x:.5,y:1.62,z:.5},target={x:1.5,y:0,z:.5};
 const terrain={safe(p){
  if(p.x===1&&p.z===.5)return false;
  return p.x>=.5&&p.x<=1.5&&p.z>=.5&&p.z<=1.5;
 }};
 const route=flatPointPath(terrain,eye,target);
 assert.ok(route);assert.deepEqual(route.at(-1),{x:1.5,y:1.62,z:.5});
});
