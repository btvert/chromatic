import type {Visibility} from '../../../packages/moderation/age.ts';
import type {SafetyDecision} from '../../../packages/moderation/context.ts';
export type Audience=SafetyDecision['audience'];
export function responseAudience(input:SafetyDecision,output:SafetyDecision):Audience{
 if(input.audience==='none'||output.audience==='none')return 'none';
 return input.audience==='adult'||output.audience==='adult'?'adult':'general';
}
export type RoutedAnswer={audience:Audience;private:boolean};
export function publicResponseAllowed(answer:RoutedAnswer,mode:Visibility,explicit:boolean|null){
 return answer.audience==='general'&&!answer.private&&mode!=='private-only'&&(mode!=='private'||explicit===false);
}
export type SlashDelivery={
 mode:()=>Promise<Visibility>;
 recheck:()=>Promise<void>;
 privateFirst:(part:string)=>Promise<unknown>;
 privateNext:(part:string)=>Promise<unknown>;
 publicSend:(part:string)=>Promise<unknown>;
 clearDeferred:()=>Promise<unknown>;
 cleanupFailure:(error:unknown)=>void;
};
export class DeliveryWithheld extends Error{}
export async function deliverSlashResponse(answer:RoutedAnswer,parts:readonly string[],explicit:boolean|null,io:SlashDelivery){
 // Only an upstream-authorized private result may carry adult-only content. Never
 // promote a withheld or incorrectly routed adult result to a public channel.
 if(answer.audience==='none'||answer.audience==='adult'&&!answer.private||!parts.length)throw new DeliveryWithheld();
 const mode=await io.mode();
 if(!publicResponseAllowed(answer,mode,explicit)){
  for(const [index,part] of parts.entries()){
   await io.recheck();
   if(index===0)await io.privateFirst(part);else await io.privateNext(part);
  }
  return;
 }
 for(const part of parts){
  await io.recheck();
  if(!publicResponseAllowed(answer,await io.mode(),explicit))throw new DeliveryWithheld();
  await io.publicSend(part);
 }
 // Discord requires a timely acknowledgement, but not a second success message.
 // Cleanup failure is operational only: never resend already delivered content.
 try{await io.clearDeferred();}catch(error){io.cleanupFailure(error);}
}
