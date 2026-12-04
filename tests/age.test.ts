import {test} from 'node:test';
import assert from 'node:assert/strict';
import {delivery,sessionEligibility,adultEligible} from '../packages/moderation/age.ts';
import {claimKid,kidConfig,kidTester} from '../apps/dashboard/lib/kid.ts';
const session={status:'ACTIVE',ageStatus:'LEGAL_ADULT',ageCategory:'adult',permissions:[{name:'ai-chat',enabled:true,managedBy:'PLAYER'},{name:'ai-memory',enabled:true,managedBy:'PLAYER'}],ageVerification:{platformName:'k-id',verifiedAge:21}};
test('only fresh verified live adult with chat permission can use adult profile',()=>{
 assert.equal(adultEligible(sessionEligibility(session,'test')),false);
 assert.equal(adultEligible(sessionEligibility({...session,ageVerification:undefined},'live')),false);
 assert.equal(adultEligible(sessionEligibility({...session,permissions:[]},'live')),false);
 assert.equal(adultEligible(sessionEligibility({...session,requiredDataProcessingConsentFor:['x']},'live')),false);
 assert.equal(adultEligible(sessionEligibility(session,'live')),true);
 assert.equal(adultEligible(sessionEligibility(session,'live',new Date(0))),false);
});
test('visibility policy cannot be overridden or publish adult-only material',()=>{
 assert.equal(delivery('private-only',false,true,true,true,true),'private');
 assert.equal(delivery('private',false,false,true,true,true),'public');
 assert.equal(delivery('private',null,false,true,true,false),'use-slash');
 assert.equal(delivery('public',null,true,false,true,true),'private');
 assert.equal(delivery('public',null,true,false,true,false),'use-slash');
 assert.equal(delivery('public',null,false,false,true,true),'withhold');
 assert.equal(delivery('private-only',true,true,true,false,true),'withhold');
});
test('claim uses test host and server token, rejects pending or forged response',async()=>{
 const config=kidConfig({KID_API:'https://kai-api.test.k-id.com/api/v1',NEXT_PUBLIC_KID_BASE_URL:'https://kai-api.test.k-id.com/fapi/v1',KID_SECRET_KEY:'kgs_test_'+'fixture',NEXT_PUBLIC_KID_PUBLISHABLE_KEY:'kgp_test_'+'fixture'})!;
 assert.ok(config);assert.equal(kidConfig({...process.env,KID_API:'https://example.com'}),null);
 assert.equal(kidTester('123',{KID_TEST_USER_IDS:'123,456'}),true);assert.equal(kidTester('123',{}),false);
 const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';let n=0;
 const result=await claimKid('opaque-fixture-token',config,async(url,init)=>{assert.equal(init?.redirect,'error');assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer '+config.secret);n++;if(n===1){assert.equal(url,config.api+'/client/claim');return Response.json({type:'session',status:'PASS',sessionId:id});}assert.equal(url,config.api+'/session/get?sessionId='+id);return Response.json({...session,sessionId:id});});
 assert.equal(result?.adult,true);assert.equal(adultEligible(result),false);
 assert.equal(await claimKid('opaque-fixture-token',config,async()=>Response.json({type:'challenge',status:'PENDING'})),null);
});
