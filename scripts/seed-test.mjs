import {randomBytes,createCipheriv} from 'node:crypto';import {createInterface} from 'node:readline/promises';import {stdin,stdout} from 'node:process';import {existsSync} from 'node:fs';
if(existsSync('.env'))process.loadEnvFile('.env');
const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:secret,CREDENTIAL_KEY_V1:encoded,CHROMATIC_TEST_GUILD_ID:guild,CHROMATIC_TEST_USER_ID:user}=process.env;
const key=Buffer.from(encoded??'','base64');if(!url||!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)||!secret?.startsWith('sb_secret_')||key.length!==32||!/^\d{1,20}$/.test(guild??'')||!/^\d{1,20}$/.test(user??''))throw new Error('Invalid test configuration');
const rl=createInterface({input:stdin,output:stdout});const channel=await rl.question('Test channel ID: ');const role=await rl.question('Allowed role ID: ');rl.close();
if(!/^\d{1,20}$/.test(channel)||!/^\d{1,20}$/.test(role))throw new Error('Invalid IDs');
const providerKey=process.env.CHROMATIC_TEST_OPENAI_KEY;if(!providerKey)throw new Error('Set CHROMATIC_TEST_OPENAI_KEY privately in the environment');
async function upsert(table,row,conflict){const endpoint=new URL('/rest/v1/'+table,url);endpoint.searchParams.set('on_conflict',conflict);const res=await fetch(endpoint,{method:'POST',headers:{apikey:secret,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'},body:JSON.stringify(row),signal:AbortSignal.timeout(10000)});if(!res.ok)throw new Error('Setup failed for '+table);}
const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(Buffer.from('user:'+user));const ciphertext=Buffer.concat([cipher.update(providerKey,'utf8'),cipher.final()]);const hex=b=>'\\x'+b.toString('hex');
await upsert('guild_settings',{guild_id:guild,enabled:false,model:'gpt-4o-mini',allowed_channels:[channel],funding_source:'personal'},'guild_id');
await upsert('user_settings',{user_id:user,preferred_funding:'personal'},'user_id');
await upsert('credentials',{user_id:user,provider:'openai',key_version:1,nonce:hex(nonce),tag:hex(cipher.getAuthTag()),ciphertext:hex(ciphertext)},'user_id,provider');
await upsert('role_policies',{guild_id:guild,role_id:role,allowed:true},'guild_id,role_id');
await upsert('guild_settings',{guild_id:guild,enabled:true},'guild_id');console.log('Test setup complete');
