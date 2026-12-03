import {isProvider,validModel,providerNames,type ProviderId} from '../../../packages/providers/catalog.ts';

export type Funding='personal'|'guild';
export type Suggestion={name:string;value:string};
export type SuggestionSettings={enabled:boolean;allowed_channels:string[];allowed_funding:string;provider:string;model:string|null;allowed_models:string[]};
export type SuggestionRole={role_id:string;allowed:boolean};
export const DEFAULT_MODEL='default';

// This is a presentation filter, never the authoritative admission decision.
export function fundingPermitted(policy:string,value:unknown):value is Funding{
 return (value==='personal'||value==='guild')&&(policy==='both'||policy===value);
}
export function maySuggest(s:SuggestionSettings|undefined,channel:string,roles:readonly string[],policies:readonly SuggestionRole[],serviceEnabled:boolean):s is SuggestionSettings{
 if(!serviceEnabled||!s?.enabled||!s.model||!s.allowed_channels.includes(channel))return false;
 const matching=policies.filter(p=>roles.includes(p.role_id));
 return matching.some(p=>p.allowed===true)&&!matching.some(p=>p.allowed!==true);
}
function filtered(choices:Suggestion[],query:string):Suggestion[]{
 const q=query.trim().toLowerCase();
 return choices.filter(c=>!q||c.name.toLowerCase().includes(q)||c.value.toLowerCase().includes(q)).slice(0,25);
}
export function fundingSuggestions(policy:string,query:string):Suggestion[]{
 const choices:Suggestion[]=[{name:'Personal',value:'personal'},{name:'Server',value:'guild'}];
 return filtered(choices.filter(c=>fundingPermitted(policy,c.value)),query);
}
export function modelSuggestions(s:SuggestionSettings,query:string,selectedFunding:string|null,configuredProviders?:ReadonlySet<string>):Suggestion[]{
 if(!fundingSuggestions(s.allowed_funding,'').length)return [];
 if(selectedFunding!==null&&(!fundingPermitted(s.allowed_funding,selectedFunding)||!configuredProviders))return [];
 const compatible=(p:ProviderId)=>selectedFunding===null||configuredProviders!.has(p);
 const choices:Suggestion[]=[];
 const defaultPair=s.provider+':'+s.model;
 if(isProvider(s.provider)&&validModel(s.provider,s.model)&&compatible(s.provider)){
  choices.push({name:'Server default · '+providerNames[s.provider]+' / '+s.model,value:DEFAULT_MODEL});
 }
 for(const pair of new Set(s.allowed_models)){
  const [provider,model]=pair.split(':');
  if(pair!==provider+':'+model||!isProvider(provider)||!validModel(provider,model)||!compatible(provider))continue;
  // Retain the explicit model ID when explicitly allowed, even if currently default.
  // Unlike the default alias, this choice stays pinned to that model at admission.
  choices.push({name:providerNames[provider]+' / '+model,value:pair});
 }
 return filtered(choices,query);
}
// The reserved alias explicitly means the server default AT EXECUTION TIME.
// All other input, including arbitrary typed model IDs, goes unchanged to m6_reserve.
export function admissionModel(value:string|null):string|null{
 return value===DEFAULT_MODEL?null:value;
}
