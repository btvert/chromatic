import {ActionRowBuilder,ButtonBuilder,ButtonStyle,StringSelectMenuBuilder,ChannelSelectMenuBuilder,RoleSelectMenuBuilder,EmbedBuilder,PermissionFlagsBits,ChannelType,type ChatInputCommandInteraction,type StringSelectMenuInteraction,type ChannelSelectMenuInteraction,type RoleSelectMenuInteraction,type ButtonInteraction,type Client} from 'discord.js';
import {Database} from '../db.ts';
import {liveAccess,eligibilityMessage} from '../eligibility.ts';
import {safetyHealth} from '../safety-health.ts';
import {allowed as rolesAllowed,containsLikelyKey} from '../policy.ts';
import {fundingSuggestions,modelSuggestions,maySuggest,type SuggestionSettings,type SuggestionRole} from '../suggestions.ts';
import {limitRanges,adminCommands,modelChoices} from './catalog.ts';
import {isProvider,validModel} from '../../../../packages/providers/catalog.ts';

type Settings=SuggestionSettings&{thread_mode?:string;prefix:string;funding_source:string|null;memory_enabled:boolean;system_instructions:string;[key:string]:unknown};
type Role=SuggestionRole&{requests_per_minute:number|null};
type Usage={requests:number;successes:number;input_tokens:number;output_tokens:number;unknown:number};
type Context={db:Database;client:Client;app:string;mode:string;prefixEnabled:boolean;serviceDisabled:boolean};
const site='https://chromatic.bot',source='https://github.com/chromatic-bots/chromatic';
const noMentions={parse:[] as never[],repliedUser:false};
const support=()=>{const v=process.env.CHROMATIC_SUPPORT_URL??'';return /^https:\/\/(?:discord\.gg\/[A-Za-z0-9-]+|discord\.com\/invite\/[A-Za-z0-9-]+)$/.test(v)?v:source+'/issues';};
const dash=(guild?:string)=>site+'/dashboard'+(guild?'?guild='+guild:'');
const link=(label:string,url:string)=>new ButtonBuilder().setLabel(label).setStyle(ButtonStyle.Link).setURL(url);
const invite=(app:string)=>'https://discord.com/oauth2/authorize?client_id='+app+'&scope=bot%20applications.commands&permissions=274877975552';
const buttons=(c:Context,guild?:string)=>new ActionRowBuilder<ButtonBuilder>().addComponents(link('Dashboard',dash(guild)),link('Support',support()),link('Invite',invite(c.app)),link('Source',source),link('Privacy',site+'/privacy'));
const text=(s:string)=>s.slice(0,1900);
const safe=(s:string)=>s.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,100);
const format=(s:Settings|undefined)=>s?'Enabled: '+s.enabled+'\nDefault model: '+(s.model?s.provider+' / '+s.model:'Not set')+'\nFunding: '+s.allowed_funding+' / default '+(s.funding_source??'not set')+'\nChannels: '+s.allowed_channels.length+'\nThread access: '+(s.thread_mode??'channel')+'\nMemory allowed: '+s.memory_enabled+'\nResponse character limit: '+(s.response_char_limit??2000)+'\nOptional models: '+s.allowed_models.length:'No server configuration. Run /setup.';
const helpSections:Record<string,[string,string]> = {
 start:['Getting started','Use /setup if you manage the server. Add a provider key at the dashboard (never paste a key in Discord), configure channels, roles and a model. Review /privacy, run /consent accept:true, then use /ask. Your provider may charge you.'],
 ai:['AI and models','/ask prompt [funding] [model] [private] — ask an approved model. /models — list compatible models. Mention the bot or use the configured prefix if enabled. Private replies do not use or save conversation memory. /ask-adult requires live adult verification, an age-restricted Discord channel and always replies privately.'],
 memory:['Memory','/memory mode:on|off|status|clear — personal preference or server history. /reset clears your saved context in this conversation only. Up to five exchanges per scope, 24 hours; clearing does not delete Discord messages.'],
 personal:['Personal account','/profile, /keys, /preferences funding, /usage scope:personal. Manage credentials and account deletion on the website. No API keys in Discord.'],
 admin:['Server administration','/setup, /diagnose, /config view|enable|disable|channel|role|model|funding|prefix|memory|instructions|limits|threads|visibility|clear-memory, /usage scope:server. Manage Server is required.'],
 trouble:['Troubleshooting','/status checks service and configuration. If access is denied, check approved channels and roles, selected funding, provider keys and model. /verify for live age and permission settings. /support for help; /report for abuse or safety concerns. Never share keys or private prompts.'],
 about:['About','Open-source AGPL-3.0-only AI access for Discord. /about, /invite, /dashboard, /privacy, /ping. BYOK; no automatic payer fallback.']
};
function help(c:Context,user:string,admin:boolean,section='start'){
 const [title,description]=helpSections[section]??helpSections.start;
 const menu=new StringSelectMenuBuilder().setCustomId('ch:help:'+user).setPlaceholder('Explore commands').addOptions(Object.entries(helpSections).filter(([k])=>k!=='admin'||admin).map(([value,[label]])=>({label,value,default:value===section})));
 return {embeds:[new EmbedBuilder().setColor(0x303030).setTitle('chromatic · '+title).setDescription(description).setFooter({text:'Your AI. Your keys. Your Discord.'})],components:[new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu),buttons(c)],allowedMentions:noMentions};
}
type Component=StringSelectMenuInteraction|ChannelSelectMenuInteraction|RoleSelectMenuInteraction|ButtonInteraction;
async function liveAdmin(i:ChatInputCommandInteraction|Component){
 if(!i.guild)return false;
 const member=await i.guild.members.fetch({user:i.user.id,force:true});
 return member.permissions.has(PermissionFlagsBits.ManageGuild);
}
async function current(c:Context,guild:string){return (await c.db.rows<Settings>('guild_settings',{guild_id:guild}))[0];}
async function rolePolicies(c:Context,guild:string){return c.db.rows<Role>('role_policies',{guild_id:guild},{select:'role_id,allowed,requests_per_minute'});}
async function keyProviders(c:Context,scope:'guild'|'user',id:string){return new Set((await c.db.rows<{provider:string;key_version:number}>('credentials',{[scope+'_id']:id},{select:'provider,key_version'})).filter(x=>x.key_version===1&&isProvider(x.provider)).map(x=>x.provider));}
async function check(c:Context,i:ChatInputCommandInteraction|Component,s:Settings|undefined){
 const guild=i.guildId!;const [roles,keys,service,member]=await Promise.all([rolePolicies(c,guild),keyProviders(c,'guild',guild),c.db.rows<{inference_enabled:boolean}>('service_controls',{singleton:'true'},{select:'inference_enabled'}),i.guild!.members.fetch({user:i.user.id,force:true})]);
 const roleIds=[...member.roles.cache.keys()];
 const ch=await i.guild!.channels.fetch(i.channelId);
 const parent=ch?.isThread()?ch.parentId:null;
 const channelOK=Boolean(s&&((parent&&s.thread_mode!=='channel'&&s.thread_mode!==undefined&&s.allowed_channels.includes(parent))||(!parent&&s.thread_mode!=='threads'&&s.allowed_channels.includes(i.channelId))));
 const bot=i.guild!.members.me??await i.guild!.members.fetchMe();
 const perms=ch?.permissionsFor(bot);
 const checks:[string,boolean][]=[['Service inference switch',!c.serviceDisabled&&service.length===1&&service[0].inference_enabled],['Server configuration',!!s],['Inference enabled',!!s?.enabled],['Default model',!!s&&validModel(s.provider,s.model)],['Allowed channels selected',!!s?.allowed_channels.length],['At least one allowed role',roles.some(x=>x.allowed&&i.guild!.roles.cache.has(x.role_id))],['Funding policy valid',!!s&&!!s.funding_source&&(s.allowed_funding==='both'||s.allowed_funding===s.funding_source)],['Server key configured if server is default payer',!!s&&(s.funding_source!=='guild'||keys.has(s.provider))],['Current channel permitted',channelOK],['Your role permitted',rolesAllowed(roleIds,roles)],['Bot channel permissions',!!perms?.has([PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,ch?.isThread()?PermissionFlagsBits.SendMessagesInThreads:PermissionFlagsBits.SendMessages])]];
 return checks.map(([label,ok])=>(ok?'✓ ':'○ ')+label).join('\n');
}
export async function handleHelpSelect(i:StringSelectMenuInteraction,c:Context){
 if(!i.customId.startsWith('ch:help:'))return false;
 if(i.customId!=='ch:help:'+i.user.id){await i.reply({content:'Run /help to open your own menu.',flags:64});return true;}
 await i.deferUpdate();const admin=await liveAdmin(i).catch(()=>false);
 const section=i.values[0];await i.editReply(help(c,i.user.id,admin,section==='admin'&&!admin?'start':section));return true;
}
export async function handleExtra(i:ChatInputCommandInteraction,c:Context){
 const name=i.commandName,guild=i.guildId!,user=i.user.id;
 if(!['help','setup','ping','status','about','invite','support','report','consent','verify','dashboard','privacy','models','profile','keys','preferences','usage','diagnose','config'].includes(name))return false;
 await i.deferReply({flags:64});
 const reply=async(s:string)=>{await i.editReply({content:text(s),allowedMentions:noMentions});};
 const admin=adminCommands.has(name)||name==='usage'&&i.options.getString('scope')==='server';
 if(admin&&!await liveAdmin(i)){await reply('Manage Server permission is required.');return true;}
 if(name==='verify'){await i.editReply({content:'Manage live k-ID age and AI permissions. Adult-only requests require /ask-adult in an age-restricted channel. Test results never unlock adult privileges.',components:[new ActionRowBuilder<ButtonBuilder>().addComponents(link('Age & permissions',site+'/verify'))],allowedMentions:noMentions});return true;}
 if(name==='report'){await reply('Report Chromatic abuse or inappropriate output privately to support@chromatic.bot. Include the Discord message link, approximate time and brief description when safe. Do not forward illegal material, API keys or sensitive transcripts. Use Discord reporting for violations of its rules. Appeals about blocked requests or suspensions may use the same email.');return true;}
 if(name==='consent'){
  const accept=i.options.getBoolean('accept');
  const disclosure='Chromatic sends your explicit AI prompt, server instructions and selected conversation context to OpenAI for mandatory safety classification, even when using Claude. Generated text is checked before delivery. Your chosen provider receives the authorized inference request. Private replies also require safety processing. Read '+site+'/privacy and '+site+'/terms. Use /consent accept:true to authorize this processing or accept:false to withdraw and clear saved conversation history. Provider copies and previous charges are unaffected.';
  if(accept===null){const rows=await c.db.rows<{policy_version:string}>('moderation_consents',{user_id:user},{select:'policy_version'});await reply('Current consent: '+(rows.length?'Accepted':'Not accepted')+'\n'+disclosure);return true;}
  await c.db.rpc<boolean>('m66_consent',{p_user:user,p_accept:accept});
  await reply(accept?'Authorization saved. '+disclosure:'Authorization withdrawn. Saved conversation history cleared. Future AI inference is blocked until you authorize again.');return true;
 }
 if(name==='help'){await i.editReply(help(c,user,await liveAdmin(i).catch(()=>false)));return true;}
 if(name==='ping'){await reply('Chromatic is responding. Discord gateway heartbeat: '+Math.max(0,Math.round(c.client.ws.ping))+' ms.');return true;}
 if(name==='about'){await i.editReply({content:'chromatic · Discord release candidate\nOpen source (AGPL-3.0-only). BYOK AI access; provider charges are separate. Runtime: '+c.mode,components:[buttons(c)],allowedMentions:noMentions});return true;}
 if(name==='invite'||name==='dashboard'||name==='support'||name==='privacy'){
  const messages:Record<string,string>={invite:'Invite Chromatic using least-privilege permissions. Hosted access is subject to release mode.',dashboard:'Manage your account, providers and servers on the authenticated website.',support:'Get help via the support server or contact support@chromatic.bot privately for support, privacy, abuse or security concerns. Never send API keys or post private information publicly.',privacy:'Prompts, instructions and selected context go to OpenAI for mandatory safety checks even for Claude; generated output is also checked. The selected provider receives inference. Use /consent to review or authorize. Optional saved context expires after 24 hours; Discord messages are not deleted by memory commands. Private contact: support@chromatic.bot. See the Privacy Notice and Terms of Service: '+site+'/terms'};
  await i.editReply({content:messages[name],components:[buttons(c)],allowedMentions:noMentions});return true;
 }
 if(name==='keys'||name==='profile'){
  const [keys,prefs]=await Promise.all([keyProviders(c,'user',user),c.db.rows<{preferred_funding:string|null}>('user_settings',{user_id:user},{select:'preferred_funding'})]);
  await i.editReply({content:'Your account\nConfigured providers (presence only): '+([...keys].join(', ')||'None')+'\nPreferred funding: '+(prefs[0]?.preferred_funding??'Server default')+'\nManage or verify keys securely on the website.',components:[new ActionRowBuilder<ButtonBuilder>().addComponents(link('Manage API keys',dash()))],allowedMentions:noMentions});return true;
 }
 if(name==='preferences'){
  const funding=i.options.getString('funding',true);if(!['personal','guild','default'].includes(funding))throw Error('Invalid payer');
  await c.db.rpc('m65_preference',{p_user:user,p_funding:funding==='default'?null:funding});await reply('Preference saved: '+funding+'. Server funding restrictions still apply.');return true;
 }
 if(name==='usage'){
  const server=i.options.getString('scope')==='server',days=i.options.getInteger('days')??1;
  const rows=await c.db.rpc<Usage[]>('m6_usage',{p_user:server?null:user,p_guild:server?guild:null,p_days:days});
  const sum=(k:keyof Usage)=>rows.reduce((a,x)=>a+Number(x[k]??0),0);
  await reply((server?'Server':'Personal')+' usage · '+days+' day(s)\nAttempts: '+sum('requests')+'\nSuccessful: '+sum('successes')+'\nKnown input tokens: '+sum('input_tokens')+'\nKnown output tokens: '+sum('output_tokens')+'\nUnknown usage records: '+sum('unknown')+'\nNot a provider invoice. More: '+dash(server?guild:undefined));return true;
 }
 const s=await current(c,guild);
 if(name==='status'){const service=await c.db.rows<{inference_enabled:boolean}>('service_controls',{singleton:'true'},{select:'inference_enabled'});const age=await liveAccess(c.db,user).then(a=>a.adult?'Verified adult; /ask-adult available in age-restricted channels':a.sessionId?'General profile; AI Chat permitted':'General profile; no verified live session').catch(eligibilityMessage);await reply('Age and permissions: '+age+'\nChromatic mode: '+c.mode+'\n'+(c.serviceDisabled||service.length!==1||!service[0].inference_enabled?'Inference paused by operator.':'Service inference switch is on.')+'\n'+format(s)+'\nRun /diagnose as a server manager for details.');return true;}
 if(name==='setup'){await renderSetup(i,c,'overview');return true;}
 if(name==='diagnose'){
  const checks=await check(c,i,s);
  const eligibility=await liveAccess(c.db,user).then(a=>({status:a.sessionId?'Live chat permitted':'Unlinked; general only',memory:a.memory?'Permitted by k-ID (also requires opt-in and server permission)':'Not permitted by live eligibility'})).catch(()=>({status:'Not confirmed; review /verify',memory:'Not confirmed'}));
  const guide='\n\nYour live eligibility: '+eligibility.status+'\nYour AI Memory: '+eligibility.memory+'\nModeration: '+safetyHealth()+'\nVisibility: '+(s?.response_visibility??'unknown')+'\nThese are configuration and recent runtime checks, not a paid provider test. Use /ask private:true for a stateless test. Operators can run npm run check:moderation in the bot container.';
  await i.editReply({content:text(checks+guide),components:[new ActionRowBuilder<ButtonBuilder>().addComponents(link('Server dashboard',dash(guild)),link('Help',source+'/blob/main/docs/commands.md'))],allowedMentions:noMentions});return true;
 }
 if(name==='models'){
  const [member,roles,service,pref]=await Promise.all([i.guild!.members.fetch({user,force:true}),rolePolicies(c,guild),c.db.rows<{inference_enabled:boolean}>('service_controls',{singleton:'true'},{select:'inference_enabled'}),c.db.rows<{preferred_funding:string|null}>('user_settings',{user_id:user},{select:'preferred_funding'})]);
  const ch=await i.guild!.channels.fetch(i.channelId);const parent=ch?.isThread()?ch.parentId:null;
  if(!maySuggest(s,parent??i.channelId,[...member.roles.cache.keys()],roles,!c.serviceDisabled&&service[0]?.inference_enabled===true)||parent&&(s.thread_mode!=='both'&&s.thread_mode!=='threads')||!parent&&s.thread_mode==='threads'){await reply('No models available here. Check channel and role permissions or ask an administrator.');return true;}
  const lines=[];for(const f of fundingSuggestions(s.allowed_funding,'')){const keys=await keyProviders(c,f.value==='guild'?'guild':'user',f.value==='guild'?guild:user);lines.push(f.name+': '+(modelSuggestions(s,'',f.value,keys).map(m=>m.name).join(', ')||'No compatible configured credential'));}
  await reply(lines.join('\n')+'\nPreferred payer: '+(pref[0]?.preferred_funding??'Server default')+'. Key presence does not guarantee provider availability.');return true;
 }
 const sub=i.options.getSubcommand();
 if(sub==='visibility'){const v=i.options.getString('mode',true);if(!['public','private','private-only'].includes(v)||!await liveAdmin(i)){await reply('Invalid setting or permission denied.');return true;}await c.db.rpc('m67_visibility',{p_guild:guild,p_mode:v});await reply('Response visibility saved: '+v+'.');return true;}
 if(sub==='view'){await reply(format(s));return true;}
 const patch:Record<string,unknown>={};
 let action='patch',target:string|null=null,value:string|null=null,rpm:number|null=null;
 if(sub==='enable'||sub==='disable')patch.enabled=sub==='enable';
 else if(sub==='funding'){patch.allowed_funding=i.options.getString('allowed',true);patch.funding_source=i.options.getString('default',true);}
 else if(sub==='prefix'){patch.prefix=i.options.getString('value',true);if(!(patch.prefix as string).trim())throw Error('Empty prefix');}
 else if(sub==='memory')patch.memory_enabled=i.options.getBoolean('enabled',true);
 else if(sub==='threads')patch.thread_mode=i.options.getString('mode',true);
 else if(sub==='instructions'){if(!i.options.getBoolean('confirm')){await reply('Set confirm:true to replace or clear instructions.');return true;}patch.system_instructions=i.options.getString('value')??'';if(Buffer.byteLength(patch.system_instructions as string)>4096||containsLikelyKey(patch.system_instructions as string)){await reply('Instructions are too long or appear to contain a credential. Never paste API keys here.');return true;}}
 else if(sub==='limits'){const k=i.options.getString('limit',true),v=i.options.getInteger('value',true),range=limitRanges[k as keyof typeof limitRanges];if(!range||v<range[0]||v>range[1]){await reply('Invalid limit. Allowed range: '+(range?.join('–')??'unknown'));return true;}patch[k]=v;}
 else if(sub==='clear-memory'){if(!i.options.getBoolean('confirm',true)){await reply('No history deleted.');return true;}action='clear-memory';}
 else if(sub==='channel'||sub==='role'||sub==='model'){
  const op=i.options.getString('action',true);
  if(op==='list'){
   if(sub==='role'){const rows=await rolePolicies(c,guild);await reply(rows.map(x=>'<@&'+x.role_id+'>: '+(x.allowed?'allow':'deny')+(x.requests_per_minute?' · '+x.requests_per_minute+'/min':'')).join('\n')||'No role policies.');}
   else await reply(sub==='channel'?(s?.allowed_channels.map(x=>'<#'+x+'>').join('\n')||'No allowed channels.'):(s?.model?'Default: '+s.provider+':'+s.model+'\nOptional: '+s.allowed_models.join(', '):'No model configured.'));
   return true;
  }
  action=sub+'-'+op;
  if(sub==='channel'){const selected=i.options.getChannel('channel');const ch=selected?await i.guild!.channels.fetch(selected.id,{force:true}):null;if(!ch||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(ch.type)){await reply('Choose a text or announcement channel in this server.');return true;}target=ch.id;}
  if(sub==='role'){const selected=i.options.getRole('role');const role=selected?await i.guild!.roles.fetch(selected.id,{force:true}):null;if(!role){await reply('Choose a role in this server.');return true;}target=role.id;rpm=i.options.getInteger('rpm');if(op!=='allow'&&rpm!==null){await reply('RPM only applies to allowed roles.');return true;}}
  if(sub==='model'){value=i.options.getString('model');const [p,m]=value?.split(':')??[];if(!isProvider(p)||!validModel(p,m)||value!==p+':'+m){await reply('Choose a supported model.');return true;}}
 }else throw Error('Unknown config command');
 if(!await liveAdmin(i)){await reply('Manage Server permission is required.');return true;}
 const result=await c.db.rpc<{ok:boolean;reason?:string}>('m65_config',{p_guild:guild,p_action:action,p_patch:patch,p_target:target,p_value:value,p_rpm:rpm});
 await reply(result.ok?'Saved. '+(sub==='prefix'&&!c.prefixEnabled?'Prefix is currently disabled by the hosting operator. ':'')+'Use /config view or /diagnose to review.':(result.reason??'Configuration rejected.'));
 return true;
}

