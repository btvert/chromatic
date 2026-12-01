'use server';
import {authorize,channels,credential,db,me,logout,roles,rpc,discord} from '../lib/server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {integerField} from '../../../packages/rate-limits/index';
function funding(v:FormDataEntryValue|null){if(v!=='personal'&&v!=='guild')throw new Error('Invalid funding');return v;}
export async function signout(){await logout();redirect('/');}
export async function personal(f:FormData){const u=await me();const action=f.get('action');if(action==='settings')await db('user_settings',{on_conflict:'user_id'},'POST',{user_id:u.id,preferred_funding:funding(f.get('funding'))});else if(action==='delete')await credential('user',u.id,null);else if(action==='key'){await db('user_settings',{on_conflict:'user_id'},'POST',{user_id:u.id});await credential('user',u.id,String(f.get('key')??''));}else throw new Error('Invalid action');revalidatePath('/');}
export async function server(f:FormData){const id=String(f.get('guild')??'');const action=f.get('action');if(action==='settings'){const model=String(f.get('model')??''),prefix=String(f.get('prefix')??'');if(!['gpt-4o-mini','gpt-4o','gpt-4.1-mini','gpt-4.1'].includes(model)||!prefix.trim()||prefix.length>32)throw new Error('Invalid settings');const ids=f.getAll('channel').map(String);const valid=await channels(id);if(ids.some(x=>!valid.some(c=>c.id===x)))throw new Error('Invalid channel');const mode=String(f.get('allowed_funding')??'');const instructions=String(f.get('instructions')??'');if(!['both','personal','guild'].includes(mode)||Buffer.byteLength(instructions,'utf8')>4096)throw new Error('Invalid memory or funding configuration');const defaultFunding=funding(f.get('funding'));if(mode!=='both'&&mode!==defaultFunding)throw new Error('Default funding is not permitted');await rpc('m5_settings',{p_guild:id,p_settings:{model,prefix,allowed_funding:mode,memory_enabled:f.get('memory_enabled')==='on',system_instructions:instructions,context_limit:integerField(f.get('context_limit'),256,8192),enabled:f.get('enabled')==='on',allowed_channels:ids,funding_source:funding(f.get('funding')),input_limit:integerField(f.get('input_limit'),256,8192),output_limit:integerField(f.get('output_limit'),1,1024),cooldown_seconds:integerField(f.get('cooldown_seconds'),2,300),user_rpm:integerField(f.get('user_rpm'),1,30),guild_rpm:integerField(f.get('guild_rpm'),1,120),guild_concurrency:integerField(f.get('guild_concurrency'),1,8),user_daily_tokens:integerField(f.get('user_daily_tokens'),1024,200000),guild_daily_tokens:integerField(f.get('guild_daily_tokens'),1024,1000000)}});}else if(action==='clear_memory'){await authorize(id);await rpc('m5_clear_guild',{p_guild:id});}else if(action==='role'){const role=String(f.get('role')??''),mode=f.get('mode');if(!/^\d{1,20}$/.test(role)||!(await roles(id)).some(r=>r.id===role))throw new Error('Invalid role');if(mode==='none')await db('role_policies',{guild_id:'eq.'+id,role_id:'eq.'+role},'DELETE');else{if(mode!=='allow'&&mode!=='deny')throw new Error('Invalid role policy');const raw=f.get('role_rpm');const rpm=raw===''?null:integerField(raw,1,120);await db('guild_settings',{on_conflict:'guild_id'},'POST',{guild_id:id});await db('role_policies',{on_conflict:'guild_id,role_id'},'POST',{guild_id:id,role_id:role,allowed:mode==='allow',requests_per_minute:mode==='allow'?rpm:null});}}else if(action==='delete'){await authorize(id);await credential('guild',id,null);}else if(action==='key'){await authorize(id);await db('guild_settings',{on_conflict:'guild_id'},'POST',{guild_id:id});await credential('guild',id,String(f.get('key')??''));}else throw new Error('Invalid action');revalidatePath('/');}

export async function saveMemory(_previous:{ok:boolean;message:string},f:FormData):Promise<{ok:boolean;message:string}>{
 const mode=f.get('mode'),guild=String(f.get('guild')??'');
 if(mode!=='on'&&mode!=='off'&&mode!=='clear')return {ok:false,message:'Invalid memory action.'};
 if((guild&&!/^\d{1,20}$/.test(guild))||(!guild&&mode!=='clear'))return {ok:false,message:'Select a server first.'};
 try{
  const u=await me();
  if(mode==='on'&&!(await discord<{id:string}[]>('/users/@me/guilds?limit=200')).some(g=>g.id===guild))return {ok:false,message:'You must be a member of this server to opt in.'};
  const ok=await rpc<boolean>('m5_memory',{p_user:u.id,p_guild:guild||null,p_channel:null,p_action:mode});
  if(!ok)return {ok:false,message:'Memory is disabled or unavailable on this server. Ask an administrator to enable “Allow members to opt in to memory” in Manage servers and save server settings, then try again.'};
  revalidatePath('/');
  return {ok:true,message:mode==='on'?'Memory enabled for this server.':mode==='off'?'Memory disabled and your server history deleted.':guild?'Your memory for this server was cleared.':'Your memory across all servers was cleared.'};
 }catch{
  return {ok:false,message:'Could not update memory. Check your Discord session and try again.'};
 }
}
