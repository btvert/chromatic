import {SlashCommandBuilder,SlashCommandSubcommandBuilder,PermissionFlagsBits,ChannelType,InteractionContextType} from 'discord.js';
import {models} from '../../../../packages/providers/catalog.ts';
export const limitRanges={input_limit:[256,8192],output_limit:[1,1024],context_limit:[256,8192],cooldown_seconds:[2,300],user_rpm:[1,30],guild_rpm:[1,120],guild_concurrency:[1,8],user_daily_tokens:[1024,200000],guild_daily_tokens:[1024,1000000]} as const;
export const modelChoices=Object.entries(models).flatMap(([p,ms])=>ms.map(m=>({name:p+' / '+m,value:p+':'+m})));
export const descriptions={
 help:'Explore Chromatic commands and getting started',setup:'Guided server setup and readiness checklist',ping:'Check bot responsiveness',status:'Check service and server readiness',about:'About Chromatic and its open-source license',invite:'Invite Chromatic to another server',support:'Get help with Chromatic',report:'Report abusive or inappropriate Chromatic output',verify:'Open live age and permission settings',consent:'Review or authorize AI and mandatory safety processing',dashboard:'Open your Chromatic dashboard',privacy:'Privacy, memory and data controls',models:'List permitted models and compatible funding options',profile:'Show your personal settings',keys:'Show configured providers without exposing keys',preferences:'Manage your personal preferences',usage:'View personal or server usage totals',diagnose:'Check server configuration without running inference',config:'Manage server settings and access'
} as const;
export const adminCommands=new Set(['setup','diagnose','config']);
const cmd=(name:string,description:string)=>new SlashCommandBuilder().setName(name).setDescription(description).setContexts(InteractionContextType.Guild);
const admin=(name:string,description:string)=>cmd(name,description).setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
const sub=(name:string,description:string)=>new SlashCommandSubcommandBuilder().setName(name).setDescription(description);
const actions=(['add','remove','list'] as const).map(x=>({name:x,value:x}));
export function extraCommands(){
 const out=Object.entries(descriptions).filter(([name])=>!['preferences','usage','config','consent'].includes(name)).map(([name,desc])=>adminCommands.has(name)?admin(name,desc):cmd(name,desc)).map(x=>x.toJSON());
 const preferences=cmd('preferences',descriptions.preferences).addStringOption(o=>o.setName('funding').setDescription('Preferred payer across servers').setRequired(true).addChoices({name:'Personal',value:'personal'},{name:'Server',value:'guild'},{name:'Use server default',value:'default'}));
 const usage=cmd('usage',descriptions.usage).addStringOption(o=>o.setName('scope').setDescription('Personal or server (Manage Server required)').addChoices({name:'Personal',value:'personal'},{name:'Server',value:'server'})).addIntegerOption(o=>o.setName('days').setDescription('Reporting period').addChoices({name:'24 hours',value:1},{name:'7 days',value:7},{name:'30 days',value:30}));
 const config=admin('config',descriptions.config)
 .addSubcommand(sub('view','View current settings'))
 .addSubcommand(sub('enable','Enable inference after readiness checks'))
 .addSubcommand(sub('disable','Disable inference'))
 .addSubcommand(sub('channel','Add, remove or list permitted channels').addStringOption(o=>o.setName('action').setDescription('Action').setRequired(true).addChoices(...actions)).addChannelOption(o=>o.setName('channel').setDescription('Text or announcement channel').addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement)))
 .addSubcommand(sub('role','Allow, deny, remove or list role policies').addStringOption(o=>o.setName('action').setDescription('Action').setRequired(true).addChoices(...['allow','deny','remove','list'].map(x=>({name:x,value:x})))).addRoleOption(o=>o.setName('role').setDescription('Role')).addIntegerOption(o=>o.setName('rpm').setDescription('Optional role requests per minute for allow').setMinValue(1).setMaxValue(120)))
 .addSubcommand(sub('model','Set default, add, remove or list models').addStringOption(o=>o.setName('action').setDescription('Action').setRequired(true).addChoices(...['default','add','remove','list'].map(x=>({name:x,value:x})))).addStringOption(o=>o.setName('model').setDescription('Provider and model').addChoices(...modelChoices)))
 .addSubcommand(sub('funding','Set allowed and default payer together').addStringOption(o=>o.setName('allowed').setDescription('Allowed payer').setRequired(true).addChoices(...['both','personal','guild'].map(x=>({name:x,value:x})))).addStringOption(o=>o.setName('default').setDescription('Default payer').setRequired(true).addChoices(...['personal','guild'].map(x=>({name:x,value:x})))))
 .addSubcommand(sub('prefix','Change custom prefix (requires intent)').addStringOption(o=>o.setName('value').setDescription('Prefix').setRequired(true).setMinLength(1).setMaxLength(32)))
 .addSubcommand(sub('memory','Permit member memory opt-in').addBooleanOption(o=>o.setName('enabled').setDescription('Permit memory').setRequired(true)))
 .addSubcommand(sub('instructions','Set or clear persistent system instructions').addStringOption(o=>o.setName('value').setDescription('Instructions; omit to clear').setMaxLength(4000)).addBooleanOption(o=>o.setName('confirm').setDescription('Confirm replacing or clearing instructions').setRequired(false)))
 .addSubcommand(sub('limits','Set a single safety limit').addStringOption(o=>o.setName('limit').setDescription('Limit').setRequired(true).addChoices(...Object.keys(limitRanges).map(x=>({name:x,value:x})))).addIntegerOption(o=>o.setName('value').setDescription('New value').setRequired(true).setMinValue(1).setMaxValue(1000000)))
 .addSubcommand(sub('threads','Set behavior for permitted parent channels').addStringOption(o=>o.setName('mode').setDescription('Thread access').setRequired(true).addChoices({name:'Channel only',value:'channel'},{name:'Channel and threads',value:'both'},{name:'Threads only',value:'threads'})))
 .addSubcommand(sub('visibility','Configure AI response visibility').addStringOption(o=>o.setName('mode').setDescription('Response visibility').setRequired(true).addChoices({name:'Public by default',value:'public'},{name:'Private by default',value:'private'},{name:'Private only',value:'private-only'})))
 .addSubcommand(sub('clear-memory','Clear all saved server history, not Discord messages').addBooleanOption(o=>o.setName('confirm').setDescription('Confirm deletion').setRequired(true)));
 const consent=cmd('consent',descriptions.consent).addBooleanOption(o=>o.setName('accept').setDescription('True: authorize OpenAI safety checks and selected-provider inference; false: withdraw'));
 return [...out,preferences.toJSON(),usage.toJSON(),config.toJSON(),consent.toJSON()];
}
