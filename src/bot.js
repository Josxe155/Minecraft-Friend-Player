'use strict';
const {EventEmitter}=require('node:events');
const {LifeState}=require('./life');
const {protocolVersionFor}=require('./versions');
const {selectWorld,chooseInteractively}=require('./world-selector');
function optionsFor(config,{choose=chooseInteractively,onWorldSelected=()=>{}}={}){
 const base={username:config.account,offline:false,profilesFolder:config.profilesFolder,viewDistance:4,raknetBackend:'jsp-raknet',nethernet:{webrtcBackend:'werift'},...(config.version?{version:protocolVersionFor(config.version)}:{})};
 if(config.connection==='friend')return {...base,world:{pickSession:async list=>{const selected=await selectWorld(list,{friendHost:config.friendHost,worldName:config.worldName,version:config.version,choose});onWorldSelected(selected);return selected;}}};
 return {...base,host:config.lanHost,port:config.lanPort,nethernet:{...base.nethernet,signalling:'lan'}};
}
class BedrockBot extends EventEmitter {
 constructor(config,{createClient,logger=console,choose=chooseInteractively}={}){
  super();this.config=config;this.createClient=createClient;this.logger=logger;this.choose=choose;this.life=new LifeState();this.worldIdentity=null;this.client=null;this.closed=false;this.generation=0;
 }
 start(){
  if(this.client)throw Error('El bot ya está conectado o intentando conectar.');
  this.closed=false;this.life.reset();this.worldIdentity=this.config.connection==='lan'?'lan:'+this.config.lanHost+':'+this.config.lanPort:null;
  const factory=this.createClient||require('bedrock-protocol').createClient;
  const gen=++this.generation;
  const client=factory(optionsFor(this.config,{choose:this.choose,onWorldSelected:s=>{if(this.generation!==gen||this.closed)return;const p=s.customProperties||{};this.worldIdentity='friend:'+String(p.hostName||'')+'|'+String(p.worldName||'');}}));
  client.viewDistance=4; // Lower chunk radius for small hosts.
  this.client=client;const current=()=>this.client===client&&this.generation===gen;
  const finish=reason=>{
   if(!current())return;
   this.client=null;this.life.spawned=false;this.emit('disconnected',reason);
  };
  client.on('error',()=>{if(!current())return;this.logger.warn('No se pudo completar o mantener la conexión. Comprueba permisos, versión y red.');this.emit('connection-error');if(!this.life.spawned)this.closed=true;finish('error');try{client.close();}catch{}});
  client.on('text',packet=>{if(current()&&this.life.spawned)this.emit('game-chat',packet,client);});
  client.on('kick',()=>{if(!current())return;this.closed=true;finish('disconnect');});
  client.on('disconnect',()=>{if(!current())return;this.logger.warn('El anfitrión o Minecraft cerró la conexión. No se reintentará tras una expulsión.');this.closed=true;finish('disconnect');});
  client.on('close',()=>finish('close'));
  client.on('join',()=>{if(current())this.logger.info('Cuenta autenticada; esperando aparición en el mundo.');});
  for(const event of ['start_game','spawn','move_player','update_attributes','set_health']){
   client.on(event,packet=>{if(!current())return;this.life.apply(event,packet);if(event==='spawn'){this.logger.info('Bot presente en el mundo multijugador.');this.emit('spawn');}});
  }
  return client;
 }
 stop(){
  this.closed=true;
  const client=this.client;
  this.client=null;this.generation++;this.life.spawned=false;
  if(client)try{client.close();}catch{}
  this.emit('stopped');
 }
 status(){return {connected:!!this.client, ...this.life.snapshot()};}
}
module.exports={BedrockBot,optionsFor};
