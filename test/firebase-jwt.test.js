'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync}=require('node:crypto');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {JWT,GoogleAuth}=require('google-auth-library');
const {createFirebaseAuth,initFirebase}=require('../src/firebase-memory');
const {deleteApp}=require('firebase-admin/app');
const account={type:'service_account',project_id:'mfp-test-project',client_email:'test@mfp-test-project.iam.gserviceaccount.com',private_key:generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}}).privateKey};

test('Firebase utiliza JWT explícito, renueva token y devuelve formato Admin',async t=>{
 const {auth,credential}=createFirebaseAuth(account);
 const jwt=await auth.getClient();
 assert.ok(jwt instanceof JWT);
 assert.equal(jwt.email,account.client_email);
 assert.ok(jwt.scopes.includes('https://www.googleapis.com/auth/firebase.database'));
 t.mock.method(jwt,'getAccessToken',async()=>{jwt.credentials={access_token:'token-ficticio',expiry_date:Date.now()+3600000};return {token:'token-ficticio'};});
 const access=await credential.getAccessToken();
 assert.equal(access.access_token,'token-ficticio');
 assert.ok(access.expires_in>=3599&&access.expires_in<=3600);
});
test('rechaza token vacío o vencido',async t=>{
 const {auth,credential}=createFirebaseAuth(account);
 const jwt=await auth.getClient();
 t.mock.method(jwt,'getAccessToken',async()=>{jwt.credentials={expiry_date:Date.now()-1000};return {token:null};});
 await assert.rejects(credential.getAccessToken(),/no pudo renovar/);
});
test('SDK reales de Firestore y RTDB comparten JWT sin invocar fromJSON',async t=>{
 t.mock.method(GoogleAuth.prototype,'fromJSON',()=>assert.fail('No se debe invocar fromJSON'));
 t.mock.method(JWT.prototype,'getAccessToken',async function(){this.credentials={access_token:'token-ficticio',expiry_date:Date.now()+3600000};return {token:'token-ficticio'};});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mfp-jwt-'));
 const file=path.join(dir,'synthetic.json');
 fs.writeFileSync(file,JSON.stringify(account),{mode:0o600});
 let f;
 try{
  const config={firebaseProjectId:account.project_id,firebaseDatabaseUrl:'https://mfp-test-project-default-rtdb.firebaseio.com/',firebaseCredentialPath:file};
  f=initFirebase(config,{});
  assert.equal(f.realtime.app,f.app);
  assert.equal(f.firestore.projectId,account.project_id);
  assert.equal((await f.app.options.credential.getAccessToken()).access_token,'token-ficticio');
  // Instantiate the actual REST GAPIC client, but perform no cloud request.
  await f.firestore._clientPool.run('jwt-test',false,async client=>{
   const jwt=await client.auth.getClient();assert.ok(jwt instanceof JWT);assert.equal(jwt.email,account.client_email);
  });
  assert.equal(initFirebase(config,{}),f);
 }finally{
  if(f){f.realtime.goOffline();await f.firestore.terminate();await deleteApp(f.app);}
  fs.rmSync(dir,{recursive:true,force:true});
 }
});
