import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseKidAction,sameKidReference} from '../apps/dashboard/lib/kid-request.ts';
test('test session actions are exclusive and reject client supplied references',()=>{
 assert.deepEqual(parseKidAction({refresh:true}),{refresh:true});
 assert.deepEqual(parseKidAction({reset:true}),{reset:true});
 assert.deepEqual(parseKidAction({claimToken:'opaque-fixture-token'}),{claimToken:'opaque-fixture-token'});
 for(const value of [null,[],{},false,{reset:false},{reset:true,refresh:true},{reset:true,sessionId:'other'},{refresh:true,claimToken:'opaque-fixture-token'},{claimToken:'short'},{claimToken:'x'.repeat(2049)},{challengeId:'other'}])assert.equal(parseKidAction(value),null);
});
test('stale session or challenge reads cannot be returned as current after reset or replacement',()=>{
 const session={session_id:'session-a',challenge_id:null},challenge={session_id:null,challenge_id:'challenge-a'};
 assert.equal(sameKidReference({...session},session),true);
 assert.equal(sameKidReference({...challenge},challenge),true);
 assert.equal(sameKidReference(undefined,session),false);
 assert.equal(sameKidReference({session_id:'session-b',challenge_id:null},session),false);
 assert.equal(sameKidReference(session,challenge),false);
});