const setupSteps=[['overview','Overview / review'],['funding','1 · Funding'],['credentials','2 · Provider credentials'],['model','3 · Default model'],['channel','4 · Allowed channels'],['role','5 · Allowed roles'],['memory','6 · Memory'],['threads','7 · Threads'],['limits','8 · Safety limits'],['enable','9 · Enable or disable']] as const;
function setupId(i:ChatInputCommandInteraction|Component,action:string){return 'ch:setup:'+i.user.id+':'+i.guildId+':'+action;}
function choices(i:ChatInputCommandInteraction|Component,action:string,values:{label:string;value:string}[]){return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId(setupId(i,action)).setPlaceholder('Select a value to save').addOptions(values));}
async function renderSetup(i:ChatInputCommandInteraction|Component,c:Context,step:string,notice=''){
 const guild=i.guildId!,s=await current(c,guild);
 const nav=new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId(setupId(i,'step')).setPlaceholder('Choose a setup step').addOptions(setupSteps.map(([value,label])=>({value,label,default:step===value}))));
 const rows:ActionRowBuilder<ButtonBuilder|StringSelectMenuBuilder|ChannelSelectMenuBuilder|RoleSelectMenuBuilder>[]=[nav];
 let desc='';
 if(step==='funding'){
  desc='Choose whose provider account pays. Personal keys belong to each member; server keys belong to this server. No automatic fallback.';
  rows.push(choices(i,'funding',[{label:'Personal only',value:'personal:personal'},{label:'Server only',value:'guild:guild'},{label:'Both · personal default',value:'both:personal'},{label:'Both · server default',value:'both:guild'}]));
 }else if(step==='credentials'){
  desc='Configure and verify provider credentials securely on the website. For server default funding, add a server key for the default model. Members using personal keys use their own dashboard. Never send a key in Discord.';
  rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(link('Server provider settings',dash(guild)+'#providers'),link('My provider settings',dash()+'#credentials')));
 }else if(step==='model'){
  desc='Choose a supported default model. The provider account must permit this model; configuration does not prove live access.';
  rows.push(choices(i,'model',modelChoices.map(x=>({label:x.name,value:x.value}))));
 }else if(step==='channel'){
  desc='Select one permitted text or announcement channel to add. Repeat for more channels. Remove with /config channel action:remove.';
  rows.push(new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(new ChannelSelectMenuBuilder().setCustomId(setupId(i,'channel')).setPlaceholder('Add an allowed channel').addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement).setMinValues(1).setMaxValues(1)));
 }else if(step==='role'){
  desc='Select one role to allow; this replaces any existing policy for that role. Deny rules override other allows. Use /config role for deny, remove or rate limits.';
  rows.push(new ActionRowBuilder<RoleSelectMenuBuilder>().addComponents(new RoleSelectMenuBuilder().setCustomId(setupId(i,'role')).setPlaceholder('Allow a role').setMinValues(1).setMaxValues(1)));
 }else if(step==='memory'){
  desc='Permit individual opt-in to five saved exchanges per scope, expiring after 24 hours. Turning this off clears saved server history.';
  rows.push(choices(i,'memory',[{label:'Allow individual opt-in',value:'on'},{label:'Disable and clear saved server history',value:'off'}]));
 }else if(step==='threads'){
  desc='Choose whether selected parent channels, their threads, or both can be used. Grant Send Messages in Threads separately.';
  rows.push(choices(i,'threads',[{label:'Channel only',value:'channel'},{label:'Channel and threads',value:'both'},{label:'Threads only',value:'threads'}]));
 }else if(step==='limits'){
  desc='Safe default limits apply to new settings. Existing limits are never reset by setup. Use /config limits to edit one field or use the dashboard.';
  rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(link('Server limits',dash(guild)+'#limits')));
 }else if(step==='enable'){
  desc='Review before enabling. Model, channels, role policy and valid funding are required. For server default funding, a server key must be configured. Enabling does not bypass release mode or the global kill switch.\n'+await check(c,i,s);
  rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(setupId(i,'enable')).setLabel('Enable inference').setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId(setupId(i,'disable')).setLabel('Disable inference').setStyle(ButtonStyle.Danger)));
 }else{
  desc='Configure Chromatic one step at a time using the menu. Each selection saves that setting immediately. Run /setup again to resume, or use /config for individual changes. No inference or provider credits are used by this wizard.\n\n'+await check(c,i,s);
  rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(link('Server dashboard',dash(guild)),link('Command guide',site+'/commands')));
 }
 const title=setupSteps.find(([key])=>key===step)?.[1]??'Overview';
 await i.editReply({embeds:[new EmbedBuilder().setColor(0x303030).setTitle('chromatic · Setup · '+title).setDescription((notice?notice+'\n\n':'')+desc).addFields({name:'Current settings',value:format(s).slice(0,1024)})],components:rows,allowedMentions:noMentions});
}
export async function handleSetupComponent(i:Component,c:Context){
 if(!i.customId.startsWith('ch:setup:'))return false;
 const [, ,owner,guild,action]=i.customId.split(':');
 if(owner!==i.user.id||guild!==i.guildId){await i.reply({content:'Run /setup to open your own menu.',flags:64});return true;}
 await i.deferUpdate();
 if(!await liveAdmin(i)){await i.editReply({content:'Manage Server permission is required. Run /setup after restoring access.',embeds:[],components:[]});return true;}
 if(action==='step'&&i.isStringSelectMenu()){const step=i.values[0];await renderSetup(i,c,setupSteps.some(([key])=>key===step)?step:'overview');return true;}
 let op='patch',target:string|null=null,value:string|null=null,patch:Record<string,unknown>={};
 if(action==='funding'&&i.isStringSelectMenu()){const [mode,payer]=i.values[0].split(':');if(!['both','personal','guild'].includes(mode)||!['personal','guild'].includes(payer))throw Error('Invalid funding');patch={allowed_funding:mode,funding_source:payer};}
 else if(action==='model'&&i.isStringSelectMenu()){value=i.values[0];if(!modelChoices.some(x=>x.value===value))throw Error('Invalid model');op='model-default';}
 else if(action==='channel'&&i.isChannelSelectMenu()){const ch=await i.guild!.channels.fetch(i.values[0],{force:true});if(!ch||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(ch.type))throw Error('Invalid channel');op='channel-add';target=ch.id;}
 else if(action==='role'&&i.isRoleSelectMenu()){const role=await i.guild!.roles.fetch(i.values[0],{force:true});if(!role)throw Error('Invalid role');op='role-allow';target=role.id;}
 else if(action==='memory'&&i.isStringSelectMenu()){if(!['on','off'].includes(i.values[0]))throw Error('Invalid memory mode');patch={memory_enabled:i.values[0]==='on'};}
 else if(action==='threads'&&i.isStringSelectMenu()){if(!['channel','both','threads'].includes(i.values[0]))throw Error('Invalid thread mode');patch={thread_mode:i.values[0]};}
 else if((action==='enable'||action==='disable')&&i.isButton()){patch={enabled:action==='enable'};}
 else throw Error('Invalid setup control');
 if(!await liveAdmin(i))throw Error('Permission changed');
 const result=await c.db.rpc<{ok:boolean;reason?:string}>('m65_config',{p_guild:guild,p_action:op,p_patch:patch,p_target:target,p_value:value,p_rpm:null});
 await renderSetup(i,c,action==='disable'?'enable':action,result.ok?'✓ Saved.':(result.reason??'Configuration rejected.'));
 return true;
}
