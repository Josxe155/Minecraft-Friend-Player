'use strict';
const {matchesMaterialBlock}=require('./goals');
const {ray}=require('./work');
function flatResourcePath(terrain,eye,material,{radius=8,maxNodes=100}={}){
 if(!eye||terrain.safe(eye)!==true)return null;
 const y=Math.round(eye.y-1.62),sx=Math.floor(eye.x),sz=Math.floor(eye.z),targets=[];
 for(let x=sx-radius;x<=sx+radius;x++)for(let z=sz-radius;z<=sz+radius;z++)for(let dy=0;dy<=3;dy++){
  const block=terrain.block(x,y+dy,z);
  if(matchesMaterialBlock(material,block))targets.push({x,y:y+dy,z});
 }
 if(!targets.length)return null;
 targets.sort((a,b)=>Math.hypot(a.x+.5-eye.x,a.y+.5-eye.y,a.z+.5-eye.z)-Math.hypot(b.x+.5-eye.x,b.y+.5-eye.y,b.z+.5-eye.z));
 const candidates=targets.slice(0,24),key=(x,z)=>x+','+z,center=(x,z)=>({x:x+.5,y:eye.y,z:z+.5});
 const start=center(sx,sz);if(terrain.safe(start)!==true)return null;
 const queue=[{x:sx,z:sz,path:Math.hypot(start.x-eye.x,start.z-eye.z)>.08?[start]:[]}],seen=new Set([key(sx,sz)]);
 let visited=0;
 while(queue.length&&visited++<maxNodes){
  const cur=queue.shift(),p=center(cur.x,cur.z);
  if(cur.path.length&&candidates.some(t=>ray(terrain,p,t)))return cur.path;
  if(cur.path.length>=12)continue;
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const x=cur.x+dx,z=cur.z+dz,k=key(x,z);if(seen.has(k)||Math.abs(x-sx)>radius||Math.abs(z-sz)>radius)continue;
   const next=center(x,z),mid={x:(p.x+next.x)/2,y:p.y,z:(p.z+next.z)/2};
   if(terrain.safe(next)!==true||terrain.safe(mid)!==true)continue;
   seen.add(k);queue.push({x,z,path:[...cur.path,next]});
  }
 }
 return null;
}
function flatPointPath(terrain,eye,target){
 if(!eye||!target||terrain.safe(eye)!==true||Math.abs(target.y-(eye.y-1.62))>1.25||Math.hypot(eye.x-target.x,eye.z-target.z)<.9)return null;
 const sx=Math.floor(eye.x),sz=Math.floor(eye.z),tx=Math.floor(target.x),tz=Math.floor(target.z);
 if(Math.abs(tx-sx)>8||Math.abs(tz-sz)>8)return null;
 const center=(x,z)=>({x:x+.5,y:eye.y,z:z+.5}),start=center(sx,sz);
 if(terrain.safe(start)!==true)return null;
 const queue=[{x:sx,z:sz,path:Math.hypot(start.x-eye.x,start.z-eye.z)>.08?[start]:[]}],seen=new Set([sx+','+sz]);
 let visited=0;
 while(queue.length&&visited++<100){
  const cur=queue.shift(),p=center(cur.x,cur.z);
  if(Math.hypot(p.x-target.x,p.z-target.z)<.9&&cur.path.length)return cur.path;
  if(cur.path.length>=12)continue;
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const x=cur.x+dx,z=cur.z+dz,k=x+','+z;if(seen.has(k)||Math.abs(x-sx)>8||Math.abs(z-sz)>8)continue;
   const n=center(x,z),mid={x:(p.x+n.x)/2,y:p.y,z:(p.z+n.z)/2};
   if(terrain.safe(n)!==true||terrain.safe(mid)!==true)continue;
   seen.add(k);queue.push({x,z,path:[...cur.path,n]});
  }
 }
 return null;
}
module.exports={flatResourcePath,flatPointPath};
