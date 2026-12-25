'use strict';
// Bootstrap only uses built-in Node modules; it works immediately after cloning.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const ROOT=__dirname;
const required=['bedrock-protocol','minecraft-data','prismarine-registry','prismarine-auth','werift','firebase-admin/app','firebase-admin/firestore','firebase-admin/database'];
function installFingerprint(root){
 const hash=createHash('sha256');
 for(const name of ['package.json','package-lock.json','.npmrc'])hash.update(fs.readFileSync(path.join(root,name)));
 return hash.update(JSON.stringify([process.platform,process.arch,process.versions.node.split('.')[0]])).digest('hex');
}
function depsAvailable(root){
 try{for(const name of required)require.resolve(name,{paths:[root]});return true;}catch{return false;}
}
function runNpmCi(root,{spawn=spawnSync,env=process.env,platform=process.platform}={}){
 const args=['ci','--ignore-scripts','--omit=optional','--no-fund'];
 const opts={cwd:root,stdio:'inherit',env};
 if(env.npm_execpath&&fs.existsSync(env.npm_execpath))return spawn(process.execPath,[env.npm_execpath,...args],opts);
 if(platform==='win32')return spawn('cmd.exe',['/d','/c','npm.cmd',...args],opts);
 return spawn('npm',args,opts);
}
function ensureDependencies(root=ROOT,{install=runNpmCi,available=depsAvailable,logger=console}={}){
 const stamp=path.join(root,'node_modules','.mfp-install-state');
 const fingerprint=installFingerprint(root);
 let installed='';try{installed=fs.readFileSync(stamp,'utf8').trim();}catch{}
 if(installed===fingerprint&&available(root)){logger.log('Dependencias listas; no se reinstalarán.');return;}
 logger.log('Preparando dependencias por primera vez o después de una actualización. Espera a que termine.');
 const result=install(root);
 if(result.error||result.status!==0)throw Error('No se completó npm ci. Revisa las últimas líneas, Node.js 24+, conexión y espacio libre (mínimo 1 GiB).');
 if(!available(root))throw Error('Instalación incompleta: no se pudieron localizar las dependencias requeridas.');
 fs.mkdirSync(path.dirname(stamp),{recursive:true});
 fs.writeFileSync(stamp,fingerprint+'\n');
}
function main(args=process.argv.slice(2)){
 if(Number(process.versions.node.split('.')[0])<24)throw Error('Se necesita Node.js 24 o posterior. Actualiza Node y vuelve a ejecutar este comando.');
 if(args.some(x=>!['--setup','--install','--doctor','--test'].includes(x))||args.length>1)throw Error('Opciones disponibles: --setup, --install, --doctor o --test.');
 console.log('Minecraft Friend Player | inicio automático | Node '+process.version);
 ensureDependencies(ROOT);
 if(args.includes('--install'))return;
 const target=args.includes('--setup')?'src/setup.js':args.includes('--doctor')?'src/doctor.js':'src/index.js';
 // Absolute script plus fixed working directory: no cd required.
 const child=spawnSync(process.execPath,args.includes('--test')?['--test']: [path.join(ROOT,target)],{cwd:ROOT,stdio:'inherit',env:process.env});
 if(child.error)throw Error('No se pudo abrir el proceso del bot.');
 if(child.signal)process.exitCode=child.signal==='SIGINT'?130:1;
 else process.exitCode=child.status??1;
}
if(require.main===module){try{main();}catch(error){console.error('Inicio cancelado: '+error.message);process.exitCode=1;}}
module.exports={installFingerprint,ensureDependencies,runNpmCi,main};
