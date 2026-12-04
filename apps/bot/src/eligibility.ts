import type {Database} from './db.ts';
import {accessFor,getLiveEligibility,EligibilityDenied,type LiveAccess,type LiveReference} from '../../../packages/moderation/live-eligibility.ts';
export async function liveAccess(db:Database,user:string,adultCommand=false):Promise<LiveAccess>{
 const rows=await db.rows<LiveReference>('kid_live_eligibility',{user_id:user},{select:'state,session_id,challenge_id',quiet:true});
 if(rows.length>1)throw new EligibilityDenied('unavailable');
 const row=rows[0]??null;
 if(!row||row.state!=='ready'||!row.session_id||row.challenge_id!==null)return accessFor(row,null,adultCommand);
 const started=new Date().toISOString();
 let result;
 try{result=await getLiveEligibility(row.session_id);}catch(error){
  // Invalidate on failures, without replacing a newer session or newer check.
  await db.rpc<boolean>('m610_sync',{p_user:user,p_session:row.session_id,p_checked:started,p_chat:false,p_memory:false,p_adult:false}).catch(()=>{});
  throw error;
 }
 if(!await db.rpc<boolean>('m610_sync',{p_user:user,p_session:row.session_id,p_checked:started,p_chat:result.chat,p_memory:result.memory,p_adult:result.adult}))throw new EligibilityDenied('changed');
 return accessFor(row,result,adultCommand);
}
export function eligibilityMessage(error:unknown){
 if(!(error instanceof EligibilityDenied))return 'Age and permission checks are temporarily unavailable. Try again later.';
 return {pending:'Your live age or permission check is pending. Use /verify or contact support.',chat_disabled:'AI Chat is not currently permitted by k-ID. Use /verify to manage permissions.',unavailable:'Live age and permission checks are unavailable. Try again later.',adult_required:'This command requires verified adult eligibility and AI Chat permission. Use /verify.',changed:'Your age or permission status changed during this request. Retry after checking /verify.'}[error.reason];
}
