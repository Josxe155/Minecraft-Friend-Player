'use strict';
// Timeouts don't cancel SDK calls; callers must not retry a pending mutation.
async function deadline(work,ms,label='Operación'){
 let timer;
 try{return await Promise.race([Promise.resolve().then(work),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' excedió el tiempo de espera.')),ms);})]);}
 finally{clearTimeout(timer);}
}
module.exports={deadline};
