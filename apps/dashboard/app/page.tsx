import type {ReactNode} from 'react';
import {me,manageable,channels,db,roles,rpc,discord,type Guild} from '../lib/server';
import {personal,server} from './actions';
import RolePolicies from './role-policies';
import MemoryControls from './memory-controls';
import Usage,{type UsageRow} from './usage';
import {Shell,Brand,serverItems} from './shell';
import {Avatar} from './guild-picker';
import {Icon,type IconName} from './icons';
import Theme from './theme';

export const dynamic='force-dynamic';
type Settings={enabled:boolean;model:string|null;prefix:string;allowed_channels:string[];funding_source:string|null;input_limit:number;output_limit:number;cooldown_seconds:number;user_rpm:number;guild_rpm:number;guild_concurrency:number;user_daily_tokens:number;guild_daily_tokens:number;allowed_funding:string;memory_enabled:boolean;context_limit:number;system_instructions:string};
type RolePolicy={role_id:string;allowed:boolean;requests_per_minute:number|null};
const limits=[['input_limit','Input budget (bytes + overhead)',256,8192,4096],['output_limit','Output tokens',1,1024,1024],['cooldown_seconds','Cooldown seconds',2,300,10],['user_rpm','Requests/minute per member',1,30,6],['guild_rpm','Requests/minute per server',1,120,30],['guild_concurrency','Concurrent server requests',1,8,2],['user_daily_tokens','24-hour member token budget',1024,200000,50000],['guild_daily_tokens','24-hour server token budget',1024,1000000,250000]] as const;
const fields='enabled,model,prefix,allowed_channels,funding_source,input_limit,output_limit,cooldown_seconds,user_rpm,guild_rpm,guild_concurrency,user_daily_tokens,guild_daily_tokens,allowed_funding,memory_enabled,context_limit,system_instructions';
function Card({title,icon,description,id,children,wide=false}:{title:string;icon:IconName;description?:string;id?:string;children:ReactNode;wide?:boolean}){return <section id={id} className={'dashboard-card '+(wide?'wide':'')}><div className="card-heading"><Icon name={icon} size={22}/><h2>{title}</h2></div>{description&&<p className="card-description">{description}</p>}{children}</section>;}
function KeyForm({guild,exists}:{guild?:string;exists:boolean}){
 const action=guild?server:personal;
 return <><div className="key-status"><span className={'status-dot '+(exists?'configured':'')}/>{exists?'API key configured':'No API key configured'}</div><form action={action} className="stack-form">{guild&&<input type="hidden" name="guild" value={guild}/>}<input type="hidden" name="action" value="key"/><label className="field">OpenAI API key<input name="key" type="password" required maxLength={503} autoComplete="off" placeholder={exists?'Enter a replacement key':'Enter your API key'}/></label><button>{exists?'Update key':'Save key'}</button></form>{exists&&<form action={action}>{guild&&<input type="hidden" name="guild" value={guild}/>}<input type="hidden" name="action" value="delete"/><button className="danger">Delete key</button></form>}</>;
}
function Funding({value}:{value?:string|null}){return <select name="funding" defaultValue={value??'personal'}><option value="personal">Personal</option><option value="guild">Server</option></select>;}
function Hero(){return <div className="overview-banner"><div className="banner-brand"><img src="/brand.webp" alt="" width="58" height="58"/><div><strong>chromatic</strong><p>Your Discord AI assistant.</p></div></div><div className="banner-features"><div><Icon name="memory" size={25}/><span><strong>Conversational memory</strong><small>Optional, private context</small></span></div><div><Icon name="chart" size={25}/><span><strong>Usage analytics</strong><small>Track tokens and requests</small></span></div><div><Icon name="key" size={25}/><span><strong>Bring your own key</strong><small>Use your own API access</small></span></div></div></div>;}
export default async function Home({searchParams}:{searchParams:Promise<{guild?:string;error?:string;days?:string}>}){
 const q=await searchParams;const u=await me().catch(()=>null);
 if(!u)return <div className="login-screen"><header><Brand/><Theme/></header><main><Hero/><Card title="Welcome to chromatic" icon="user" description="Open-source Discord AI. Bring your own key.">{q.error&&<p role="alert">Login failed. Try again.</p>}<a className="primary-link" href="/auth/login">Sign in with Discord</a></Card></main></div>;
 const memberships=await discord<Guild[]>('/users/@me/guilds?limit=200');const gs=memberships.filter(manageable);
 const choices=gs.map(({id,name,icon})=>({id,name,icon}));const selected=gs.find(g=>g.id===q.guild);const days=q.days==='7'?7:q.days==='30'?30:1;
 if(q.guild&&!selected)return <Shell user={u} servers={choices}><Card title="Server unavailable" icon="shield" description="You no longer have permission to manage this server, or it could not be found."><a href="/">Return to personal account</a></Card></Shell>;
 if(!selected){
  const [prefs,keys,ownUsage,memoryPrefs]=await Promise.all([
   db<{preferred_funding:string|null}[]>('user_settings',{user_id:'eq.'+u.id,select:'preferred_funding'}),
   db<{id:string}[]>('credentials',{user_id:'eq.'+u.id,provider:'eq.openai',select:'id'}),
   rpc<UsageRow[]>('m5_usage',{p_user:u.id,p_guild:null,p_days:days}),
   db<{guild_id:string;enabled:boolean}[]>('memory_preferences',{user_id:'eq.'+u.id,select:'guild_id,enabled'})
  ]);
  return <Shell user={u} servers={choices}><Hero/><div className="page-heading"><Icon name="user" size={29}/><div><h1>Personal account</h1><p>Manage your API key, memory and personal usage across your servers.</p></div></div><div className="dashboard-grid personal-grid">
   <Card id="credentials" icon="key" title="API key" description="Your personal OpenAI key is used when a server permits personal funding."><KeyForm exists={keys.length>0}/><div className="card-divider"/><form className="stack-form" action={personal}><input type="hidden" name="action" value="settings"/><label className="field">Preferred funding<Funding value={prefs[0]?.preferred_funding}/></label><button>Save preference</button></form></Card>
   <Card id="memory" icon="memory" title="Conversation memory" description="Opt in to short-term context for more natural conversations. Up to five exchanges, expiring after 24 hours. Discord replies remain visible in the channel."><MemoryControls memberships={memberships.map(({id,name,icon})=>({id,name,icon}))} preferences={memoryPrefs}/></Card>
   <Card id="usage" icon="chart" title="Personal usage" description="Your usage across all servers."><Usage rows={ownUsage} days={days}/></Card>
  </div></Shell>;
 }
 const cs=await channels(selected.id,gs).catch(()=>null);
 if(!cs)return <Shell user={u} servers={choices} selected={selected} available={false}><div className="page-heading"><Avatar name={selected.name} id={selected.id} hash={selected.icon} size={52}/><div><h1>{selected.name}</h1><p>Server management</p></div></div><Card title="Server unavailable" icon="shield" description="Bot installation or server access could not be verified. Select another server or retry."><a href={'/?guild='+selected.id}>Retry</a></Card></Shell>;
 const [settings,keys,rs,policies,serverUsage]=await Promise.all([
  db<Settings[]>('guild_settings',{guild_id:'eq.'+selected.id,select:fields}),
  db<{id:string}[]>('credentials',{guild_id:'eq.'+selected.id,provider:'eq.openai',select:'id'}),
  roles(selected.id,gs).catch(()=>null),
  db<RolePolicy[]>('role_policies',{guild_id:'eq.'+selected.id,select:'role_id,allowed,requests_per_minute'}),
  rpc<UsageRow[]>('m5_usage',{p_user:null,p_guild:selected.id,p_days:days})
 ]);
 const s=settings[0];const id=selected.id;
 return <Shell user={u} servers={choices} selected={selected}><div className="server-heading"><div className="page-heading"><Avatar name={selected.name} id={id} hash={selected.icon} size={52}/><div><h1>{selected.name}</h1><p>Server configuration and usage.</p></div></div><span className="key-status"><span className={'status-dot '+(s?.enabled?'configured':'')}/>{s?.enabled?'Bot enabled':'Bot disabled'}</span></div><nav className="server-tabs" aria-label="Server configuration">{serverItems(id).map(item=><a href={item.href} key={item.href}><Icon name={item.icon}/>{item.label}</a>)}</nav>
  <form id="server-settings" action={server}><input type="hidden" name="guild" value={id}/><input type="hidden" name="action" value="settings"/></form>
  <div className="dashboard-grid server-grid" key={id}>
   <Card id="general" icon="settings" title="General settings" description="Core bot configuration for this server."><div className="form-grid"><label className="field">Prefix<input form="server-settings" name="prefix" defaultValue={s?.prefix??'!ai'} maxLength={32} required/></label><label className="field">Model<select form="server-settings" name="model" defaultValue={s?.model??'gpt-4o-mini'}>{['gpt-4o-mini','gpt-4o','gpt-4.1-mini','gpt-4.1'].map(m=><option key={m}>{m}</option>)}</select></label><label className="field">Default funding<select form="server-settings" name="funding" defaultValue={s?.funding_source??'personal'}><option value="personal">Personal</option><option value="guild">Server</option></select></label><label className="toggle-field full"><input form="server-settings" type="checkbox" name="enabled" defaultChecked={s?.enabled??false}/> Enable bot in this server</label></div><div className="card-divider"/><h3 className="subheading">Allowed channels</h3><div className="channel-list">{cs.map(c=><label key={c.id} className="channel-option"><input form="server-settings" type="checkbox" name="channel" value={c.id} defaultChecked={s?.allowed_channels.includes(c.id)??false}/><Icon name="channels" size={16}/>{c.name}</label>)}{!cs.length&&<p>No eligible text channels.</p>}</div></Card>
   <Card id="context" icon="memory" title="Context & funding" description="Control conversation memory and funding options."><div className="form-grid"><label className="toggle-field full"><input form="server-settings" type="checkbox" name="memory_enabled" defaultChecked={s?.memory_enabled??false}/> Allow members to opt in to memory</label><label className="field">Context budget<input form="server-settings" name="context_limit" type="number" min={256} max={8192} required defaultValue={s?.context_limit??8192}/></label><label className="field">Allowed funding<select form="server-settings" name="allowed_funding" defaultValue={s?.allowed_funding??'both'}><option value="both">Both</option><option value="personal">Personal only</option><option value="guild">Server only</option></select></label><label className="field full">System instructions<textarea form="server-settings" name="instructions" maxLength={4096} rows={5} defaultValue={s?.system_instructions??''} placeholder="Describe how chromatic should respond…"/></label></div><div className="card-divider"/><form action={server}><input type="hidden" name="guild" value={id}/><input type="hidden" name="action" value="clear_memory"/><button className="danger">Clear all server memory</button></form></Card>
   <Card id="roles" icon="roles" title="Role policies" description="Add roles to allow, deny or rate limit. Deny overrides allow; at least one allowed role is required.">{!rs?<p>Role verification unavailable.</p>:<RolePolicies key={id} guild={id} roles={rs.map(({id,name})=>({id,name}))} policies={policies}/>}</Card>
   <Card id="limits" icon="gauge" title="Rate limits & safety" description="Manage server and member usage ceilings."><div className="form-grid">{limits.map(([name,label,min,max,initial])=><label className="field" key={name}>{label}<input form="server-settings" type="number" name={name} min={min} max={max} required defaultValue={s?.[name]??initial}/></label>)}</div></Card>
   <Card icon="key" title="Server API key" description="The shared provider key for server-funded requests."><KeyForm guild={id} exists={keys.length>0}/></Card>
   <Card id="usage" icon="chart" title="Server usage" description="Aggregate usage for this server."><Usage rows={serverUsage} days={days} guild={id} quotaLimit={s?.guild_daily_tokens??250000}/></Card>
  </div><div className="save-bar"><span>General, context and rate-limit settings are saved together. Role policies and API keys are saved separately.</span><button form="server-settings" type="submit">Save server settings</button></div>
 </Shell>;
}
