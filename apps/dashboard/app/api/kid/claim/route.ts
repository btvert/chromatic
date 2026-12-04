import {NextRequest,NextResponse} from 'next/server';
import {me,origin,db} from '../../../../lib/server';
import {kidConfig,claimKid,kidTester,readKidSession,challengeKid} from '../../../../lib/kid';
type Reference={session_id:string|null;challenge_id:string|null};
export async function POST(req:NextRequest){
 if(req.headers.get('origin')!==origin()||!req.headers.get('content-type')?.startsWith('application/json'))return NextResponse.json({ok:false},{status:403});
 const u=await me().catch(()=>null);if(!u)return NextResponse.json({ok:false},{status:401});if(!kidTester(u.id))return NextResponse.json({ok:false},{status:403});
 const config=kidConfig();if(!config)return NextResponse.json({ok:false,message:'Test verification is unavailable.'},{status:503});
 try{
  const body=await req.text();if(body.length>4096)return NextResponse.json({ok:false},{status:413});
  const value=JSON.parse(body) as {claimToken?:unknown;refresh?:unknown};
  if(!value||typeof value!=='object'||Object.keys(value).some(k=>k!=='claimToken'&&k!=='refresh')||(value.refresh===true&&value.claimToken!==undefined))return NextResponse.json({ok:false},{status:400});
  let ref:Reference;
  const save=async(r:Reference)=>{
   await db('user_settings',{on_conflict:'user_id'},'POST',{user_id:u.id});
   await db('kid_test_eligibility',{on_conflict:'user_id'},'POST',{user_id:u.id,...r,chat_allowed:false,memory_allowed:false,adult_verified:false,checked_at:new Date().toISOString()});
  };
  if(value.refresh===true){
   const rows=await db<Reference[]>('kid_test_eligibility',{user_id:'eq.'+u.id,select:'session_id,challenge_id'});
   if(rows.length!==1)return NextResponse.json({ok:false,message:'Complete the age gate first.'},{status:409});
   ref=rows[0];
  }else{
   if(typeof value.claimToken!=='string')return NextResponse.json({ok:false},{status:400});
   const claim=await claimKid(value.claimToken,config);
   ref=claim.type==='session'?{session_id:claim.sessionId,challenge_id:null}:{session_id:null,challenge_id:claim.challengeId};
   // Persist the server-claimed reference before any follow-up API call.
   await save(ref);
  }
  if(ref.challenge_id){
   const challenge=await challengeKid(ref.challenge_id,config);
   if(challenge.status!=='PASS')return NextResponse.json({ok:true,pending:challenge.status==='PENDING',message:challenge.status==='FAIL'?'Verification was not approved. Restart the test to try again.':'Verification is pending. Complete the k-ID flow, then return or refresh.'});
   const next={session_id:challenge.sessionId,challenge_id:null};
   // Compare-and-set prevents a stale challenge refresh from replacing a newer claim.
   await db('kid_test_eligibility',{user_id:'eq.'+u.id,challenge_id:'eq.'+ref.challenge_id},'PATCH',{...next,chat_allowed:false,memory_allowed:false,adult_verified:false,checked_at:new Date().toISOString()});
   ref=next;
  }
  if(!ref.session_id)throw Error('Missing claimed session');
  const result=await readKidSession(ref.session_id,config);
  await db('kid_test_eligibility',{user_id:'eq.'+u.id,session_id:'eq.'+result.sessionId},'PATCH',{chat_allowed:result.chat,memory_allowed:result.memory,adult_verified:result.adult,checked_at:result.checkedAt});
  return NextResponse.json({ok:true,sessionId:result.sessionId,adult:result.adult,chat:result.chat,memory:result.memory,checkedAt:result.checkedAt,chatState:result.chatState,memoryState:result.memoryState,message:'Test session confirmed. Live privileges are unchanged.'});
 }catch{return NextResponse.json({ok:false,message:'Verification could not be confirmed. Refresh or restart the test.'},{status:400});}
}
