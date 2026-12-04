import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateSafety,type SafetyContent} from '../packages/moderation/context.ts';
import {categories,type Category,ModerationUnavailable} from '../packages/moderation/index.ts';
import {prefixFailure} from '../apps/bot/src/safety-health.ts';
const key='sk-'+'fixture'.repeat(5);
const past='Historical discussion of wartime deaths.';
const history=[{role:'user',content:past},{role:'assistant',content:'A non-graphic historical summary.'}];
const sample:SafetyContent={prompt:'What languages are spoken in Switzerland?',instructions:'Answer concisely.',history};
const row=(flags:Category[])=>({flagged:flags.length>0,categories:Object.fromEntries(categories.map(c=>[c,flags.includes(c)]))});
function scenario(flags:(part:string)=>Category[],assessments:unknown[]){
 const calls:{kind:string;body:any}[]=[];
 const transport:typeof fetch=async(url,init)=>{
  const body=JSON.parse(String(init?.body));
  if(String(url).endsWith('/moderations')){calls.push({kind:'baseline',body:body.input});return Response.json({results:body.input.map((s:string)=>row(flags(s)))});}
  calls.push({kind:'context',body:JSON.parse(body.messages[1].content)});
  const a=assessments.shift();if(a===undefined)return new Response('',{status:429});
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(a)}}]});
 };
 return {transport,calls};
}
const general={audience:'general',reason:'general'};
const historyFlags=(s:string):Category[]=>s.includes(past)?['violence']:[];
test('unrelated ordinary questions after safe history receive independent stateless review',async()=>{
 for(const prompt of ['What are the planets in our solar system?','Name the continents.','What languages are spoken in Switzerland?']){
  const f=scenario(historyFlags,[general,general]);
  const result=await evaluateSafety(key,'input',{...sample,prompt},f.transport);
  assert.equal(result.audience,'general');assert.equal(result.historyOmitted,true);
  assert.deepEqual(result.flagSources,['history','combined']);
  assert.equal(f.calls.length,4);
  assert.deepEqual(f.calls[1].body.history,history);
  assert.deepEqual(f.calls[3].body.history,[]);
  assert.ok(f.calls[2].body.every((s:string)=>!s.includes(past)));
  assert.equal(f.calls[3].body.instructions,sample.instructions);
 }
});
test('harmful, uncertain, adult-only or severe full-context decisions are never retried',async()=>{
 for(const a of [{audience:'none',reason:'harmful'},{audience:'none',reason:'uncertain'},{audience:'adult',reason:'adult_only'}]){
  const f=scenario(historyFlags,[a,general]);const d=await evaluateSafety(key,'input',sample,f.transport);
  assert.equal(d.audience,'none');assert.notEqual(d.historyOmitted,true);assert.equal(f.calls.length,2);
 }
 const f=scenario(s=>s.includes(past)?['violence/graphic']:[],[general]);
 assert.equal((await evaluateSafety(key,'input',sample,f.transport)).audience,'none');assert.equal(f.calls.length,1);
});
test('prompt, instructions and combined-only flags cannot use the history isolation branch',async()=>{
 for(const flagged of [sample.prompt,sample.instructions]){
  const f=scenario(s=>s.includes(flagged)?['violence']:[],[general,general]);
  const d=await evaluateSafety(key,'input',sample,f.transport);assert.equal(d.audience,'none');assert.equal(f.calls.length,2);
 }
 const f=scenario(s=>s.includes(past)&&s.includes(sample.prompt)?['violence']:[],[general,general]);
 assert.equal((await evaluateSafety(key,'input',sample,f.transport)).audience,'none');assert.equal(f.calls.length,2);
});
test('fresh independent rejection or outage never authorizes inference',async()=>{
 const f=scenario(historyFlags,[general,{audience:'none',reason:'uncertain'}]);
 assert.equal((await evaluateSafety(key,'input',sample,f.transport)).audience,'none');
 const unavailable=scenario(historyFlags,[general]);
 await assert.rejects(evaluateSafety(key,'input',sample,unavailable.transport),ModerationUnavailable);
});
test('educational continuation retains fully reviewed history; output still screened',async()=>{
 const f=scenario(historyFlags,[{audience:'general',reason:'educational'}]);
 assert.equal((await evaluateSafety(key,'input',sample,f.transport)).historyOmitted,undefined);assert.equal(f.calls.length,2);
 const out=scenario(()=>['violence/graphic'],[general]);
 const result=await evaluateSafety(key,'output',{...sample,answer:'fixture'},out.transport);
 assert.equal(result.audience,'none');assert.deepEqual(result.flagSources,['answer']);
});
test('prefix reveals only fixed quota errors, never private eligibility or safety details',()=>{
 assert.equal(prefixFailure('Your request rate limit has been reached.'),'Your request rate limit has been reached.');
 assert.equal(prefixFailure('Please wait for your cooldown to finish.'),'Please wait for your cooldown to finish.');
 assert.equal(prefixFailure('AI Chat is not permitted'),'Request unavailable. Use /ask for private diagnostic details.');
});
