'use strict';
const os=require('node:os');
// Werift collects ICE candidates through os.networkInterfaces. The UDP discovery
// can succeed even when Android or a restricted runtime denies this OS call.
function nethernetCapability(listInterfaces=os.networkInterfaces){
 try{
  const interfaces=listInterfaces();
  if(!interfaces||typeof interfaces!=='object')return {available:false,reason:'No se pudieron obtener interfaces de red.'};
  const usable=Object.values(interfaces).flat().some(i=>i&&!i.internal&&['IPv4','IPv6',4,6].includes(i.family));
  return usable?{available:true,reason:''}:{available:false,reason:'No se detectaron interfaces de red externas.'};
 }catch{return {available:false,reason:'El sistema impide a Node.js consultar las interfaces de red.'};}
}
module.exports={nethernetCapability};
