import {test} from 'node:test';
import assert from 'node:assert/strict';
import {delivery,sessionEligibility,adultEligible} from '../packages/moderation/age.ts';
import {claimKid,kidConfig,kidTester,kidLiveTester,deleteKidSession,challengeKid,readKidSession,permissionState} from '../apps/dashboard/lib/kid.ts';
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
 assert.equal(kidTester('123',{KID_TEST_ENABLED:'true',DASHBOARD_URL:'http://localhost:3000',KID_TEST_USER_IDS:'123,456'}),true);assert.equal(kidTester('123',{}),false);
 const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';let n=0;
 const transport:typeof fetch=async(url,init)=>{assert.equal(init?.redirect,'error');assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer '+config.secret);n++;if(n===1){assert.equal(url,config.api+'/client/claim');return Response.json({type:'session',status:'PASS',sessionId:id});}assert.equal(url,config.api+'/session/get?sessionId='+id);return Response.json({...session,sessionId:id});};
 const claim=await claimKid('opaque-fixture-token',config,transport);assert.equal(claim.type,'session');if(claim.type!=='session')throw Error('Wrong claim');const result=await readKidSession(claim.sessionId,config,transport);
 assert.equal(result?.adult,true);assert.equal(adultEligible(result),false);
 assert.deepEqual(await claimKid('opaque-fixture-token',config,async()=>Response.json({type:'challenge',status:'PENDING',challengeId:id})),{type:'challenge',challengeId:id});
 assert.deepEqual(await challengeKid(id,config,async(url)=>{assert.equal(url,config.api+'/challenge/get-status?challengeId='+id);return Response.json({status:'PASS',sessionId:id});}),{status:'PASS',sessionId:id});
 assert.deepEqual(await challengeKid(id,config,async()=>Response.json({status:'IN_PROGRESS'})),{status:'PENDING'});
 await assert.rejects(claimKid('opaque-fixture-token',config,async()=>Response.json({type:'challenge',status:'PENDING'})));
 const adultWithoutChat=sessionEligibility({...session,permissions:[]},'live');assert.equal(adultWithoutChat.adult,true);assert.equal(adultEligible(adultWithoutChat),false);
});

test('Kai permission opt-in, opt-out, guardian and revocation remain independent of adult proof',()=>{
 const off={...session,permissions:[{name:'ai-chat',enabled:false,managedBy:'PLAYER'},session.permissions[1]]};
 assert.equal(permissionState(off,'ai-chat'),'disabled');
 assert.equal(permissionState(off,'ai-memory'),'enabled');
 assert.equal(sessionEligibility(off,'test').adult,true);
 assert.equal(sessionEligibility(off,'test').chat,false);
 assert.equal(sessionEligibility(off,'test').memory,false);
 assert.equal(permissionState(session,'ai-chat'),'enabled');
 assert.equal(sessionEligibility(session,'test').chat,true);
 assert.equal(sessionEligibility(session,'test').memory,true);
 assert.equal(adultEligible(sessionEligibility(session,'test')),false);
 const guardian={...session,permissions:[{name:'ai-chat',enabled:false,managedBy:'GUARDIAN'}]};
 assert.equal(permissionState(guardian,'ai-chat'),'guardian');
 assert.equal(sessionEligibility(guardian,'test').chat,false);
 const approved={...guardian,permissions:[{name:'ai-chat',enabled:true,managedBy:'GUARDIAN'}]};
 assert.equal(sessionEligibility(approved,'test').chat,true);
 const denied={...session,permissions:[{name:'ai-chat',enabled:true,managedBy:'PROHIBITED'}]};
 assert.equal(permissionState(denied,'ai-chat'),'prohibited');
 assert.equal(sessionEligibility(denied,'test').chat,false);
 assert.equal(permissionState(denied,'ai-memory'),'missing');
 const malformed={...session,permissions:[{name:'ai-chat',enabled:true}]};
 assert.equal(permissionState(malformed,'ai-chat'),'unknown');
 assert.equal(sessionEligibility(malformed,'test').chat,false);
 const duplicate={...session,permissions:[...session.permissions,session.permissions[0]]};
 assert.equal(sessionEligibility(duplicate,'test').chat,false);
 assert.equal(permissionState(duplicate,'ai-chat'),'unknown');
 for(const invalid of [{...session,status:'REVOKED'},{...session,requiredDataProcessingConsentFor:['x']}]){
  assert.equal(permissionState(invalid,'ai-chat'),'inactive');
  assert.equal(sessionEligibility(invalid,'test').chat,false);
  assert.equal(sessionEligibility(invalid,'test').adult,false);
 }
});

test('live credentials and pilot authorization are explicit and separate from test',async()=>{
 const env={KID_LIVE_API:'https://kai-api.k-id.com/api/v1',NEXT_PUBLIC_KID_LIVE_BASE_URL:'https://kai-api.k-id.com/fapi/v1',KID_LIVE_SECRET_KEY:'kgs_live_'+'fixture',NEXT_PUBLIC_KID_LIVE_PUBLISHABLE_KEY:'kgp_live_'+'fixture',KID_TEST_USER_IDS:'123',KID_LIVE_USER_IDS:'456',KID_LIVE_ENABLED:'true'};
 const config=kidConfig(env,'live')!;assert.equal(config.environment,'live');assert.equal(kidConfig(env),null);
 assert.equal(kidConfig({...env,KID_LIVE_SECRET_KEY:'kgs_test_fixture'},'live'),null);
 assert.equal(kidConfig({...env,KID_LIVE_API:'https://kai-api.test.k-id.com/api/v1'},'live'),null);
 assert.equal(kidLiveTester('123',env),false);assert.equal(kidLiveTester('456',env),true);assert.equal(kidLiveTester('456',{...env,KID_LIVE_ENABLED:'false'}),false);
 const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
 const transport:typeof fetch=async(url,init)=>{assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer '+config.secret);if(String(url).endsWith('/session/delete')){assert.deepEqual(JSON.parse(String(init?.body)),{sessionId:id});return new Response(null,{status:204});}assert.equal(url,config.api+'/session/get?sessionId='+id);return Response.json({...session,sessionId:id});};
 assert.equal((await readKidSession(id,config,transport)).environment,'live');
 await deleteKidSession(id,config,transport);
 await assert.rejects(deleteKidSession(id,config,async()=>new Response('',{status:503})));
});

test('production test routes stay closed even with old credentials; open live access requires explicit enablement',()=>{
 const testEnv={KID_TEST_ENABLED:'true',KID_TEST_USER_IDS:'123',DASHBOARD_URL:'http://localhost:3000'};
 assert.equal(kidTester('123',testEnv),true);
 assert.equal(kidTester('123',{...testEnv,VERCEL_ENV:'production'}),false);
 assert.equal(kidTester('123',{...testEnv,DASHBOARD_URL:'https://chromatic.bot'}),false);
 assert.equal(kidTester('123',{...testEnv,KID_TEST_ENABLED:'false'}),false);
 assert.equal(kidLiveTester('456',{KID_LIVE_ENABLED:'true',KID_LIVE_ACCESS:'all'}),true);
 assert.equal(kidLiveTester('456',{KID_LIVE_ENABLED:'false',KID_LIVE_ACCESS:'all'}),false);
 assert.equal(kidLiveTester('bad',{KID_LIVE_ENABLED:'true',KID_LIVE_ACCESS:'all'}),false);
 assert.equal(kidLiveTester('456',{KID_LIVE_ENABLED:'true'}),false);
});
