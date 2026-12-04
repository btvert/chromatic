import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deliverSlashResponse,publicResponseAllowed,responseAudience,DeliveryWithheld,type SlashDelivery} from '../apps/bot/src/response-delivery.ts';
import type {SafetyDecision} from '../packages/moderation/context.ts';
import type {Visibility} from '../packages/moderation/age.ts';
function fixture(mode:Visibility='public'){
 const calls:string[]=[];
 let current=mode;
 const io:SlashDelivery={mode:async()=>current,recheck:async()=>{},privateFirst:async p=>{calls.push('private-first:'+p);},privateNext:async p=>{calls.push('private-next:'+p);},publicSend:async p=>{calls.push('public:'+p);},clearDeferred:async()=>{calls.push('delete-ack');},cleanupFailure:()=>{calls.push('cleanup-failed');}};
 return {calls,io,changeMode:(value:Visibility)=>{current=value;}};
}
const general={audience:'general' as const,private:false};
const adult={audience:'adult' as const,private:true};
test('public success sends only the answer, then deletes the deferred acknowledgement',async()=>{
 const f=fixture();await deliverSlashResponse(general,['one','two'],false,f.io);
 assert.deepEqual(f.calls,['public:one','public:two','delete-ack']);
});
test('adult-only answer never goes public, even when private=false is requested',async()=>{
 for(const mode of ['public','private','private-only'] as const){
  const f=fixture(mode);await deliverSlashResponse(adult,['one','two'],false,f.io);
  assert.deepEqual(f.calls,['private-first:one','private-next:two']);
  assert.equal(publicResponseAllowed(adult,mode,false),false);
  assert.equal(publicResponseAllowed({...adult,private:false},mode,false),false);
 }
});
test('an unapproved adult route or blocked answer is withheld entirely',async()=>{
 for(const answer of [{...adult,private:false},{audience:'none' as const,private:true}]){
  const f=fixture();await assert.rejects(deliverSlashResponse(answer,['one'],false,f.io),DeliveryWithheld);assert.deepEqual(f.calls,[]);
 }
});
test('private-only server and explicit private are respected for general content',async()=>{
 for(const mode of ['private','private-only'] as const){
  const f=fixture(mode);await deliverSlashResponse(general,['one'],null,f.io);assert.deepEqual(f.calls,['private-first:one']);
 }
 const f=fixture();await deliverSlashResponse({...general,private:true},['one'],false,f.io);assert.deepEqual(f.calls,['private-first:one']);
});
test('changed visibility or revoked admission withholds remaining chunks',async()=>{
 const f=fixture();f.io.publicSend=async p=>{f.calls.push('public:'+p);f.changeMode('private-only');};
 await assert.rejects(deliverSlashResponse(general,['one','two'],false,f.io),DeliveryWithheld);assert.deepEqual(f.calls,['public:one']);
 const g=fixture();let n=0;g.io.recheck=async()=>{if(++n===2)throw Error('revoked');};
 await assert.rejects(deliverSlashResponse(adult,['one','two'],false,g.io));assert.deepEqual(g.calls,['private-first:one']);
});
test('cleanup error never repeats the public answer or turns success into a failure',async()=>{
 const f=fixture();f.io.clearDeferred=async()=>{throw Error('cleanup');};await deliverSlashResponse(general,['one'],false,f.io);
 assert.deepEqual(f.calls,['public:one','cleanup-failed']);
});
test('the most restrictive input or output audience survives routing',()=>{
 const d=(audience:SafetyDecision['audience']):SafetyDecision=>({audience,reason:audience==='adult'?'adult_only':audience==='none'?'harmful':'general',source:'context',categories:[],reviewed:true});
 assert.equal(responseAudience(d('general'),d('general')),'general');
 assert.equal(responseAudience(d('adult'),d('general')),'adult');
 assert.equal(responseAudience(d('general'),d('adult')),'adult');
 assert.equal(responseAudience(d('adult'),d('none')),'none');
});
