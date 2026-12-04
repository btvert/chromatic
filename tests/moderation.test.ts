import assert from 'node:assert/strict';
import {test} from 'node:test';
import {moderate,moderationInputs,categories,ModerationUnavailable} from '../packages/moderation/index.ts';
const key='sk-'+'test'.repeat(8);
const clean=()=>({flagged:false,categories:Object.fromEntries(categories.map(c=>[c,false]))});
function mock(rows:unknown[]):typeof fetch{return async(url,init)=>{assert.equal(url,'https://api.openai.com/v1/moderations');assert.equal(init?.redirect,'error');assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer '+key);assert.equal(JSON.parse(String(init?.body)).model,'omni-moderation-latest');return Response.json({results:rows});};}
test('moderation accepts clean text and fails closed on any flag',async()=>{
 assert.deepEqual(await moderate(key,['hello'],mock([clean()])),{allowed:true});
 const flagged=clean();flagged.categories['harassment']=true;
 assert.deepEqual(await moderate(key,['a','b'],mock([clean(),flagged])),{allowed:false,categories:['harassment']});
 assert.deepEqual(await moderate(key,['x'],mock([{...clean(),flagged:true}])),{allowed:false,categories:[]});
});
test('missing key, malformed results, and upstream failures deny inference',async()=>{
 await assert.rejects(moderate(undefined,['a'],mock([clean()])),ModerationUnavailable);
 await assert.rejects(moderate(key,['a'],mock([])),ModerationUnavailable);
 await assert.rejects(moderate(key,['a'],mock([{flagged:false,categories:{}}])),ModerationUnavailable);
 await assert.rejects(moderate(key,['a'],async()=>new Response('',{status:429})),ModerationUnavailable);
 await assert.rejects(moderate(key,['a'],async()=>{throw Error('network');}),ModerationUnavailable);
});
test('input classification includes instructions, history and combined context',()=>{
 assert.deepEqual(moderationInputs('prompt','instructions',[{role:'user',content:'old'},{role:'assistant',content:'answer'}]),['instructions','old','answer','prompt','instructions\n\nold\n\nanswer\n\nprompt']);
 assert.deepEqual(moderationInputs('prompt','',[]),['prompt']);
});
