'use strict';
const {deadline}=require('./deadline');
const providers={
 groq:{url:'https://api.groq.com/openai/v1/chat/completions',model:'openai/gpt-oss-20b'},
 openrouter:{url:'https://openrouter.ai/api/v1/chat/completions',model:'openrouter/free'}
};
function safeChat(value){
 let s=String(value||'').replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/§./g,'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/[*`_]/g,'').replace(/\s+/g,' ').trim();
 if(s.startsWith('/'))s='Comentario: '+s.replace(/^\/+/,'');
 return Array.from(s).slice(0,180).join('');
}
function createAI({keys={},groqFreePlanConfirmed=false,quota,fetchImpl=fetch,logger=console,quotaTimeoutMs=8000}={}){
 async function ask(provider,messages,signal){
  const p=providers[provider],key=keys[provider];if(typeof key!=='string'||!key.trim())return null;
  if(provider==='groq'&&!groqFreePlanConfirmed)return null;
  if(signal?.aborted||!quota||!await deadline(()=>quota.reserve(provider),quotaTimeoutMs,'Reserva de cuota'))return null;
  if(signal?.aborted)return null;
  const timeout=AbortSignal.timeout(12000);
  const body={model:p.model,messages,max_tokens:256,temperature:0.65,stream:false};
  if(provider==='groq'){delete body.max_tokens;body.max_completion_tokens=256;body.reasoning_effort='low';}
  const response=await fetchImpl(p.url,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,timeout]):timeout});
  if(!response.ok)throw Error('Proveedor no disponible');
  const data=await response.json();return safeChat(data?.choices?.[0]?.message?.content)||null;
 }
 return {async complete(messages,{signal}={}){
  for(const provider of ['groq','openrouter']){
   if(signal?.aborted)return null;
   try{const answer=await ask(provider,messages,signal);if(answer)return {answer,provider};}
   catch{logger.warn('[IA] '+provider+': no disponible o límite alcanzado.');}
  }
  return null;
 }};
}
module.exports={safeChat,createAI,providers};
