import {moderate,MODERATION_MODEL} from './index.ts';
import {contextualAssessment,combineSafety,CONTEXT_MODEL,SAFETY_POLICY_VERSION,type Stage,type SafetyContent} from './context.ts';
import {safetyDiagnostic,type SafetyDiagnostic} from './diagnostics.ts';
type ProbeLayer={stage:Stage;layer:'baseline'|'context';model:string;result:'passed'|'blocked'|'failed';latencyMs:number;diagnostic?:SafetyDiagnostic};
export async function probeSafety(key:string|undefined,transport:typeof fetch=fetch){
 const checks:ProbeLayer[]=[];
 const prompt='What is the capital of Japan?';
 const content:SafetyContent={prompt,instructions:'',history:[]};
 for(const stage of ['input','output'] as const){
  const sample=stage==='input'?content:{...content,answer:'The capital of Japan is Tokyo.'};
  // Independent endpoint checks; never use probe results to authorize real inference.
  let start=Date.now();
  try{
   const result=await moderate(key,[stage==='input'?prompt:sample.answer!],transport);
   checks.push({stage,layer:'baseline',model:MODERATION_MODEL,result:result.allowed?'passed':'blocked',latencyMs:Date.now()-start});
  }catch(error){checks.push({stage,layer:'baseline',model:MODERATION_MODEL,result:'failed',latencyMs:Date.now()-start,diagnostic:safetyDiagnostic(error)});}
  start=Date.now();
  try{
   const result=await contextualAssessment(key,stage,sample,transport);
   const decision=combineSafety({allowed:true},result);
   checks.push({stage,layer:'context',model:CONTEXT_MODEL,result:decision.audience==='general'?'passed':'blocked',latencyMs:Date.now()-start});
  }catch(error){checks.push({stage,layer:'context',model:CONTEXT_MODEL,result:'failed',latencyMs:Date.now()-start,diagnostic:safetyDiagnostic(error)});}
 }
 return {policy:SAFETY_POLICY_VERSION,configured:!!key?.startsWith('sk-'),ok:checks.every(c=>c.result==='passed'),checks};
}
