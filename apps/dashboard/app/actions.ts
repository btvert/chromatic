'use server';
import {authorize,channels,credential,db,me,logout,roles,rpc,memberships,readCredential} from '../lib/server';
import {removeLiveVerification} from '../lib/kid-live';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {dashboardPath} from '../lib/routes';
import {limits,namedInteger,validateSettingsChoices,SettingsValidationError} from '../lib/settings-validation';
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
 revalidatePath(dashboardPath);
}
export async function savePersonalPreference(_prev:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 try{await personal(f);return {ok:true,message:'Preference saved.'};}catch{return {ok:false,message:'Unable to confirm the preference was saved. Retry or refresh to check the saved value.'};}
}
export async function server(f:FormData){
 const id=String(f.get('guild')??'');const action=f.get('action');
 if(action==='settings'){
  // Verify live administrator access before any settings write.
  const valid=await channels(id);
  const pair=String(f.get('model')??'');const [p,model]=pair.split(':');
  if(!isProvider(p)||!validModel(p,model)||pair!==p+':'+model)throw new SettingsValidationError('Select a supported default model.');
  const allowedModels=[...new Set(f.getAll('allowed_model').map(String))];
  if(allowedModels.some(x=>{const [provider,m]=x.split(':');return !validModel(provider,m)||x!==provider+':'+m;}))throw new SettingsValidationError('Select only supported optional models.');
  const prefix=String(f.get('prefix')??'');
  if(!prefix.trim()||prefix.length>32)throw new SettingsValidationError('Prefix must contain between 1 and 32 characters.');
  const ids=[...new Set(f.getAll('channel').map(String))];
  if(ids.some(x=>!valid.some(c=>c.id===x)))throw new SettingsValidationError('A selected channel is no longer available. Refresh the channel list.');
  const mode=String(f.get('allowed_funding')??'');const payer=f.get('funding');
  const enabled=f.get('enabled')==='on';
  validateSettingsChoices(enabled,ids,mode,payer);
  const instructions=String(f.get('instructions')??'');
  if(Buffer.byteLength(instructions,'utf8')>4096)throw new SettingsValidationError('System instructions must not exceed 4,096 UTF-8 bytes.');
  const threadMode=f.get('thread_mode');
  if(threadMode!==null&&!['channel','both','threads'].includes(String(threadMode)))throw new SettingsValidationError('Invalid thread mode.');
  const submitted={...(threadMode!==null?{thread_mode:String(threadMode)}:{}),model,provider:p,allowed_models:allowedModels,prefix,allowed_funding:mode,memory_enabled:f.get('memory_enabled')==='on',system_instructions:instructions,context_limit:namedInteger(f.get('context_limit'),256,8192,'Context budget'),enabled,allowed_channels:ids,funding_source:funding(payer),...Object.fromEntries(limits.map(([name,label,min,max])=>[name,namedInteger(f.get(name),min,max,label)]))};
  const ok=await rpc<boolean>('m6_settings',{p_guild:id,p_settings:submitted});
  if(!ok)throw new Error('Settings save not confirmed');
  const saved=await db<Record<string,unknown>[]>('guild_settings',{guild_id:'eq.'+id,select:Object.keys(submitted).join(',')});
  if(saved.length!==1||Object.entries(submitted).some(([name,value])=>JSON.stringify(saved[0][name])!==JSON.stringify(value)))throw new Error('Settings save not confirmed');
 }else if(action==='visibility'){
  await authorize(id);const v=f.get('visibility');if(v!=='public'&&v!=='private'&&v!=='private-only')throw new SettingsValidationError('Invalid visibility.');if(!await rpc<boolean>('m67_visibility',{p_guild:id,p_mode:v}))throw new Error('Visibility save failed');
 }else if(action==='clear_memory'){
  await authorize(id);if(!await rpc<boolean>('m5_clear_guild',{p_guild:id}))throw new Error('Memory clear failed');
 }else if(action==='role'){
  const role=String(f.get('role')??''),mode=f.get('mode');
  if(!/^\d{1,20}$/.test(role)||!(await roles(id)).some(r=>r.id===role))throw new Error('Invalid role');
  if(mode==='none')await db('role_policies',{guild_id:'eq.'+id,role_id:'eq.'+role},'DELETE');
  else{
   if(mode!=='allow'&&mode!=='deny')throw new SettingsValidationError('Select Allow or Deny for this role.');
   const raw=f.get('role_rpm');const rpm=raw===''||mode==='deny'?null:namedInteger(raw,1,120,'Role requests/minute');
   await db('guild_settings',{on_conflict:'guild_id'},'POST',{guild_id:id});
   await db('role_policies',{on_conflict:'guild_id,role_id'},'POST',{guild_id:id,role_id:role,allowed:mode==='allow',requests_per_minute:rpm});
  }
 }else throw new Error('Invalid action');
 revalidatePath(dashboardPath);
}


