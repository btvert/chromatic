export function chunks(s:string):string[]{const out:string[]=[];let part='';for(const ch of s){if(part.length+ch.length>1900){out.push(part);part='';}part+=ch;}if(part)out.push(part);return out;}
export function allowed(roles:string[],policies:{role_id:string;allowed:boolean}[]):boolean{const matches=policies.filter(p=>roles.includes(p.role_id));return matches.some(p=>p.allowed)&&!matches.some(p=>!p.allowed);}
export function funding(explicit:string|null,preferred:string|null,defaultSource:string|null):'personal'|'guild'{const value=explicit??preferred??defaultSource;if(value!=='personal'&&value!=='guild')throw new Error('Choose funding');return value;}

// Conservative accidental-credential guard, not a general content moderation classifier.
export function containsLikelyKey(s:string):boolean{return /(?:\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}|\bAIza[A-Za-z0-9_-]{35})/.test(s);}
