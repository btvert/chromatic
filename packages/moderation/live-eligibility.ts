import {sessionEligibility,adultEligible,type Eligibility} from './age.ts';
export type LiveReference={state:string;session_id:string|null;challenge_id:string|null};
export type LiveAccess={sessionId:string|null;adult:boolean;memory:boolean};
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export class EligibilityDenied extends Error{
 readonly reason:'pending'|'chat_disabled'|'unavailable'|'adult_required'|'changed';
 constructor(reason:EligibilityDenied['reason']){super('Live eligibility not confirmed');this.reason=reason;}
}
export function liveBackend(env:NodeJS.ProcessEnv=process.env){
 const api=env.KID_LIVE_API,secret=env.KID_LIVE_SECRET_KEY;
 return api==='https://kai-api.k-id.com/api/v1'&&secret?.startsWith('kgs_live_')?{api,secret}:null;
}
export async function getLiveEligibility(sessionId:string,env:NodeJS.ProcessEnv=process.env,transport:typeof fetch=fetch):Promise<Eligibility>{
 const config=liveBackend(env);
 if(!config||!idPattern.test(sessionId))throw new EligibilityDenied('unavailable');
 try{
  const r=await transport(config.api+'/session/get?sessionId='+encodeURIComponent(sessionId),{headers:{Authorization:'Bearer '+config.secret},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(!r.ok)throw new EligibilityDenied('unavailable');
  const raw=await r.json();if(raw?.sessionId!==sessionId)throw new EligibilityDenied('unavailable');
  return sessionEligibility(raw,'live');
 }catch{throw new EligibilityDenied('unavailable');}
}
export function accessFor(row:LiveReference|null,e:Eligibility|null,adultCommand:boolean):LiveAccess{
 if(!row){
  if(adultCommand)throw new EligibilityDenied('adult_required');
  // Without confirmed live permission, general-only and stateless.
  return {sessionId:null,adult:false,memory:false};
 }
 if(row.state!=='ready'||!row.session_id||row.challenge_id!==null)throw new EligibilityDenied('pending');
 if(!e||e.environment!=='live')throw new EligibilityDenied('unavailable');
 if(!e.chat)throw new EligibilityDenied('chat_disabled');
 const adult=adultEligible(e);
 if(adultCommand&&!adult)throw new EligibilityDenied('adult_required');
 return {sessionId:row.session_id,adult,memory:e.memory&&!adultCommand};
}
export function checkUnchanged(before:LiveAccess,after:LiveAccess,adultCommand:boolean,usedMemory:boolean){
 if(before.sessionId!==after.sessionId||(adultCommand&&!after.adult)||(usedMemory&&!after.memory))throw new EligibilityDenied('changed');
}
// The original universal instructions remain intact; only the youth-specific suffix
// is replaced for verified adults using the age-restricted private command.
const youth="For all audiences use age-appropriate educational language; avoid romantic AI companionship, graphic violence, harmful dieting, gambling, substance use facilitation, dangerous challenges and emotional dependency. Do not solicit sensitive personal information.";
const mature="For verified adults in a private age-restricted setting, use factual, respectful, non-graphic language for permissible mature topics. Do not facilitate harm or solicit sensitive personal information.";
export function inferenceInstructions(instructions:string,adultCommand:boolean){
 if(!adultCommand)return instructions;
 const boundary=instructions.indexOf('\n\n');
 if(boundary<0)throw new Error('Unknown safety instructions');
 const policy=instructions.slice(0,boundary);
 if(!policy.endsWith(youth))throw new Error('Unknown youth policy');
 const updated=policy.slice(0,-youth.length)+mature+instructions.slice(boundary);
 if(Buffer.byteLength(updated)>Buffer.byteLength(instructions))throw new Error('Safety instruction budget exceeded');
 return updated;
}
export function allowsAudience(audience:'general'|'adult'|'none',adultCommand:boolean,access:LiveAccess){
 return audience==='general'||audience==='adult'&&adultCommand&&access.adult;
}