export async function saveMemory(_previous:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 const mode=f.get('mode'),guild=String(f.get('guild')??'');
 if(mode!=='on'&&mode!=='off'&&mode!=='clear')return {ok:false,message:'Invalid memory action.'};
 if((guild&&!/^\d{1,20}$/.test(guild))||(!guild&&mode!=='clear'))return {ok:false,message:'Select a server first.'};
 try{
  const u=await me();
  if(mode==='on'&&!(await memberships()).some(g=>g.id===guild))return {ok:false,message:'You must be a member of this server to opt in.'};
  const ok=await rpc<boolean>('m5_memory',{p_user:u.id,p_guild:guild||null,p_channel:null,p_action:mode});
  if(!ok)return {ok:false,message:'Memory is disabled or unavailable on this server. Ask an administrator to enable “Allow members to opt in to memory” under Manage servers → Responses & memory and save server settings, then try again.'};
  revalidatePath(dashboardPath);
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
   await credential(scope,id,c.apiKey,p,c.workspaceId);revalidatePath(dashboardPath);
   return {ok:true,message:'Credential verified and saved.',models:available};
  }
  if(mode==='discover'){const available=await discoverModels(p,await readCredential(scope,id,p));return {ok:true,message:available.length?'Supported models returned by the provider.':'No supported models found.',models:available};}
  if(mode==='delete'){await credential(scope,id,null,p);revalidatePath(dashboardPath);return {ok:true,message:'Credential deleted.'};}
  return {ok:false,message:'Invalid provider action.'};
 }catch{return {ok:false,message:'Provider operation failed. Verify your key, workspace, permissions and provider availability.'};}
}
export async function deleteAccount(_prev:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 if(f.get('confirm')!=='DELETE')return {ok:false,message:'Type DELETE to confirm.'};
 try{const u=await me();await removeLiveVerification(u.id,true);await rpc('m6_delete_account',{p_user:u.id});}catch{return {ok:false,message:'Unable to complete account deletion. Retry or contact support@chromatic.bot for assistance with any pending k-ID verification.'};}
 await logout().catch(()=>{});redirect('/');
}
export async function saveServerSettings(_prev:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 try{if(f.get('action')!=='settings')throw new Error('Invalid action');await server(f);return {ok:true,message:'Server settings saved successfully.'};}catch(error){return {ok:false,message:error instanceof SettingsValidationError?error.message:'Unable to confirm settings were saved. Check server access and retry, or refresh to check saved values.'};}
}

export async function clearGuildMemory(_prev:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 try{
  const guild=String(f.get('guild')??'');await authorize(guild);
  if(!await rpc<boolean>('m5_clear_guild',{p_guild:guild}))throw new Error('Memory clear failed');
  revalidatePath(dashboardPath);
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
  revalidatePath(dashboardPath);
  return {ok:true,message:'Saved system instructions cleared. Conversation memory and other settings were not changed.'};
 }catch{return {ok:false,message:'Unable to confirm system instructions were cleared. Refresh and try again.'};}
}
