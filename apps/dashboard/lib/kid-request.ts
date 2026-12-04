// The test endpoint accepts one action only, never a client-supplied session ID.
export type KidAction={claimToken:string}|{refresh:true}|{reset:true};
export function parseKidAction(raw:unknown):KidAction|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==1)return null;
 const value=raw as Record<string,unknown>;
 if(typeof value.claimToken==='string'&&value.claimToken.length>=16&&value.claimToken.length<=2048)return {claimToken:value.claimToken};
 if(value.refresh===true)return {refresh:true};
 if(value.reset===true)return {reset:true};
 return null;
}
export type KidReference={session_id:string|null;challenge_id:string|null};
export function sameKidReference(a:KidReference|undefined,b:KidReference):boolean{
 return !!a&&a.session_id===b.session_id&&a.challenge_id===b.challenge_id;
}
