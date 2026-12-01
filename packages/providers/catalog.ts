export const models={openai:['gpt-4o-mini','gpt-4o','gpt-4.1-mini','gpt-4.1'],anthropic:['claude-sonnet-4-6','claude-haiku-4-5-20251001'],gemini:['gemini-3.8-flash','gemini-3.5-flash-lite']} as const;
export type ProviderId=keyof typeof models;
export const providerNames:Record<ProviderId,string>={openai:'OpenAI',anthropic:'Anthropic Claude',gemini:'Google Gemini'};
export const providers=Object.keys(models) as ProviderId[];
export function isProvider(p:unknown):p is ProviderId{return typeof p==='string'&&Object.hasOwn(models,p);}
export function validModel(p:unknown,m:unknown):boolean{return isProvider(p)&&typeof m==='string'&&(models[p] as readonly string[]).includes(m);}
export type ProviderCredential={apiKey:string;workspaceId?:string};
export function validateCredential(p:ProviderId,c:ProviderCredential):ProviderCredential{
 if(typeof c.apiKey!=='string'||! /^[\x21-\x7e]{10,500}$/.test(c.apiKey))throw new Error('Invalid API key');
 if(p==='openai'&&!c.apiKey.startsWith('sk-'))throw new Error('Invalid OpenAI key');
 if(c.workspaceId&&(p!=='anthropic'||!/^wrkspc_[A-Za-z0-9_-]{1,120}$/.test(c.workspaceId)))throw new Error('Invalid workspace ID');
 return {apiKey:c.apiKey,...(c.workspaceId?{workspaceId:c.workspaceId}:{})};
}
