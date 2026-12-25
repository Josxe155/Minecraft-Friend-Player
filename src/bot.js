'use strict';
const {EventEmitter}=require('node:events');
const {LifeState}=require('./life');
const {protocolVersionFor}=require('./versions');
const {selectWorld,chooseInteractively}=require('./world-selector');
const {discoverLan}=require('./lan');
const {detectServer}=require('./server-discovery');
const {nethernetCapability}=require('./network-diagnostics');
const {attachFriendTransport}=require('./friend-transport');
const {attachHttpServerTransport}=require('./server-http');
const {Companion}=require('./movement');
const {GoalDirector}=require('./goals');
const {RecipeBook}=require('./knowledge');
const {installWebRTC}=require('./webrtc');

function showMicrosoftCode(data,logger=console){
 const raw=String(data?.user_code||'').trim();
 if(!/^[A-Z0-9-]{4,32}$/i.test(raw)){logger.warn('Microsoft no entregó un código de vinculación válido.');return;}
 let url='https://www.microsoft.com/link';
 try{
  const u=new URL(data.verification_uri);
  if(u.protocol==='https:'&&/(^|\.)(microsoft\.com|microsoftonline\.com|live\.com)$/.test(u.hostname)&&!u.username&&!u.password)url=u.origin+u.pathname;
 }catch{}
 logger.info('Microsoft/Xbox: abre este enlace oficial en el navegador:');
 logger.info(url);
 logger.info('Código de vinculación: '+raw);
 if(Number.isFinite(data.expires_in)&&data.expires_in>0)logger.info('El código vence en unos '+Math.ceil(data.expires_in/60)+' minutos; la sesión se guarda y renueva por separado.');
 logger.info('Si tu cuenta personal está abierta, usa otra cuenta o abre el enlace en una pestaña privada.');
 logger.info('Inicia sesión con TU cuenta Microsoft del bot que ya tiene Minecraft, distinta del jugador anfitrión. No escribas contraseñas en Termux. Se guardará la sesión localmente.');
}
function waitingForWorld(error){return error?.code==='WORLD_WAITING'||/couldn.t find any sessions for the authenticated account|no hay mundos de amigos disponibles/i.test(String(error?.message||''));}
function connectionErrorHint(error,mode="friend"){
 const msg=String(error?.message||'');
 if(/expired_token|device code has expired|authentication failed, timed out/i.test(msg))return 'El código de Microsoft venció. Termina la autorización antes de probar otra conexión.';
 if(/untrusted nethernet server key/i.test(msg))return 'La clave del servidor HTTP no fue confirmada o cambió. Nexus no conectará sin verificarla.';
 const rejection=msg.match(/nethernet http rejected the offer:\s*(\d{1,3})\b/i);
 if(rejection)return 'El servidor NetherNet HTTP rechazó la oferta con código '+rejection[1]+'.';
 if(/nethernet http/i.test(msg))return 'Falló la señalización HTTP de NetherNet del servidor. Comprueba el puerto y que el servidor soporte este transporte.';
 if(/connecterror[: ]+9\b/i.test(msg))return 'NetherNet código 9: llegó la respuesta, pero no se estableció el canal WebRTC (ICE/DTLS/SCTP). No es un fallo de inicio de sesión.';
 if(/connecterror[: ]+14\b/i.test(msg))return 'NetherNet código 14: se agotó el plazo de respuesta de la señalización WebRTC.';
 if(/(?:timed? ?out|timeout)/i.test(msg)){
  if(mode==='server')return 'Tiempo agotado al conectar con el servidor Bedrock. Comprueba que esté encendido, su dominio/IP completo, el puerto Bedrock y que permita conexiones.';
  if(mode==='lan')return 'Tiempo agotado al conectar por LAN. Comprueba que Minecraft esté abierto y visible en tu red local.';
  return 'Tiempo agotado durante la conexión Friend. Comprueba que el anfitrión sigue en su mundo y los permisos de multijugador.';
 }
 if(/connecterror:\d+/i.test(msg))return 'El transporte NetherNet no completó la negociación WebRTC.';
 if(/version|versión|outdated|protocol/i.test(msg))return 'La versión Bedrock seleccionada no coincide o no es compatible.';
 if(/authentic|unauthoriz|forbidden|xbox|microsoft/i.test(msg))return 'No se confirmó la autenticación o los permisos de Microsoft/Xbox.';
 return mode==='server'?'No se pudo conectar al servidor Bedrock. Comprueba el estado del servidor, dominio, puerto, versión y permisos.':'No se pudo completar o mantener la conexión. Comprueba permisos, versión, cuenta Microsoft y red.';
}
function optionsFor(config,{choose=chooseInteractively,onWorldSelected=()=>{},lanAdvertisement,serverAdvertisement,logger=console,authflow,onTransportLog}={}){
 const base={username:config.account,offline:false,...(onTransportLog?{conLog:onTransportLog}:{}),...(authflow?{authflow}:{}),onMsaCode:data=>showMicrosoftCode(data,logger),profilesFolder:config.profilesFolder,viewDistance:6,raknetBackend:'jsp-raknet',nethernet:{webrtcBackend:'werift'},...(config.version?{version:protocolVersionFor(config.version)}:{})};
 if(config.connection==='friend')return {...base,connectTimeout:55000,nethernet:{...base.nethernet,signallingConnectTimeout:30000},world:{pickSession:async list=>{const selected=await selectWorld(list,{friendHost:config.friendHost,worldName:config.worldName,version:config.version,choose});onWorldSelected(selected);return selected;}}};
 if(config.connection==='server'){
  // Bedrock's client requires a nonzero ID while initializing; HTTP has no
  // remote network ID. The adapter replaces the unused peer before login.
  if(serverAdvertisement?.signalling==='http')return {...base,transport:'nethernet',host:config.serverHost,port:serverAdvertisement.targetPort??config.serverPort,skipPing:true,connectTimeout:90000,nethernet:{...base.nethernet,signalling:'lan',networkId:1n}};
  if(serverAdvertisement?.transport==='nethernet')return {...base,transport:'nethernet',host:config.serverHost,skipPing:true,connectTimeout:30000,nethernet:{...base.nethernet,signalling:'lan',networkId:serverAdvertisement.networkId}};
  return {...base,nethernet:undefined,transport:'raknet',host:config.serverHost,port:config.serverPort,skipPing:true};
 }
 if(config.lanTransport==='raknet')return {...base,nethernet:undefined,transport:'raknet',host:config.lanHost,port:config.lanPort,skipPing:true};
 if(!lanAdvertisement?.networkId)throw Error('Primero se debe descubrir el mundo LAN.');
 return {...base,host:config.lanHost,transport:'nethernet',skipPing:true,connectTimeout:30000,nethernet:{...base.nethernet,signalling:'lan',networkId:lanAdvertisement.networkId}};
}
class BedrockBot extends EventEmitter {
 constructor(config,{createClient,logger=console,choose=chooseInteractively,discover=discoverLan,detect=detectServer,authflow}={}){
  super();this.config=config;this.authflow=authflow;this.createClient=createClient;this.logger=logger;this.choose=choose;this.discover=discover;this.detect=detect;this.life=new LifeState();this.worldIdentity=null;this.client=null;this.closed=false;this.generation=0;this.discovery=null;this.phase='idle';this.selectedLanId=null;this.selectedFriend=null;this.companion=new Companion(this,{logger});this.goals=new GoalDirector(this,{logger});this.recipes=new RecipeBook();
 }
 start(){
  if(this.client||this.discovery)throw Error('El bot ya está conectado o intentando conectar.');
  this.closed=false;this.life.reset();this.recipes.clear();this.worldIdentity=null;this.phase='connecting';
  const gen=++this.generation;
  if(this.config.connection==='lan'&&this.config.lanTransport!=='raknet'){
   const controller=new AbortController();this.discovery=controller;this.phase='discovering';
   this.logger.info('Buscando el mundo LAN por Nethernet (UDP 7551). Mantén Minecraft abierto.');
   return this.discover(this.config,{signal:controller.signal}).then(ad=>{
    if(this.closed||this.generation!==gen)return null;
    this.discovery=null;
    const id=String(ad.networkId);if(this.selectedLanId!==null&&this.selectedLanId!==id)throw Error('El mundo LAN cambió; vuelve a iniciar el bot para elegirlo conscientemente.');this.selectedLanId=id;
    // Scope memory to the advertised world, not just to a device/IP.
    this.worldIdentity='lan:'+JSON.stringify([this.config.lanHost,String(ad.networkId),ad.worldName]);
    this.logger.info('Mundo LAN localizado. Iniciando autenticación.');
    return this.open(gen,ad);
   }).catch(error=>{
    if(this.generation!==gen||this.closed)return null;
    this.discovery=null;this.phase='idle';throw error;
   });
  }
  if(this.config.connection==='server'){
   const controller=new AbortController();this.discovery=controller;this.phase='discovering';
   this.logger.info('Comprobando NetherNet HTTP y RakNet en el puerto del servidor indicado...');
   return this.detect(this.config,{signal:controller.signal}).then(ad=>{
    if(this.closed||this.generation!==gen)return null;
    this.discovery=null;
    this.worldIdentity='server:'+JSON.stringify([this.config.serverHost,ad.targetPort??this.config.serverPort,require('node:crypto').randomUUID()]);
    if(ad.targetPort&&ad.targetPort!==this.config.serverPort)this.logger.info('Aternos anunció NetherNet por su puerto público '+ad.targetPort+'; se usa ese puerto para la conexión.');
    this.logger.info(ad.signalling==='http'?'Servidor NetherNet HTTP localizado; '+(ad.verified?'versión compatible.':'versión pendiente de confirmación en el juego.'):ad.verified?'Transporte detectado: '+ad.transport+'; versión compatible.':'Sin anuncio compatible; se intentará '+ad.transport+' en el puerto indicado.');
    return this.open(gen,undefined,ad);
   }).catch(error=>{if(this.generation!==gen||this.closed)return null;this.discovery=null;this.phase='idle';throw error;});
  }
  if(this.config.connection==='lan')this.worldIdentity='lan-raknet:'+JSON.stringify([this.config.lanHost,this.config.lanPort,require('node:crypto').randomUUID()]);
  try{return this.open(gen);}catch(error){this.phase='idle';throw error;}
 }
 open(gen,lanAdvertisement,serverAdvertisement){
  this.phase='connecting';
  const factory=this.createClient||require('bedrock-protocol').createClient;
  const destination=this.selectedFriend&&this.config.connection==='friend'?{...this.config,...this.selectedFriend}:this.config;
  if(!this.createClient&&(destination.connection==='friend'||(destination.connection==='lan'&&destination.lanTransport==='nethernet')||serverAdvertisement?.transport==='nethernet')){
   const capability=nethernetCapability();
   if(!capability.available)this.logger.warn('NetherNet: '+capability.reason+' Puede fallar WebRTC. No confundir el anuncio UDP con una conexión completa.');
  }
  let transportFailure=null;
  const client=factory(optionsFor(destination,{onTransportLog:(...args)=>{const match=args.join(' ').match(/Server closed connection:\s*(connecterror[: ]+\d+)/i);if(match){transportFailure=match[1];this.logger.warn(connectionErrorHint(Error(transportFailure),this.config.connection));}},choose:this.choose,lanAdvertisement,serverAdvertisement,logger:this.logger,authflow:this.authflow,onWorldSelected:s=>{if(this.generation!==gen||this.closed)return;const p=s.customProperties||{};const host=String(p.hostName||''),world=String(p.worldName||'');this.selectedFriend={friendHost:host,worldName:world};this.worldIdentity='friend:'+(host.includes('|')||world.includes('|')?JSON.stringify([host,world]):host+'|'+world);}}));
  if(!this.createClient&&destination.connection==='friend')attachFriendTransport(client,this.logger);
  if(!this.createClient&&serverAdvertisement?.signalling==='http'){
   try{attachHttpServerTransport(client,serverAdvertisement,{logger:this.logger});}catch(error){try{client.close();}catch{}throw error;}
  }
  if(!this.createClient&&destination.connection!=='friend'&&serverAdvertisement?.signalling!=='http'&&client.connection?.nethernet?.webrtc){
   try{installWebRTC(client.connection.nethernet,{logger:this.logger});}catch(error){try{client.close();}catch{}throw error;}
  }
  client.viewDistance=6;
  this.client=client;this.companion.attach(client);const current=()=>this.client===client&&this.generation===gen;
  const finish=reason=>{
   if(!current())return;
   this.goals.pause('desconexión',false);this.companion.reset();this.client=null;this.life.spawned=false;this.phase='idle';this.emit('disconnected',reason);
  };
  client.on('error',error=>{if(!current())return;if(this.config.connection==='friend'&&!this.life.spawned&&waitingForWorld(error)){this.logger.info('Sin mundo abierto disponible. En espera de que aparezca.');finish('waiting-world');try{client.close();}catch{}return;}this.logger.warn(connectionErrorHint(error,this.config.connection));this.emit('connection-error');const msg=String(error?.message||'');const authFailure=error?.code==='AUTH_EXPIRED'||error?.code==='AUTH_FAILED'||/expired_token|device code has expired|authentication failed, timed out|authorization_pending/i.test(msg);const transient=!authFailure&&(this.config.connection==='friend'||(this.config.connection==='server'&&this.config.autoReconnect))&&/(?:timed? ?out|timeout|connecterror[: ]+14\b)/i.test(msg);if(!this.life.spawned&&!transient)this.closed=true;finish(transient?'retryable':'error');try{client.close();}catch{}});
  client.on('text',packet=>{if(current()&&this.life.spawned)this.emit('game-chat',packet,client);});
  client.on('kick',()=>{if(!current())return;this.closed=true;finish('disconnect');});
  client.on('disconnect',()=>{if(!current())return;this.logger.warn(this.config.connection==='server'?'El servidor Bedrock cerró la conexión. No se reintentará tras una expulsión.':'El anfitrión o Minecraft cerró la conexión. No se reintentará tras una expulsión.');this.closed=true;finish('disconnect');});
  client.on('close',()=>{
   if(transportFailure&&!/connecterror[: ]+14\b/i.test(transportFailure)){this.closed=true;finish('error');return;}
   finish(!this.life.spawned&&(this.config.connection==='friend'||(transportFailure&&this.config.connection==='server'&&this.config.autoReconnect))?'retryable':'close');
  });
  client.on('session',()=>{if(current())this.phase='authenticated';});
  client.on('join',()=>{if(current()){this.phase='joining';this.logger.info(this.config.connection==='server'?'Cuenta autenticada; esperando entrada al servidor Bedrock.':'Cuenta autenticada; esperando aparición en el mundo.');}});
  for(const event of ['start_game','spawn','move_player','update_attributes','set_health','change_dimension','respawn','set_time','inventory_content','inventory_slot','item_registry','correct_player_move_prediction','add_player','player_list','remove_entity','move_entity','move_entity_delta','set_entity_motion','level_chunk','subchunk','update_block','update_subchunk_blocks','player_hotbar','mob_equipment','crafting_data','add_item_entity','take_item_entity']){
   client.on(event,packet=>{if(!current())return;const wasSpawned=this.life.spawned;if(event==='start_game'&&['lan','server'].includes(this.config.connection)){const stable=packet?.world_identifier||packet?.level_id;if(typeof stable==='string'&&stable.trim())this.worldIdentity=this.config.connection+'-world:'+JSON.stringify([this.config.connection==='server'?this.config.serverHost+':'+(serverAdvertisement?.targetPort??this.config.serverPort):this.config.lanHost,stable.slice(0,200),String(packet.world_name||'').slice(0,100)]);}this.life.apply(event,packet);if(event==='crafting_data')this.recipes.observe(packet);this.companion.observe(event,packet);if(event==='spawn'&&!wasSpawned){this.phase='playing';this.logger.info(this.config.connection==='server'?'Bot presente en el servidor Bedrock.':'Bot presente en el mundo multijugador.');this.emit('spawn');}});
  }
  return client;
 }
 stop(){
  this.closed=true;
  const client=this.client;this.discovery?.abort();this.discovery=null;
  this.goals.pause('bot detenido',false);this.companion.reset();this.client=null;this.generation++;this.life.spawned=false;this.phase='stopped';
  if(client)try{client.close();}catch{}
  this.emit('stopped');
 }
 status(){return {connected:!!this.client&&this.life.spawned,phase:this.phase,...this.life.snapshot(),companion:this.companion.status(),goal:this.goals.status()};}
}
module.exports={BedrockBot,optionsFor,showMicrosoftCode,waitingForWorld,connectionErrorHint};
