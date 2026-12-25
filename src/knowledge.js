'use strict';
const normalize=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/[.!?¿¡]+$/g,'');
const WIKI_API='https://minecraft.wiki/api.php';
const CHUNKBASE='https://www.chunkbase.com/apps/seed-map';
const DIAMOND='Los diamantes se generan bajo Y=16 y son más frecuentes a mayor profundidad. Busca cerca de Y=-59, con pico de hierro o mejor y cuidado con lava.';
const RECIPE={
 table:{label:'mesa de crafteo',output:'crafting_table',ingredients:{planks:4},message:'Mesa de crafteo: 4 tablas en cuadrícula 2×2.'},
 axe:{label:'hacha de madera',output:'wooden_axe',ingredients:{planks:3,stick:2},message:'Hacha de madera: 3 tablas y 2 palos en una mesa de crafteo.'},
 pick:{label:'pico de madera',output:'wooden_pickaxe',ingredients:{planks:3,stick:2},message:'Pico de madera: 3 tablas y 2 palos en una mesa de crafteo.'},
 sticks:{label:'palos',output:'stick',ingredients:{planks:2},message:'Palos: 2 tablas verticales producen 4 palos.'},
 planks:{label:'tablas',output:'planks',ingredients:{log:1},message:'Tablas: un tronco produce 4 tablas.'}
};
class RecipeBook{
 constructor(){this.clear();}
 clear(){this.rows=[];}
 observe(p){
  if(!p||typeof p!=='object')return;
  if(p.clear_recipes)this.clear();
  const all=[...(Array.isArray(p.shaped_recipes)?p.shaped_recipes.slice(0,4096):[]),...(Array.isArray(p.shapeless_recipes)?p.shapeless_recipes.slice(0,4096):[])];
  for(const r of all){
   if(!Number.isInteger(r?.network_id)||!Array.isArray(r.output)||r.output.length>16)continue;
   const ids=r.output.map(x=>x?.network_id??x?.id).filter(Number.isInteger);
   if(ids.length)this.rows.push({id:r.network_id,outputs:ids,block:String(r.block??'').slice(0,30)});
  }
  if(this.rows.length>8192)this.rows=this.rows.slice(-8192);
 }
 lookup(name,life){return this.rows.filter(r=>r.outputs.some(id=>life.itemNames.get(id)?.replace(/^minecraft:/,'')===name)).map(r=>r.id);}
}
function recipePlan(key,life,book){
 const recipe=RECIPE[key];if(!recipe)return null;const counts={planks:0,stick:0,log:0};let unknown=!life.inventoryStacks;
 for(const i of life.inventoryStacks??[]){
  if(!i?.count||!i.network_id)continue;
  const n=life.itemNames.get(i.network_id)?.replace(/^minecraft:/,'');if(!n){unknown=true;continue;}
  if(/(?:^|_)planks$/.test(n))counts.planks+=i.count;
  if(n==='stick')counts.stick+=i.count;
  if(/(?:^|_)log$/.test(n))counts.log+=i.count;
 }
 const missing=Object.entries(recipe.ingredients).filter(([name,count])=>counts[name]<count).map(([name,count])=>(count-counts[name])+' '+({planks:'tablas',stick:'palos',log:'troncos'})[name]);
 const suffix=unknown?' Inventario sin confirmar.':missing.length?' Faltan: '+missing.join(', ')+'.':' Materiales visibles suficientes.';
 // No craft transaction until the complete authoritative stack protocol is tested.
 return recipe.message+suffix+' Crafteo automático aún pendiente.';
}
function knowledgeFor(input){
 const c=normalize(input);
 if(/^(?:en que capa (?:hay|estan|encuentro|se encuentran) (?:los )?diamantes|capa de diamantes|donde (?:hay|encuentro|estan) (?:los )?diamantes)$/.test(c))return {type:'diamond'};
 if(['chunkbase','chunk base','mapa de semillas','mapa de estructuras'].includes(c))return {type:'map'};
 let m=c.match(/^(?:craftea|craftear|crear|haz|receta de) (?:una? |el |la |los |las )?(mesa de crafteo|mesa de trabajo|hacha(?: de madera)?|pico(?: de madera)?|palos|tablas)$/);
 if(m){const n=m[1];return {type:'recipe',key:n.startsWith('mesa')?'table':n.startsWith('hacha')?'axe':n.startsWith('pico')?'pick':n==='palos'?'sticks':'planks'};}
 m=String(input??'').trim().match(/^(?:busca|buscar|consulta)\s+(?:en\s+)?(?:la\s+)?(?:wiki|minecraft wiki)\s*[: ]\s*(.{1,100})$/iu);
 if(m)return {type:'wiki',query:m[1].trim()};
 return null;
}
async function searchWiki(query,{fetchImpl=fetch}={}){
 const q=String(query??'').trim();
 // No identifiers, links, emails, commands, or private chat context enter the search.
 if(!/^[\p{L}\p{N} _'-]{2,80}$/u.test(q))return 'Escribe una búsqueda breve de Minecraft, sin datos privados.';
 const url=new URL(WIKI_API);url.search=new URLSearchParams({action:'query',list:'search',srsearch:q,srlimit:'1',format:'json',utf8:'1'}).toString();
 try{
  const res=await fetchImpl(url,{signal:AbortSignal.timeout(7000),redirect:'error',headers:{Accept:'application/json','User-Agent':'MinecraftFriendPlayer/0.1 (user-requested wiki lookup)'}});
  if(!res.ok)throw Error('wiki unavailable');
  const x=(await res.json())?.query?.search?.[0];
  if(!x||typeof x.title!=='string')return 'No encontré resultados en Minecraft Wiki.';
  const text=String(x.snippet??'').replace(/<[^>]*>/g,'').replace(/&[a-z#0-9]+;/gi,' ').replace(/\s+/g,' ').trim().slice(0,85);
  const link='https://minecraft.wiki/w/'+encodeURIComponent(x.title.trim().replace(/_/g,' '));
  if(link.length>115)return x.title.slice(0,65)+' | https://minecraft.wiki/';
  const heading=x.title.slice(0,38)+': ';return heading+text.slice(0,Math.max(0,176-heading.length-link.length-1))+' '+link;
 }catch{return 'No pude consultar la wiki ahora. Busca en https://minecraft.wiki/';}
}
async function answerKnowledge(spec,bot){
 if(spec.type==='diamond')return DIAMOND;
 if(spec.type==='map')return 'Mapa para tu mundo autorizado: '+CHUNKBASE+' | introduce tu semilla y versión Bedrock. Las estructuras son predicciones, no coordenadas confirmadas.';
 if(spec.type==='recipe')return recipePlan(spec.key,bot.life,bot.recipes);
 if(spec.type==='wiki')return searchWiki(spec.query);
 return null;
}
module.exports={RecipeBook,knowledgeFor,answerKnowledge,searchWiki,recipePlan};
