export type RuntimeMode='preview'|'beta'|'public';
export function parseMode(value:string|undefined):RuntimeMode{if(value===undefined||value==='preview')return 'preview';if(value==='beta'||value==='public')return value;throw new Error('Invalid runtime mode');}
export function modeAllows(mode:RuntimeMode,guild:string,user:string,testGuild:string,tester:string,betaGuilds:string[]):boolean{return mode==='public'||(mode==='beta'?betaGuilds.includes(guild):guild===testGuild&&user===tester);}
