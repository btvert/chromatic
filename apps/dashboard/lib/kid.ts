import {sessionEligibility} from '../../../packages/moderation/age.ts';
export type KidEnvironment='test'|'live';
export function kidConfig(env:NodeJS.ProcessEnv=process.env,environment:KidEnvironment='test'){
 if(environment==='live'){
  const api=env.KID_LIVE_API,secret=env.KID_LIVE_SECRET_KEY,base=env.NEXT_PUBLIC_KID_LIVE_BASE_URL,publishable=env.NEXT_PUBLIC_KID_LIVE_PUBLISHABLE_KEY;
  if(api!=='https://kai-api.k-id.com/api/v1'||base!=='https://kai-api.k-id.com/fapi/v1'||!secret?.startsWith('kgs_live_')||!publishable?.startsWith('kgp_live_'))return null;
  return {api,secret,base,publishable,environment:'live' as const};
 }
 const api=env.KID_API,secret=env.KID_SECRET_KEY,base=env.NEXT_PUBLIC_KID_BASE_URL,publishable=env.NEXT_PUBLIC_KID_PUBLISHABLE_KEY;
 // Test keys and hosts must remain isolated from live.
 if(api!=='https://kai-api.test.k-id.com/api/v1'||base!=='https://kai-api.test.k-id.com/fapi/v1'||!secret?.startsWith('kgs_test_')||!publishable?.startsWith('kgp_test_'))return null;
 return {api,secret,base,publishable,environment:'test' as const};
}
export function kidTester(id:string,env:NodeJS.ProcessEnv=process.env){
 if(env.KID_TEST_ENABLED!=='true'||env.VERCEL_ENV==='production')return false;
 try{if(!env.DASHBOARD_URL||['chromatic.bot','www.chromatic.bot'].includes(new URL(env.DASHBOARD_URL).hostname))return false;}catch{return false;}
 return (env.KID_TEST_USER_IDS??'').split(',').map(s=>s.trim()).filter(s=>/^\d{1,20}$/.test(s)).includes(id);}
// Explicit production opt-in; a test allowlist never authorizes live processing.
export function kidLiveTester(id:string,env:NodeJS.ProcessEnv=process.env){
 return /^\d{1,20}$/.test(id)&&env.KID_LIVE_ENABLED==='true'&&(env.KID_LIVE_ACCESS==='all'||(env.KID_LIVE_USER_IDS??'').split(',').map(x=>x.trim()).filter(x=>/^\d{1,20}$/.test(x)).includes(id));
}
type Config=NonNullable<ReturnType<typeof kidConfig>>;
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export type Claim={type:'session';sessionId:string}|{type:'challenge';challengeId:string};
async function callKid(config:Config,path:string,transport:typeof fetch,body?:unknown){
 const res=await transport(config.api+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+config.secret,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error('k-ID request rejected');
 return res.json();
}
export async function claimKid(token:string,config:Config,transport:typeof fetch=fetch):Promise<Claim>{
 if(typeof token!=='string'||token.length<16||token.length>2048)throw Error('Invalid claim');
 const claim=await callKid(config,'/client/claim',transport,{claimToken:token}) as {type?:string;status?:string;sessionId?:string;challengeId?:string};
 if(claim.type==='session'&&claim.status==='PASS'&&validId(claim.sessionId))return {type:'session',sessionId:claim.sessionId};
 if(claim.type==='challenge'&&validId(claim.challengeId)&&['PENDING','IN_PROGRESS','PASS','FAIL','CHALLENGE'].includes(claim.status??''))return {type:'challenge',challengeId:claim.challengeId};
 throw Error('Unexpected claim response');
}
export async function challengeKid(challengeId:string,config:Config,transport:typeof fetch=fetch){
 if(!validId(challengeId))throw Error('Invalid challenge');
 const result=await callKid(config,'/challenge/get-status?challengeId='+encodeURIComponent(challengeId),transport) as {status?:string;sessionId?:string};
 if(result.status==='PASS'&&validId(result.sessionId))return {status:'PASS' as const,sessionId:result.sessionId};
 if(result.status==='FAIL')return {status:'FAIL' as const};
 if(result.status==='PENDING'||result.status==='IN_PROGRESS')return {status:'PENDING' as const};
 throw Error('Unexpected challenge response');
}
export type PermissionState='enabled'|'disabled'|'guardian'|'prohibited'|'missing'|'inactive'|'unknown';
// Return coarse, allowlisted states only.
export function permissionState(raw:unknown,name:'ai-chat'|'ai-memory'):PermissionState{
 const s=raw as {status?:string;requiredDataProcessingConsentFor?:unknown[];permissions?:{name?:string;enabled?:boolean;managedBy?:string}[]}|null;
 if(s?.status!=='ACTIVE'||(s.requiredDataProcessingConsentFor&&s.requiredDataProcessingConsentFor.length!==0))return 'inactive';
 if(!Array.isArray(s.permissions))return 'unknown';
 const matches=s.permissions.filter(p=>p?.name===name);
 if(!matches.length)return 'missing';
 if(matches.length!==1)return 'unknown';
 const p=matches[0];
 if(p.managedBy==='PROHIBITED')return 'prohibited';
 if(typeof p.enabled!=='boolean'||(p.managedBy!=='PLAYER'&&p.managedBy!=='GUARDIAN'))return 'unknown';
 if(p.enabled)return 'enabled';
 return p.managedBy==='GUARDIAN'?'guardian':'disabled';
}
export async function readKidSession(sessionId:string,config:Config,transport:typeof fetch=fetch){
 if(!validId(sessionId))throw Error('Invalid session');
 const raw=await callKid(config,'/session/get?sessionId='+encodeURIComponent(sessionId),transport) as {sessionId?:string};
 if(raw.sessionId!==sessionId)throw Error('Session mismatch');
 return {sessionId,...sessionEligibility(raw,config.environment),chatState:permissionState(raw,'ai-chat'),memoryState:permissionState(raw,'ai-memory')};
}
export async function deleteKidSession(sessionId:string,config:Config,transport:typeof fetch=fetch){
 if(!validId(sessionId))throw Error('Invalid session');
 const res=await transport(config.api+'/session/delete',{method:'POST',headers:{Authorization:'Bearer '+config.secret,'Content-Type':'application/json'},body:JSON.stringify({sessionId}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(res.ok)return;
 if(res.status===400||res.status===404){const body=await res.json().catch(()=>null);if(body?.error==='NOT_FOUND'||body?.error?.code==='NOT_FOUND')return;}
 throw Error('k-ID session deletion unavailable');
}
