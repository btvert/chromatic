import {integerField} from '../../../packages/rate-limits/index.ts';

export const limits=[
 ['input_limit','Input budget (bytes + overhead)',256,8192,4096,'Maximum conservative input budget, including UTF-8 bytes for instructions, the prompt, saved history and framing overhead.'],
 ['output_limit','Output tokens',1,1024,1024,'Maximum generated output tokens per request; providers may return fewer.'],
 ['response_char_limit','Maximum response length (characters)',2000,10000,2000,'Total delivered characters including the provider footer and any shortening notice. Discord messages remain limited to 2,000 characters each. Output token and context limits still apply.'],
 ['cooldown_seconds','Cooldown seconds',2,300,10,'Minimum time between a member’s requests in this server. Failed attempts may count.'],
 ['user_rpm','Requests/minute per member',1,30,6,'Maximum attempts per member in a rolling minute, subject to stricter role and service limits.'],
 ['guild_rpm','Requests/minute per server',1,120,30,'Maximum attempts across this server in a rolling minute.'],
 ['guild_concurrency','Concurrent server requests',1,8,2,'Maximum active requests in this server at the same time; global safety limits also apply.'],
 ['user_daily_tokens','24-hour member token budget',1024,200000,50000,'Rolling 24-hour quota per member in this server. Includes reserved and accounted usage, not a provider invoice.'],
 ['guild_daily_tokens','24-hour server token budget',1024,1000000,250000,'Rolling 24-hour quota across the server. Includes reserved and accounted usage, not a provider invoice.']
] as const;

export class SettingsValidationError extends Error{}
export function fundingConflict(mode:unknown,payer:unknown):string|null{
 if(mode!=='both'&&mode!=='personal'&&mode!=='guild')return 'Select a valid allowed funding setting.';
 if(payer!=='personal'&&payer!=='guild')return 'Select a valid default funding source.';
 return mode!=='both'&&mode!==payer?'Default funding must be permitted by your allowed funding setting.':null;
}
export function settingsConflict(enabled:boolean,channels:readonly string[],mode:unknown,payer:unknown):string|null{
 if(enabled&&!channels.length)return 'Select at least one permitted channel before enabling Chromatic, or disable the bot.';
 return fundingConflict(mode,payer);
}
export function validateSettingsChoices(enabled:boolean,channels:readonly string[],mode:unknown,payer:unknown){
 const message=settingsConflict(enabled,channels,mode,payer);
 if(message)throw new SettingsValidationError(message);
}
export function namedInteger(value:unknown,min:number,max:number,label:string):number{
 try{return integerField(value,min,max);}
 catch{throw new SettingsValidationError(label+' must be a whole number from '+min.toLocaleString('en-US')+' to '+max.toLocaleString('en-US')+'.');}
}
