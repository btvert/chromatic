import {cookies} from 'next/headers';
import {createCipheriv,createDecipheriv,randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {validateCredential,type ProviderId,type ProviderCredential} from '../../../packages/providers/catalog';
import {seal,open} from '../../../packages/encryption/index';
export function env(n:string){const v=process.env[n];if(!v)throw new Error('Missing configuration: '+n);return v;}
export function origin(){const u=new URL(env('DASHBOARD_URL'));if(u.protocol!=='https:'&&!(u.protocol==='http:'&&u.hostname==='localhost'))throw new Error('Invalid origin');return u.origin;}
const opts=()=>({httpOnly:true,secure:origin().startsWith('https:'),sameSite:'lax' as const,path:'/'});
function sessionKey(){const k=Buffer.from(env('DASHBOARD_SESSION_KEY'),'base64');if(k.length!==32)throw new Error('Invalid session key');return k;}
export async function begin(){const state=randomBytes(32).toString('hex');(await cookies()).set('chromatic_state',state,{...opts(),maxAge:600});return state;}
export async function consume(state:string){const c=await cookies();const expected=c.get('chromatic_state')?.value;c.delete('chromatic_state');if(!expected||state.length!==expected.length||!timingSafeEqual(Buffer.from(state),Buffer.from(expected)))throw new Error('Invalid state');}
const hashSession=(sid:string)=>createHash('sha256').update(sid).digest('hex');
function sessionPayload():Promise<{token:string;exp:number;sid:string;user:string}>{
 return (async()=>{const raw=Buffer.from((await cookies()).get('chromatic_session')?.value??'','base64url');const d=createDecipheriv('aes-256-gcm',sessionKey(),raw.subarray(0,12));d.setAuthTag(raw.subarray(12,28));const s=JSON.parse(Buffer.concat([d.update(raw.subarray(28)),d.final()]).toString());if(typeof s.token!=='string'||typeof s.sid!=='string'||!/^\d{1,20}$/.test(s.user)||!Number.isFinite(s.exp)||s.exp<=Date.now())throw new Error('Login required');return s;})();
}
export async function login(token:string,expires:number){
 const identity=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(10000),redirect:'error'});if(!identity.ok)throw new Error('Identity unavailable');
 const u=await identity.json() as {id:string};if(!/^\d{1,20}$/.test(u.id))throw new Error('Invalid identity');
 const sid=randomBytes(32).toString('hex'),exp=Date.now()+Math.min(expires,3600)*1000;
 await db('dashboard_sessions',{},'POST',{session_hash:hashSession(sid),user_id:u.id,expires_at:new Date(exp).toISOString()});
 const n=randomBytes(12),cipher=createCipheriv('aes-256-gcm',sessionKey(),n);const body=Buffer.concat([cipher.update(JSON.stringify({token,exp,sid,user:u.id})),cipher.final()]);(await cookies()).set('chromatic_session',Buffer.concat([n,cipher.getAuthTag(),body]).toString('base64url'),{...opts(),maxAge:Math.min(expires,3600)});
}
export async function logout(){try{const s=await sessionPayload();await db('dashboard_sessions',{session_hash:'eq.'+hashSession(s.sid),user_id:'eq.'+s.user},'DELETE');}finally{(await cookies()).delete('chromatic_session');}}
export async function token(){try{const s=await sessionPayload();const rows=await db<{session_hash:string}[]>('dashboard_sessions',{session_hash:'eq.'+hashSession(s.sid),user_id:'eq.'+s.user,expires_at:'gt.'+new Date().toISOString(),select:'session_hash'});if(rows.length===1)return s.token;}catch{}throw new Error('Login required');}
export async function discord<T>(path:string,bot=false):Promise<T>{
 const authorization=bot?'Bot '+env('DISCORD_BOT_TOKEN'):'Bearer '+await token();
 for(let attempt=0;attempt<2;attempt++){
 const r=await fetch('https://discord.com/api/v10'+path,{headers:{Authorization:authorization},cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(r.ok)return r.json();
 const operation=path==='/users/@me/guilds?limit=200'?'guild list':path==='/users/@me'?'identity':path.endsWith('/channels')?'channel lookup':'bot installation';
 if(r.status===429){const retry=Number(r.headers.get('retry-after')??'NaN');console.warn('Discord rate limit',{operation,retryAfter:Number.isFinite(retry)?retry:null});if(attempt===0&&Number.isFinite(retry)&&retry>=0&&retry<=3){await new Promise(resolve=>setTimeout(resolve,Math.ceil(retry*1000)+100));continue;}throw new Error('Discord rate limited. Wait before retrying.');}
 console.warn('Discord REST rejected',{operation,status:r.status,bot});throw new Error('Discord unavailable');
 }throw new Error('Discord unavailable');
}
export type Guild={id:string;name:string;permissions:string;owner?:boolean;icon?:string|null};
export type Channel={id:string;name:string;type:number};
export function manageable(g:Guild){return g.owner===true||(BigInt(g.permissions)&BigInt(40))!==BigInt(0);}
export async function me(){return discord<{id:string;username:string;global_name?:string|null;avatar?:string|null;discriminator?:string}>('/users/@me');}
export async function memberships(){const result:Guild[]=[];let after='';for(let n=0;n<10;n++){const page=await discord<Guild[]>('/users/@me/guilds?limit=200'+(after?'&after='+after:''));result.push(...page);if(page.length<200)break;const last=page[page.length-1]?.id;if(!last||last===after||!/^\d{1,20}$/.test(last))break;after=last;}return Array.from(new Map(result.map(g=>[g.id,g])).values());}
export async function guilds(){return (await memberships()).filter(manageable);}
export async function authorize(id:string){if(!/^\d{1,20}$/.test(id)||!(await guilds()).some(g=>g.id===id))throw new Error('Forbidden');await discord('/guilds/'+id,true);}
export async function channels(id:string,verifiedGuilds?:Guild[]){if(verifiedGuilds){if(!/^\d{1,20}$/.test(id)||!verifiedGuilds.some(g=>g.id===id&&manageable(g)))throw new Error('Forbidden');await discord('/guilds/'+id,true);}else await authorize(id);return (await discord<Channel[]>('/guilds/'+id+'/channels',true)).filter(c=>[0,5].includes(c.type));}
export async function db<T>(table:string,params:Record<string,string>,method='GET',body?:unknown):Promise<T>{const u=new URL('/rest/v1/'+table,env('SUPABASE_URL'));for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);const r=await fetch(u,{method,headers:{apikey:env('SUPABASE_SECRET_KEY'),'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error('Database unavailable');return (method==='GET'?await r.json():undefined) as T;}
const credentialScope=(scope:'user'|'guild',id:string,p:ProviderId)=>scope+':'+id+(p==='openai'?'':':'+p+':v1');
export async function credential(scope:'user'|'guild',id:string,value:string|null,p:ProviderId='openai',workspaceId?:string){
 const field=scope+'_id';if(value===null){await db('credentials',{[field]:'eq.'+id,provider:'eq.'+p},'DELETE');return;}
 const c=validateCredential(p,{apiKey:value,workspaceId});
 const e=seal(p==='openai'?c.apiKey:JSON.stringify(c),Buffer.from(env('CREDENTIAL_KEY_V1'),'base64'),credentialScope(scope,id,p));
 const hex=(s:string)=>'\\x'+Buffer.from(s,'base64').toString('hex');
 await db('credentials',{on_conflict:field+',provider'},'POST',{[field]:id,provider:p,key_version:1,nonce:hex(e.nonce),tag:hex(e.tag),ciphertext:hex(e.ciphertext)});
}
export async function readCredential(scope:'user'|'guild',id:string,p:ProviderId):Promise<ProviderCredential>{
 const rows=await db<{key_version:number;nonce:string;tag:string;ciphertext:string}[]>('credentials',{[scope+'_id']:'eq.'+id,provider:'eq.'+p,select:'key_version,nonce,tag,ciphertext'});
 if(rows.length!==1||rows[0].key_version!==1)throw new Error('Credential unavailable');
 const row=rows[0],decode=(v:string)=>Buffer.from(v.slice(2),'hex').toString('base64');
 const value=open({version:1,nonce:decode(row.nonce),tag:decode(row.tag),ciphertext:decode(row.ciphertext)},Buffer.from(env('CREDENTIAL_KEY_V1'),'base64'),credentialScope(scope,id,p));
 return validateCredential(p,p==='openai'?{apiKey:value}:JSON.parse(value));
}

export type Role={id:string;name:string;managed:boolean};
export async function roles(id:string,verifiedGuilds?:Guild[]){if(verifiedGuilds){if(!/^\d{1,20}$/.test(id)||!verifiedGuilds.some(g=>g.id===id&&manageable(g)))throw new Error('Forbidden');}else await authorize(id);return discord<Role[]>('/guilds/'+id+'/roles',true);}

export async function rpc<T>(name:'m5_memory'|'m5_clear_guild'|'m6_settings'|'m6_usage'|'m6_delete_account'|'m67_visibility'|'m69_begin_claim'|'m69_begin_delete',body:Record<string,unknown>):Promise<T>{const r=await fetch(new URL('/rest/v1/rpc/'+name,env('SUPABASE_URL')),{method:'POST',headers:{apikey:env('SUPABASE_SECRET_KEY'),'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error('Database unavailable');return r.json() as Promise<T>;}
