import {NextRequest,NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import {me,origin,db,rpc} from '../../../../../lib/server';
import {kidConfig,kidLiveTester,claimKid,challengeKid,readKidSession} from '../../../../../lib/kid';
import {liveRow,removeLiveVerification} from '../../../../../lib/kid-live';
import {parseKidAction} from '../../../../../lib/kid-request';
export const maxDuration=60;
const error=(message:string,status=409)=>NextResponse.json({ok:false,message},{status});
export async function POST(req:NextRequest){
 if(req.headers.get('origin')!==origin()||!req.headers.get('content-type')?.startsWith('application/json'))return error('Forbidden',403);
 const u=await me().catch(()=>null);if(!u)return error('Sign in first',401);
 if(!kidLiveTester(u.id)||origin()!=='https://chromatic.bot')return error('Live verification is not available for this account.',403);
 const config=kidConfig(process.env,'live');if(!config)return error('Live verification configuration unavailable.',503);
 try{
  const body=await req.text();if(body.length>4096)return error('Request too large',413);
  const value=parseKidAction(JSON.parse(body));if(!value)return error('Invalid request',400);
  if('reset' in value){
   await removeLiveVerification(u.id);
   return NextResponse.json({ok:true,message:'Live session removed. Complete a new age gate if needed.'});
  }
  if('claimToken' in value){
   // Reserve a single claim before consuming a one-use token. Do not replace an existing live session.
   const nonce=randomUUID();
   if(!await rpc<boolean>('m69_begin_claim',{p_user:u.id,p_nonce:nonce}))return error('A live verification already exists or is being processed. Refresh or contact support.');
   try{
    const claim=await claimKid(value.claimToken,config);
    const ref=claim.type==='session'?{session_id:claim.sessionId,challenge_id:null}:{session_id:null,challenge_id:claim.challengeId};
    await db('kid_live_eligibility',{user_id:'eq.'+u.id,state:'eq.claiming',claim_nonce:'eq.'+nonce},'PATCH',{...ref,state:'ready',claim_nonce:null,checked_at:new Date().toISOString()});
   }catch{
    // The provider might have consumed the claim before the response was lost.
    // Preserve the reservation; an operator must reconcile it rather than creating an orphan.
    return error('Live claim could not be confirmed. Contact support@chromatic.bot before starting another verification.',503);
   }
  }
  let row=await liveRow(u.id);
  if(!row)return error('Complete the live age gate first.');
  if(row.state!=='ready')return error('Verification is being processed or removed. Contact support if this persists.');
  if(row.challenge_id){
   const challengeId=row.challenge_id;
   const result=await challengeKid(challengeId,config);
   if(result.status==='PENDING')return NextResponse.json({ok:true,pending:true,message:'Live authorization pending. Complete the k-ID flow and refresh.'});
   if(result.status==='FAIL')return NextResponse.json({ok:true,pending:false,message:'Verification was not approved. Remove the saved session to retry.'});
   await db('kid_live_eligibility',{user_id:'eq.'+u.id,state:'eq.ready',challenge_id:'eq.'+challengeId},'PATCH',{session_id:result.sessionId,challenge_id:null,chat_allowed:false,memory_allowed:false,adult_verified:false});
   row=await liveRow(u.id);
   if(!row||row.state!=='ready'||row.session_id!==result.sessionId)return error('Verification changed. Reload.');
  }
  if(!row.session_id)return error('No confirmed live session.');
  const sessionId=row.session_id;
  const checkedAt=new Date().toISOString();
  const result={...await readKidSession(sessionId,config),checkedAt};
  await db('kid_live_eligibility',{user_id:'eq.'+u.id,state:'eq.ready',session_id:'eq.'+sessionId,checked_at:'lte.'+result.checkedAt},'PATCH',{chat_allowed:result.chat,memory_allowed:result.memory,adult_verified:result.adult,checked_at:result.checkedAt});
  const current=await liveRow(u.id);
  if(!current||current.state!=='ready'||current.session_id!==sessionId||Date.parse(current.checked_at)!==Date.parse(result.checkedAt))return error('Verification changed. Refresh.');
  return NextResponse.json({ok:true,sessionId,adult:result.adult,chat:result.chat,memory:result.memory,checkedAt:result.checkedAt,chatState:result.chatState,memoryState:result.memoryState,message:'Live session confirmed. The updated beta bot rechecks eligibility before inference.'});
 }catch{
  // Do not expose provider errors or identifiers. Invalidate cached grants on failure.
  await db('kid_live_eligibility',{user_id:'eq.'+u.id,state:'eq.ready'},'PATCH',{chat_allowed:false,memory_allowed:false,adult_verified:false,checked_at:new Date().toISOString()}).catch(()=>{});
  return error('Live verification could not be confirmed. Refresh or contact support@chromatic.bot.',503);
 }
}
