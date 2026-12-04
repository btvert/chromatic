import {test} from 'node:test';
import assert from 'node:assert/strict';
import {moderate,categories} from '../packages/moderation/index.ts';
import {evaluateSafety,contextualAssessment} from '../packages/moderation/context.ts';
import {BASELINE_TIMEOUT_MS,CONTEXT_TIMEOUT_MS,ModerationUnavailable,safetyDiagnostic,type SafetyFailure} from '../packages/moderation/diagnostics.ts';
import {probeSafety} from '../packages/moderation/probe.ts';
const key='sk-'+'fixture'.repeat(5);
const content={prompt:'What is the capital of Japan?',instructions:'',history:[]};
const clean=()=>Response.json({results:[{flagged:false,categories:Object.fromEntries(categories.map(c=>[c,false]))}]});
const ok=()=>Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({audience:'general',reason:'general'})}}]});
const bad=(status:number,code:unknown)=>Response.json({error:{code,message:'sensitive upstream message',param:'private input'}},{status});
async function checkError(p:Promise<unknown>,expected:unknown){
 await assert.rejects(p,(error:unknown)=>{assert.ok(error instanceof ModerationUnavailable);assert.deepEqual(safetyDiagnostic(error),expected);assert.equal(error.message,'Safety classification unavailable');assert.doesNotMatch(JSON.stringify(error),/sensitive upstream message|private input|fixture/);return true;});
}
test('missing scopes, authentication, model access, billing, throttles and server errors remain distinguishable',async()=>{
 const cases:[number,unknown,SafetyFailure][]=[[401,'missing_scope','missing_scope'],[401,'invalid_api_key','authentication'],[403,null,'permission'],[404,'model_not_found','model_access'],[429,'insufficient_quota','billing'],[429,'rate_limit_exceeded','rate_limit'],[400,'unsupported_parameter','invalid_request'],[503,null,'upstream']];
 for(const [status,code,failure] of cases){
  const transport:typeof fetch=async url=>String(url).endsWith('/moderations')?clean():bad(status,code);
  await checkError(evaluateSafety(key,'input',content,transport),{layer:'context',failure,httpStatus:status});
  await checkError(moderate(key,['test'],async()=>bad(status,code)),{layer:'baseline',failure,httpStatus:status});
 }
});
test('unknown upstream fields are discarded rather than logged',async()=>{
 await checkError(moderate(key,['test'],async()=>bad(400,'sensitive upstream message')),{layer:'baseline',failure:'invalid_request',httpStatus:400});
 assert.deepEqual(safetyDiagnostic(new Error('private input')),{layer:'unknown',failure:'unexpected'});
});
test('configuration, timeout, network and malformed response failures stay closed',async()=>{
 await checkError(evaluateSafety(undefined,'input',content),{layer:'baseline',failure:'configuration'});
 await checkError(contextualAssessment(undefined,'input',content),{layer:'context',failure:'configuration'});
 await checkError(moderate(key,['test'],async()=>{throw new DOMException('private input','TimeoutError');}),{layer:'baseline',failure:'timeout'});
 await checkError(contextualAssessment(key,'input',content,async()=>{throw new TypeError('private input');}),{layer:'context',failure:'network'});
 await checkError(contextualAssessment(key,'input',content,async()=>new Response('not JSON')),{layer:'context',failure:'invalid_response'});
 await checkError(moderate(key,['test'],async()=>Response.json({results:[]})),{layer:'baseline',failure:'invalid_response'});
 await checkError(contextualAssessment(key,'input',content,async()=>Response.json({choices:[{finish_reason:'length',message:{content:'partial'}}]})),{layer:'context',failure:'incomplete'});
 await checkError(contextualAssessment(key,'input',content,async()=>Response.json({choices:[{finish_reason:'stop',message:{refusal:'sensitive upstream message'}}]})),{layer:'context',failure:'refusal'});
 await checkError(evaluateSafety(key,'output',content),{layer:'validation',failure:'invalid_input'});
 assert.ok(BASELINE_TIMEOUT_MS+CONTEXT_TIMEOUT_MS<30000);
});
test('operator probe independently checks both endpoints for input and output',async()=>{
 let calls=0;
 const success=await probeSafety(key,async url=>{calls++;return String(url).endsWith('/moderations')?clean():ok();});
 assert.equal(success.ok,true);assert.equal(calls,4);assert.equal(success.checks.length,4);
 const failure=await probeSafety(key,async url=>String(url).endsWith('/moderations')?bad(401,'missing_scope'):ok());
 assert.equal(failure.ok,false);
 assert.deepEqual(failure.checks.map(c=>c.result),['failed','passed','failed','passed']);
 assert.equal(failure.checks[0].diagnostic?.failure,'missing_scope');
 const missing=await probeSafety(undefined,async()=>{throw Error('must not call');});
 assert.equal(missing.ok,false);assert.equal(missing.configured,false);
 assert.ok(missing.checks.every(c=>c.diagnostic?.failure==='configuration'));
});
