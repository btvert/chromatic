export interface Provider { infer(key:string,model:string,prompt:string,instructions:string,maxTokens:number):Promise<string> }
export const openai:Provider={async infer(key,model,prompt,instructions,maxTokens){
 const response=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,messages:[{role:'system',content:instructions},{role:'user',content:prompt}],max_completion_tokens:maxTokens}),signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw new Error('Provider request failed');
 const data=await response.json() as {choices?:{message?:{content?:string}}[]};
 const answer=data.choices?.[0]?.message?.content;
 if(typeof answer!=='string'||!answer.trim())throw new Error('Empty provider response');
 return answer.slice(0,8000);
}};
