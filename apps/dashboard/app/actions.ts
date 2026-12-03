'use server';
import {authorize,channels,credential,db,me,logout,roles,rpc,memberships,readCredential} from '../lib/server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {integerField} from '../../../packages/rate-limits/index';
import {isProvider,validModel,validateCredential,type ProviderId} from '../../../packages/providers/catalog';
import {discoverModels} from '../../../packages/providers/direct';
function provider(f:FormData):ProviderId{const p=f.get('provider')??'openai';if(!isProvider(p))throw new Error('Invalid provider');return p;}
function funding(v:FormDataEntryValue|null){if(v!=='personal'&&v!=='guild')throw new Error('Invalid funding');return v;}
export async function signout(){await logout().catch(()=>{});redirect('/');}
export async function personal(f:FormData){
 const u=await me();
 if(f.get('action')!=='settings')throw new Error('Invalid action');
 const preferred=funding(f.get('funding'));
 await db('user_settings',{on_conflict:'user_id'},'POST',{user_id:u.id,preferred_funding:preferred});
 const rows=await db<{preferred_funding:string|null}[]>('user_settings',{user_id:'eq.'+u.id,select:'preferred_funding'});
 if(rows.length!==1||rows[0].preferred_funding!==preferred)throw new Error('Preference save not confirmed');
 revalidatePath('/');
}
export async function savePersonalPreference(_prev:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 try{await personal(f);return {ok:true,message:'Preference saved.'};}catch{return {ok:false,message:'Unable to confirm the preference was saved. Retry or refresh to check the saved value.'};}
}
export async function server(f:FormData){const id=String(f.get('guild')??'');const action=f.get('action');if(action==='settings'){const [p,model]=String(f.get('model')??'').split(':');const prefix=String(f.get('prefix')??'');const allowedModels=f.getAll('allowed_model').map(String);if(!isProvider(p)||!validModel(p,model)||allowedModels.some(x=>{const [p,m]=x.split(':');return !validModel(p,m)||x!==p+':'+m;})||!prefix.trim()||prefix.length>32)throw new Error('Invalid settings');const ids=f.getAll('channel').map(String);const valid=await channels(id);if(ids.some(x=>!valid.some(c=>c.id===x)))throw new Error('Invalid channel');const mode=String(f.get('allowed_funding')??'');const instructions=String(f.get('instructions')??'');if(!['both','personal','guild'].includes(mode)||Buffer.byteLength(instructions,'utf8')>4096)throw new Error('Invalid memory or funding configuration');const defaultFunding=funding(f.get('funding'));if(mode!=='both'&&mode!==defaultFunding)throw new Error('Default funding is not permitted');const submitted={model,provider:p,allowed_models:allowedModels,prefix,allowed_funding:mode,memory_enabled:f.get('memory_enabled')==='on',system_instructions:instructions,context_limit:integerField(f.get('context_limit'),256,8192),enabled:f.get('enabled')==='on',allowed_channels:ids,funding_source:funding(f.get('funding')),input_limit:integerField(f.get('input_limit'),256,8192),output_limit:integerField(f.get('output_limit'),1,1024),cooldown_seconds:integerField(f.get('cooldown_seconds'),2,300),user_rpm:integerField(f.get('user_rpm'),1,30),guild_rpm:integerField(f.get('guild_rpm'),1,120),guild_concurrency:integerField(f.get('guild_concurrency'),1,8),user_daily_tokens:integerField(f.get('user_daily_tokens'),1024,200000),guild_daily_tokens:integerField(f.get('guild_daily_tokens'),1024,1000000)};
 const ok=await rpc<boolean>('m6_settings',{p_guild:id,p_settings:submitted});
 if(!ok)throw new Error('Settings save not confirmed');
 const saved=await db<Record<string,unknown>[]>('guild_settings',{guild_id:'eq.'+id,select:Object.keys(submitted).join(',')});
 if(saved.length!==1||Object.entries(submitted).some(([name,value])=>JSON.stringify(saved[0][name])!==JSON.stringify(value)))throw new Error('Settings save not confirmed');
 }else if(action==='clear_memory'){await authorize(id);if(!await rpc<boolean>('m5_clear_guild',{p_guild:id}))throw new Error('Memory clear failed');}else if(action==='role'){const role=String(f.get('role')??''),mode=f.get('mode');if(!/^\d{1,20}$/.test(role)||!(await roles(id)).some(r=>r.id===role))throw new Error('Invalid role');if(mode==='none')await db('role_policies',{guild_id:'eq.'+id,role_id:'eq.'+role},'DELETE');else{if(mode!=='allow'&&mode!=='deny')throw new Error('Invalid role policy');const raw=f.get('role_rpm');const rpm=raw===''?null:integerField(raw,1,120);await db('guild_settings',{on_conflict:'guild_id'},'POST',{guild_id:id});await db('role_policies',{on_conflict:'guild_id,role_id'},'POST',{guild_id:id,role_id:role,allowed:mode==='allow',requests_per_minute:mode==='allow'?rpm:null});}}else throw new Error('Invalid action');revalidatePath('/');}

