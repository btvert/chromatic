export type InferenceResult={answer:string;inputTokens:number;outputTokens:number};
export interface Provider { infer(key:string,model:string,prompt:string,instructions:string,maxTokens:number):Promise<InferenceResult> }
export const openai:Provider={async infer(key,model,prompt,instructions,maxTokens){
 const started=Date.now();
 console.info('OpenAI request started');
 const response=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,messages:[{role:'system',content:instructions},{role:'user',content:prompt}],max_completion_tokens:maxTokens}),signal:AbortSignal.timeout(30000)});
 console.info('OpenAI HTTP response', {status:response.status,durationMs:Date.now()-started});
 if(!response.ok){
 const body=await response.json().catch(()=>null) as {error?:{code?:unknown}}|null;
 const code=body?.error?.code;
 const known=['invalid_api_key','insufficient_quota','rate_limit_exceeded','model_not_found','context_length_exceeded','invalid_request_error','unsupported_parameter','billing_hard_limit_reached'];
 console.error('OpenAI request rejected',{status:response.status,code:typeof code==='string'&&known.includes(code)?code:'other'});
 throw new Error('Provider request failed');
 }
 const data=await response.json() as {choices?:{message?:{content?:string}}[];usage?:{prompt_tokens?:number;completion_tokens?:number}};
 const answer=data.choices?.[0]?.message?.content;
 if(typeof answer!=='string'||!answer.trim())throw new Error('Empty provider response');
 console.info('OpenAI response parsed',{durationMs:Date.now()-started});
 const inputTokens=data.usage?.prompt_tokens,outputTokens=data.usage?.completion_tokens;
 if(typeof inputTokens!=='number'||typeof outputTokens!=='number'||!Number.isSafeInteger(inputTokens)||!Number.isSafeInteger(outputTokens)||inputTokens<0||outputTokens<0)throw new Error('Invalid provider usage');
 return {answer:answer.slice(0,8000),inputTokens,outputTokens};
}};
