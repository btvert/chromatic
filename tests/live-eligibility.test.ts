import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accessFor,allowsAudience,checkUnchanged,getLiveEligibility,liveBackend,inferenceInstructions,EligibilityDenied} from '../packages/moderation/live-eligibility.ts';
import {sessionEligibility} from '../packages/moderation/age.ts';
const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const row={state:'ready',session_id:id,challenge_id:null};
const adult={sessionId:id,status:'ACTIVE',ageStatus:'LEGAL_ADULT',ageCategory:'adult',ageVerification:{platformName:'k-id',verifiedAge:24},permissions:[{name:'ai-chat',enabled:true,managedBy:'PLAYER'},{name:'ai-memory',enabled:true,managedBy:'PLAYER'}]};
const env={KID_LIVE_API:'https://kai-api.k-id.com/api/v1',KID_LIVE_SECRET_KEY:'kgs_live_'+'fixture'};
test('only fresh live adult proof with chat can use private adult command',()=>{
 const general=accessFor(null,null,false);assert.deepEqual(general,{sessionId:null,adult:false,memory:false});
 assert.throws(()=>accessFor(null,null,true),EligibilityDenied);
 assert.throws(()=>accessFor(row,sessionEligibility(adult,'test'),true),EligibilityDenied);
 const a=accessFor(row,sessionEligibility(adult,'live'),true);
 assert.equal(a.adult,true);assert.equal(a.memory,false);
 assert.equal(allowsAudience('adult',true,a),true);assert.equal(allowsAudience('adult',false,a),false);assert.equal(allowsAudience('none',true,a),false);
 assert.throws(()=>accessFor(row,sessionEligibility({...adult,ageVerification:undefined},'live'),true),EligibilityDenied);
 assert.throws(()=>accessFor(row,sessionEligibility(adult,'live',new Date(0)),true),EligibilityDenied);
 assert.throws(()=>accessFor({...row,state:'deleting'},null,false),EligibilityDenied);
});
test('chat, memory and session revocation are enforced',()=>{
 const a=accessFor(row,sessionEligibility(adult,'live'),false);
 const noMemory=accessFor(row,sessionEligibility({...adult,permissions:[adult.permissions[0]]},'live'),false);
 assert.equal(noMemory.memory,false);assert.throws(()=>checkUnchanged(a,noMemory,false,true),EligibilityDenied);
 assert.throws(()=>checkUnchanged(a,{...a,sessionId:null},false,false),EligibilityDenied);
 assert.throws(()=>accessFor(row,sessionEligibility({...adult,permissions:[]},'live'),false),EligibilityDenied);
});
test('production lookup uses fixed live host, credential and matching session',async()=>{
 assert.equal(liveBackend({...env,KID_LIVE_SECRET_KEY:'kgs_test_fixture'}),null);
 const e=await getLiveEligibility(id,env,async(url,init)=>{assert.equal(url,env.KID_LIVE_API+'/session/get?sessionId='+id);assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer '+env.KID_LIVE_SECRET_KEY);assert.equal(init?.redirect,'error');return Response.json(adult);});
 assert.equal(e.adult,true);
 await assert.rejects(getLiveEligibility(id,env,async()=>Response.json({...adult,sessionId:'wrong'})),EligibilityDenied);
 await assert.rejects(getLiveEligibility(id,env,async()=>new Response('',{status:503})),EligibilityDenied);
});
test('adult instructions retain universal prefix, reject unexpected policy and fit original quota',()=>{
 const original='Universal safeguards remain. For all audiences use age-appropriate educational language; avoid romantic AI companionship, graphic violence, harmful dieting, gambling, substance use facilitation, dangerous challenges and emotional dependency. Do not solicit sensitive personal information.\n\nCustom instructions';
 assert.equal(inferenceInstructions(original,false),original);
 const next=inferenceInstructions(original,true);assert.ok(next.startsWith('Universal safeguards remain. '));assert.ok(next.endsWith('\n\nCustom instructions'));assert.ok(Buffer.byteLength(next)<=Buffer.byteLength(original));
 assert.throws(()=>inferenceInstructions('Unknown policy',true));
});
