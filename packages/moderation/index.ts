// Text-only safety classification. No user credentials, user IDs or Discord metadata are sent.
import {ModerationUnavailable,BASELINE_TIMEOUT_MS,httpFailure,normalizeFailure,safetyJSON} from './diagnostics.ts';
export {ModerationUnavailable} from './diagnostics.ts';
export const MODERATION_MODEL='omni-moderation-latest';
export const POLICY_VERSION='2026-12-03-v1';
export const categories=['harassment','harassment/threatening','hate','hate/threatening','illicit','illicit/violent','self-harm','self-harm/intent','self-harm/instructions','sexual','sexual/minors','violence','violence/graphic'] as const;
export type Category=typeof categories[number];
export type Verdict={allowed:true}|{allowed:false;categories:Category[]};
export async function moderateParts(key:string|undefined,parts:readonly string[],transport:typeof fetch=fetch):Promise<Verdict[]>{
 if(!key||!key.startsWith('sk-'))throw new ModerationUnavailable('baseline','configuration');
 if(!parts.length||parts.length>16||parts.some(x=>typeof x!=='string'||!x.trim()||Buffer.byteLength(x)>20000))throw new ModerationUnavailable('baseline','invalid_input');
 const signal=AbortSignal.timeout(BASELINE_TIMEOUT_MS);
 try{
  const res=await transport('https://api.openai.com/v1/moderations',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:MODERATION_MODEL,input:parts}),redirect:'error',signal});
  if(!res.ok)throw await httpFailure('baseline',res);
  const payload=await safetyJSON(res,'baseline',signal) as {results?:{flagged?:unknown;categories?:Record<string,unknown>}[]};
  if(!Array.isArray(payload.results)||payload.results.length!==parts.length)throw new ModerationUnavailable('baseline','invalid_response');
  return payload.results.map(row=>{
   const flags=new Set<Category>();let blocked=false,unknownFlag=false;
   if(!row||typeof row.flagged!=='boolean'||!row.categories||categories.some(c=>typeof row.categories![c]!=='boolean'))throw new ModerationUnavailable('baseline','invalid_response');
   if(Object.values(row.categories).some(v=>typeof v!=='boolean'))throw new ModerationUnavailable('baseline','invalid_response');
   if(row.flagged||Object.values(row.categories).some(v=>v===true))blocked=true;
   if(Object.entries(row.categories).some(([c,v])=>v===true&&!categories.includes(c as Category))||(row.flagged&&!categories.some(c=>row.categories![c]===true)))unknownFlag=true;
   for(const c of categories)if(row.categories[c]===true)flags.add(c);
   return blocked?{allowed:false,categories:unknownFlag?[]:[...flags]}:{allowed:true};
  });
 }catch(error){throw normalizeFailure(error,'baseline',signal);}
}
export function mergeVerdicts(results:readonly Verdict[]):Verdict{
 const denied=results.filter((v):v is Extract<Verdict,{allowed:false}>=>!v.allowed);
 if(!denied.length)return {allowed:true};
 if(denied.some(v=>v.categories.length===0))return {allowed:false,categories:[]};
 return {allowed:false,categories:[...new Set(denied.flatMap(v=>v.categories))]};
}
export async function moderate(key:string|undefined,parts:readonly string[],transport:typeof fetch=fetch):Promise<Verdict>{
 return mergeVerdicts(await moderateParts(key,parts,transport));
}
export type FlagSource='prompt'|'instructions'|'history'|'combined'|'answer';
export function inputParts(prompt:string,instructions:string,history:readonly {role:string;content:string}[]):{source:FlagSource;text:string}[]{
 const parts:{source:FlagSource;text:string}[]=[{source:'instructions',text:instructions},...history.map(x=>({source:'history' as const,text:x.content})),{source:'prompt',text:prompt}];
 const nonempty=parts.filter(x=>x.text.trim());
 return nonempty.length>1?[...nonempty,{source:'combined',text:nonempty.map(x=>x.text).join('\n\n')}]:nonempty;
}
export function moderationInputs(prompt:string,instructions:string,history:readonly {role:string;content:string}[]):string[]{
 return inputParts(prompt,instructions,history).map(x=>x.text);
}
