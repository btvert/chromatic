// Shared public and workspace navigation; no credentials or mutable state.
export const dashboardPath='/dashboard';
export const loginPath='/auth/login';
export const sourceUrl='https://github.com/chromatic-bots/chromatic';
export const docsUrl=sourceUrl+'/blob/main/README.md';

export function workspaceUrl(guild?:string,days?:string|number,section?:string){
 const q=new URLSearchParams();
 if(guild)q.set('guild',guild);
 if(days!==undefined)q.set('days',String(days));
 return dashboardPath+(q.size?'?'+q.toString():'')+(section?'#'+encodeURIComponent(section):'');
}

export function inviteUrl(clientId:string|undefined,guild?:string):string|null{
 if(!clientId||!/^\d{1,20}$/.test(clientId))return null;
 if(guild&&!/^\d{1,20}$/.test(guild))return null;
 const q=new URLSearchParams({client_id:clientId,scope:'bot applications.commands',permissions:'274877975552'});
 if(guild){q.set('guild_id',guild);q.set('disable_guild_select','true');}
 return 'https://discord.com/oauth2/authorize?'+q.toString();
}
