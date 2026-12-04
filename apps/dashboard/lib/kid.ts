import {sessionEligibility} from '../../../packages/moderation/age.ts';
export function kidConfig(env:NodeJS.ProcessEnv=process.env){
 const api=env.KID_API,secret=env.KID_SECRET_KEY,base=env.NEXT_PUBLIC_KID_BASE_URL,publishable=env.NEXT_PUBLIC_KID_PUBLISHABLE_KEY;
 // Test only until live provider configuration and eligibility policy are approved.
 if(api!=='https://kai-api.test.k-id.com/api/v1'||base!=='https://kai-api.test.k-id.com/fapi/v1'||!secret?.startsWith('kgs_test_')||!publishable?.startsWith('kgp_test_'))return null;
 return {api,secret,base,publishable,environment:'test' as const};
}
export function kidTester(id:string,env:NodeJS.ProcessEnv=process.env){return (env.KID_TEST_USER_IDS??'').split(',').map(s=>s.trim()).filter(s=>/^\d{1,20}$/.test(s)).includes(id);}
export async function claimKid(token:string,config:NonNullable<ReturnType<typeof kidConfig>>,transport:typeof fetch=fetch){
 if(typeof token!=='string'||token.length<16||token.length>2048)throw Error('Invalid claim');
 const headers={Authorization:'Bearer '+config.secret,'Content-Type':'application/json'};
 const res=await transport(config.api+'/client/claim',{method:'POST',headers,body:JSON.stringify({claimToken:token}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error('Claim rejected');
 const claim=await res.json() as {type?:string;status?:string;sessionId?:string};
 if(claim.type!=='session'||claim.status!=='PASS'||typeof claim.sessionId!=='string'||!/^[a-f0-9-]{36}$/i.test(claim.sessionId))return null;
 return await readKidSession(claim.sessionId,config,transport);
}
export async function readKidSession(sessionId:string,config:NonNullable<ReturnType<typeof kidConfig>>,transport:typeof fetch=fetch){
 if(!/^[a-f0-9-]{36}$/i.test(sessionId))throw Error('Invalid session');
 const headers={Authorization:'Bearer '+config.secret,'Content-Type':'application/json'};
 const session=await transport(config.api+'/session/get?sessionId='+encodeURIComponent(sessionId),{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!session.ok)throw Error('Session unavailable');
 const raw=await session.json() as {sessionId?:string};
 if(raw.sessionId!==sessionId)throw Error('Session mismatch');
 return {sessionId,...sessionEligibility(raw,config.environment)};
}
