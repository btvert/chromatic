// Process-local availability only, not a transcript or a user's moderation history.
let latest:{available:boolean;at:number}|undefined;
export function noteSafetyAvailability(available:boolean){latest={available,at:Date.now()};}
export function safetyHealth(now=Date.now()){
 if(!process.env.CHROMATIC_MODERATION_API_KEY?.startsWith('sk-'))return 'Operator key not configured';
 if(!latest||now-latest.at>300000)return 'Configured; no recent runtime check';
 return latest.available?'Recent runtime check completed':'Recent runtime check unavailable';
}
const publicQuotaMessages=new Set(['Please wait for your cooldown to finish.','Your request rate limit has been reached.','A role request rate limit has been reached.','The server or service request limit has been reached.','An active request already occupies the available capacity.','The configured token budget has been reached.']);
export function prefixFailure(message:string){return publicQuotaMessages.has(message)?message:'Request unavailable. Use /ask for private diagnostic details.';}
