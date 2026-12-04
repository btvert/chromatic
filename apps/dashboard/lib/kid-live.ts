import {db,rpc} from './server';
import {kidConfig,challengeKid,deleteKidSession} from './kid';
export type LiveRow={user_id:string;state:'claiming'|'ready'|'deleting';session_id:string|null;challenge_id:string|null;claim_nonce:string|null;adult_verified:boolean;chat_allowed:boolean;memory_allowed:boolean;checked_at:string};
export async function liveRow(user:string){
 const rows=await db<LiveRow[]>('kid_live_eligibility',{user_id:'eq.'+user,select:'user_id,state,session_id,challenge_id,claim_nonce,adult_verified,chat_allowed,memory_allowed,checked_at'});
 if(rows.length>1)throw Error('Duplicate eligibility');
 return rows[0]??null;
}
// Disable all local eligibility before contacting the provider. A failed remote deletion
// retains the reference for retry. Never delete the only reference to an unresolved challenge.
export async function removeLiveVerification(user:string,accountDeletion=false){
 const locked=await rpc<boolean>('m69_begin_delete',{p_user:user});
 if(!locked)throw Error('Verification is being claimed');
 const row=await liveRow(user);
 if(!row||row.state!=='deleting')throw Error('Deletion not reserved');
 if(row.session_id||row.challenge_id){
  const config=kidConfig(process.env,'live');
  if(!config)throw Error('Live deletion configuration unavailable');
  let id=row.session_id;
  if(row.challenge_id){
   const status=await challengeKid(row.challenge_id,config);
   if(status.status==='PENDING')throw Error('Pending challenge requires completion or support');
   if(status.status==='PASS'){
    id=status.sessionId;
    // Persist the resolved reference before trying deletion.
    await db('kid_live_eligibility',{user_id:'eq.'+user,state:'eq.deleting',challenge_id:'eq.'+row.challenge_id},'PATCH',{session_id:id,challenge_id:null});
   }
  }
  if(id)await deleteKidSession(id,config);
 }
 // Keep a deletion sentinel during account cleanup; the account RPC removes it atomically.
 if(accountDeletion)await db('kid_live_eligibility',{user_id:'eq.'+user,state:'eq.deleting'},'PATCH',{session_id:null,challenge_id:null});
 else await db('kid_live_eligibility',{user_id:'eq.'+user,state:'eq.deleting'},'DELETE');
}
