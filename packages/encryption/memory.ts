import {seal,open,type Envelope} from './index.ts';
import type {ChatMessage} from '../providers/index.ts';
export type Scope={guild:string;channel:string;user:string;funding:'personal'|'guild';provider?:string};
export type StoredTurn={request_id:string;envelope:Envelope;byte_budget:number};
const aad=(s:Scope,id:string)=>JSON.stringify(['chromatic-memory-v1',s.guild,s.channel,s.user,s.funding,id,...(s.provider&&s.provider!=='openai'?[s.provider]:[])]);
export function turnBudget(prompt:string,answer:string){return Buffer.byteLength(prompt,'utf8')+Buffer.byteLength(answer,'utf8')+128;}
export function packTurn(s:Scope,id:string,prompt:string,answer:string,key:Buffer){
 const bytes=turnBudget(prompt,answer);if(bytes>12352)return null;
 return {envelope:seal(JSON.stringify([prompt,answer]),key,aad(s,id)),bytes};
}
export function unpackHistory(s:Scope,turns:StoredTurn[],key:Buffer):ChatMessage[]{
 if(turns.length>5)throw new Error('Invalid history');
 return turns.flatMap(turn=>{
 const value:unknown=JSON.parse(open(turn.envelope,key,aad(s,turn.request_id)));
 if(!Array.isArray(value)||value.length!==2||typeof value[0]!=='string'||typeof value[1]!=='string'||turnBudget(value[0],value[1])!==turn.byte_budget)throw new Error('Invalid history');
 return [{role:'user' as const,content:value[0]},{role:'assistant' as const,content:value[1]}];
 });
}
