export const DISCORD_MESSAGE_LIMIT=2000;
export const DEFAULT_RESPONSE_LIMIT=2000;
export const MAX_RESPONSE_LIMIT=10000;
export function responseLimit(value:unknown):number{
 return typeof value==='number'&&Number.isInteger(value)&&value>=DEFAULT_RESPONSE_LIMIT&&value<=MAX_RESPONSE_LIMIT?value:DEFAULT_RESPONSE_LIMIT;
}
function cut(s:string,n:number):number{
 let end=Math.max(0,Math.min(n,s.length));
 if(end>0&&end<s.length&&/[\uD800-\uDBFF]/.test(s[end-1])&&/[\uDC00-\uDFFF]/.test(s[end]))end--;
 return end;
}
function boundary(s:string,end:number,min:number):number{
 const prefix=s.slice(0,end);
 for(const marker of ['\n\n','\n',' ']){const at=prefix.lastIndexOf(marker);if(at>=min)return at+marker.length;}
 return end;
}
export function chunks(s:string):string[]{
 const out:string[]=[];let rest=s;
 while(rest.length>DISCORD_MESSAGE_LIMIT){
  const end=cut(rest,DISCORD_MESSAGE_LIMIT);
  const minimum=Math.max(Math.floor(end*.7),rest.length-(Math.ceil(rest.length/DISCORD_MESSAGE_LIMIT)-1)*DISCORD_MESSAGE_LIMIT-1);
  const split=boundary(rest,end,minimum);out.push(rest.slice(0,split));rest=rest.slice(split);
 }
 if(rest)out.push(rest);return out;
}
const notice='\n\n[Response shortened to the server limit.]';
export function formatResponse(answer:string,footer:string,limit:unknown){
 const max=responseLimit(limit);
 if(footer.length+notice.length>=max)throw Error('Invalid response footer');
 const available=max-footer.length;
 if(answer.length<=available)return {body:answer,text:answer+footer,truncated:false};
 const end=cut(answer,available-notice.length-4);
 let body=answer.slice(0,boundary(answer,end,Math.floor(end*.75))).trimEnd();
 if((body.match(/^\s*\x60\x60\x60/gm)?.length??0)%2===1)body+='\n\x60\x60\x60';
 body+=notice;
 if(body.length+footer.length>max)throw Error('Response length invariant');
 return {body,text:body+footer,truncated:true};
}
