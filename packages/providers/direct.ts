import {openai,ProviderError,type ChatMessage,type InferenceResult} from './index.ts';
import {models,validModel,validateCredential,type ProviderId,type ProviderCredential} from './catalog.ts';
function headers(p:ProviderId,c:ProviderCredential):Record<string,string>{
 if(p==='openai')return {Authorization:'Bearer '+c.apiKey};
 if(p==='gemini')return {'x-goog-api-key':c.apiKey};
 return {'x-api-key':c.apiKey,'anthropic-version':'2023-06-01',...(c.workspaceId?{'anthropic-workspace-id':c.workspaceId}:{})};
}
async function request(p:ProviderId,c:ProviderCredential,url:string,body?:unknown):Promise<unknown>{
 let r:Response;
 try{r=await fetch(url,{method:body===undefined?'GET':'POST',headers:{...headers(p,c),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(body===undefined?10000:30000)});}catch(e){throw new ProviderError(e instanceof Error&&['TimeoutError','AbortError'].includes(e.name)?'timeout':'provider');}
 if(!r.ok)throw new ProviderError(r.status===401||r.status===403?'key':r.status===402?'balance':r.status===429?'throttle':r.status===404?'model':'provider');
 try{return await r.json();}catch{throw new ProviderError('usage');}
}
function count(n:unknown):number{if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0||n>1000000)throw new ProviderError('usage');return n;}
function result(answer:string,inputTokens:number,outputTokens:number):InferenceResult{
 if(!answer.trim()||inputTokens>1000000||outputTokens>1000000)throw new ProviderError('usage');
 return {answer:answer.slice(0,8000),inputTokens,outputTokens};
}
export async function inferDirect(p:ProviderId,cred:ProviderCredential,model:string,prompt:string,instructions:string,maxTokens:number,history:ChatMessage[]=[]):Promise<InferenceResult>{
 if(!validModel(p,model)||!Number.isInteger(maxTokens)||maxTokens<1||maxTokens>1024)throw new ProviderError('model');
 const c=validateCredential(p,cred);
 if(p==='openai')return openai.infer(c.apiKey,model,prompt,instructions,maxTokens,history);
 const messages=[...history,{role:'user',content:prompt}];
 if(p==='anthropic'){
  const d=await request(p,c,'https://api.anthropic.com/v1/messages',{model,max_tokens:maxTokens,system:instructions,messages}) as {content?:{type?:string;text?:string}[];usage?:{input_tokens?:number;output_tokens?:number;cache_creation_input_tokens?:number;cache_read_input_tokens?:number}};
  const u=d.usage;
  return result((d.content??[]).filter(v=>v.type==='text'&&typeof v.text==='string').map(v=>v.text).join(''),count(u?.input_tokens)+count(u?.cache_creation_input_tokens??0)+count(u?.cache_read_input_tokens??0),count(u?.output_tokens));
 }
 const d=await request(p,c,'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{...(instructions?{systemInstruction:{parts:[{text:instructions}]}}:{}),contents:messages.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:maxTokens,thinkingConfig:{thinkingLevel:model==='gemini-3.5-flash-lite'?'MINIMAL':'LOW'}}}) as {candidates?:{content?:{parts?:{text?:string;thought?:boolean}[]}}[];usageMetadata?:{promptTokenCount?:number;candidatesTokenCount?:number;thoughtsTokenCount?:number;totalTokenCount?:number}};
 const u=d.usageMetadata;const input=count(u?.promptTokenCount);const output=count(u?.candidatesTokenCount??0)+count(u?.thoughtsTokenCount??0);
 return result((d.candidates?.[0]?.content?.parts??[]).filter(x=>!x.thought&&typeof x.text==='string').map(x=>x.text).join(''),input,Math.max(output,count(u?.totalTokenCount??input+output)-input));
}
// Discovery is deliberately intersected with the audited model catalog.
export async function discoverModels(p:ProviderId,c:ProviderCredential):Promise<string[]>{
 validateCredential(p,c);const ids=new Set<string>();let cursor='';
 for(let page=0;page<5;page++){
  const url=p==='openai'?'https://api.openai.com/v1/models':p==='anthropic'?'https://api.anthropic.com/v1/models?limit=100'+(cursor?'&after_id='+encodeURIComponent(cursor):''):'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100'+(cursor?'&pageToken='+encodeURIComponent(cursor):'');
  const data=await request(p,c,url) as {data?:{id:string}[];has_more?:boolean;last_id?:string;models?:{name:string;supportedGenerationMethods?:string[]}[];nextPageToken?:string};
  for(const x of data.data??[])ids.add(x.id);
  for(const x of data.models??[])if(x.supportedGenerationMethods?.includes('generateContent'))ids.add(x.name.replace(/^models\//,''));
  const next=p==='anthropic'&&data.has_more?data.last_id:p==='gemini'?data.nextPageToken:undefined;if(!next||next===cursor)break;cursor=next;
 }
 return models[p].filter(m=>ids.has(m));
}
