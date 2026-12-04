import {NextRequest,NextResponse} from 'next/server';
import {me,origin,db} from '../../../../lib/server';
import {kidConfig,claimKid} from '../../../../lib/kid';
export async function POST(req:NextRequest){
 if(req.headers.get('origin')!==origin()||!req.headers.get('content-type')?.startsWith('application/json'))return NextResponse.json({ok:false},{status:403});
 const u=await me().catch(()=>null);if(!u)return NextResponse.json({ok:false},{status:401});
 const config=kidConfig();if(!config)return NextResponse.json({ok:false,message:'Test verification is unavailable.'},{status:503});
 try{
  const body=await req.text();if(body.length>4096)return NextResponse.json({ok:false},{status:413});
  const value=JSON.parse(body) as {claimToken?:unknown};if(typeof value.claimToken!=='string')return NextResponse.json({ok:false},{status:400});
  const result=await claimKid(value.claimToken,config);
  if(!result)return NextResponse.json({ok:false,message:'Verification is pending or unavailable.'},{status:409});
  // Test environment only. Store no DOB, images, precise age, or raw provider response.
  await db('user_settings',{on_conflict:'user_id'},'POST',{user_id:u.id});
  await db('kid_test_eligibility',{on_conflict:'user_id'},'POST',{user_id:u.id,session_id:result.sessionId,chat_allowed:result.chat,memory_allowed:result.memory,adult_verified:result.adult,checked_at:result.checkedAt});
  return NextResponse.json({ok:true,message:'Test claim verified. Live privileges are unchanged.',adult:result.adult,chat:result.chat,memory:result.memory});
 }catch{return NextResponse.json({ok:false,message:'Verification could not be confirmed.'},{status:400});}
}