export async function saveMemory(_previous:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 const mode=f.get('mode'),guild=String(f.get('guild')??'');
 if(mode!=='on'&&mode!=='off'&&mode!=='clear')return {ok:false,message:'Invalid memory action.'};
 if((guild&&!/^\d{1,20}$/.test(guild))||(!guild&&mode!=='clear'))return {ok:false,message:'Select a server first.'};
 try{
  const u=await me();
  if(mode==='on'&&!(await memberships()).some(g=>g.id===guild))return {ok:false,message:'You must be a member of this server to opt in.'};
  const ok=await rpc<boolean>('m5_memory',{p_user:u.id,p_guild:guild||null,p_channel:null,p_action:mode});
  if(!ok)return {ok:false,message:'Memory is disabled or unavailable on this server. Ask an administrator to enable “Allow members to opt in to memory” in Manage servers and save server settings, then try again.'};
  revalidatePath('/');
  return {ok:true,message:mode==='on'?'Memory enabled for this server.':mode==='off'?'Memory disabled and your server history deleted.':guild?'Your memory for this server was cleared.':'Your memory across all servers was cleared.'};
 }catch{
  return {ok:false,message:'Could not update memory. Check your Discord session and try again.'};
 }
}

export async function providerAction(_prev:{ok:boolean;message:string;models?:string[]},f:FormData):Promise<{ok:boolean;message:string;models?:string[]}>{
 try{
  const u=await me(),p=provider(f),guild=String(f.get('guild')??''),mode=f.get('mode');
  if(guild)await authorize(guild);
  const scope=guild?'guild':'user',id=guild||u.id;
  if(mode==='save'){
   const c=validateCredential(p,{apiKey:String(f.get('key')??''),workspaceId:String(f.get('workspace')??'')});
   // Verify against the fixed official endpoint before storing a new credential.
   const available=await discoverModels(p,c);
   if(!available.length)return {ok:false,message:'No supported chat models found for this key.'};
   // Recheck permission/session after external discovery, before writing credentials.
   const current=await me();if(current.id!==u.id)throw new Error('Identity changed');if(guild)await authorize(guild);
   await db(guild?'guild_settings':'user_settings',{on_conflict:guild?'guild_id':'user_id'},'POST',guild?{guild_id:id}:{user_id:id});
   await credential(scope,id,c.apiKey,p,c.workspaceId);revalidatePath('/');
   return {ok:true,message:'Credential verified and saved.',models:available};
  }
  if(mode==='discover'){const available=await discoverModels(p,await readCredential(scope,id,p));return {ok:true,message:available.length?'Supported models returned by the provider.':'No supported models found.',models:available};}
  if(mode==='delete'){await credential(scope,id,null,p);revalidatePath('/');return {ok:true,message:'Credential deleted.'};}
  return {ok:false,message:'Invalid provider action.'};
 }catch{return {ok:false,message:'Provider operation failed. Verify your key, workspace, permissions and provider availability.'};}
}
export async function deleteAccount(_prev:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 if(f.get('confirm')!=='DELETE')return {ok:false,message:'Type DELETE to confirm.'};
 try{const u=await me();await rpc('m6_delete_account',{p_user:u.id});}catch{return {ok:false,message:'Unable to delete account data.'};}
 await logout().catch(()=>{});redirect('/');
}
export async function saveServerSettings(_prev:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 try{if(f.get('action')!=='settings')throw new Error('Invalid action');await server(f);return {ok:true,message:'Server settings saved.'};}catch{return {ok:false,message:'Unable to confirm settings were saved. Check that default funding is permitted, model and limits are valid, and server access is current. Retry or refresh to check saved values.'};}
}

export async function clearGuildMemory(_prev:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 try{
  const guild=String(f.get('guild')??'');await authorize(guild);
  if(!await rpc<boolean>('m5_clear_guild',{p_guild:guild}))throw new Error('Memory clear failed');
  revalidatePath('/');
  return {ok:true,message:'Saved conversation history for this server was cleared. System instructions and memory preferences were not changed.'};
 }catch{return {ok:false,message:'Unable to clear server conversation memory.'};}
}

// Reset only the saved instruction field; never resubmit stale server settings or change memory.
export async function clearGuildInstructions(_prev:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 try{
  const guild=String(f.get('guild')??'');await authorize(guild);
  // Scope the write to the authorized guild and the instruction column only.
  await db('guild_settings',{guild_id:'eq.'+guild},'PATCH',{system_instructions:''});
  const saved=await db<{system_instructions:string}[]>('guild_settings',{guild_id:'eq.'+guild,select:'system_instructions'});
  if(saved.length!==1||saved[0].system_instructions!=='')throw new Error('Instruction reset not confirmed');
  revalidatePath('/');
  return {ok:true,message:'Saved system instructions cleared. Conversation memory and other settings were not changed.'};
 }catch{return {ok:false,message:'Unable to confirm system instructions were cleared. Refresh and try again.'};}
}
