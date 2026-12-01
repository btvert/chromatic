import {Client,GatewayIntentBits,REST,Routes,SlashCommandBuilder} from 'discord.js';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {requireEnv} from '../../../packages/config/index.ts';
import {openai} from '../../../packages/providers/index.ts';
import {Database} from './db.ts';
import {allowed,chunks,funding} from './policy.ts';
const envPath=fileURLToPath(new URL('../../../.env',import.meta.url));if(existsSync(envPath))process.loadEnvFile(envPath);
const token=requireEnv('DISCORD_BOT_TOKEN'), app=requireEnv('DISCORD_CLIENT_ID'), guild=requireEnv('CHROMATIC_TEST_GUILD_ID'), tester=requireEnv('CHROMATIC_TEST_USER_ID');
const secret=requireEnv('SUPABASE_SECRET_KEY'),url=requireEnv('SUPABASE_URL'),key=Buffer.from(requireEnv('CREDENTIAL_KEY_V1'),'base64');
if(!secret.startsWith('sb_secret_')||key.length!==32||!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url))throw new Error('Invalid server configuration');
const db=new Database(url,secret,key);
type Settings={enabled:boolean;model:string|null;prefix:string;allowed_channels:string[];system_instructions:string;input_limit:number;output_limit:number;cooldown_seconds:number;funding_source:string|null};
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent]});
const mentions={parse:[] as never[],repliedUser:false};
let busy=false,last=0;
function failure(stage:string,error:unknown){
 const e=error as {code?:unknown;status?:unknown;name?:unknown}|null;
 const name=e?.name;
 console.error('chromatic failure',{stage,name:typeof name==='string'&&['Error','TypeError','TimeoutError','AbortError','DiscordAPIError'].includes(name)?name:'other',code:typeof e?.code==='number'?e.code:undefined,status:typeof e?.status==='number'?e.status:undefined});
}
async function settings(){return (await db.rows<Settings>('guild_settings',{guild_id:guild}))[0];}
async function infer(user:string,channel:string,roles:string[],prompt:string,source:string|null){
 if(user!==tester||busy)throw new Error('Not available');
 busy=true;
 const started=Date.now();let stage='settings';
 try{
 const s=await settings();if(!s?.enabled||!s.model||!s.allowed_channels.includes(channel))throw new Error('Not authorized');
 stage='role policy';
 const policies=await db.rows<{role_id:string;allowed:boolean}>('role_policies',{guild_id:guild});
 if(!allowed(roles,policies)||Date.now()-last<Math.max(10,s.cooldown_seconds)*1000)throw new Error('Not authorized');
 stage='prompt validation';
 if(!prompt.trim()||Buffer.byteLength(prompt,'utf8')>Math.min(4096,s.input_limit)||Buffer.byteLength(s.system_instructions,'utf8')>4096)throw new Error('Invalid prompt');
 stage='funding selection';
 const u=(await db.rows<{preferred_funding:string|null}>('user_settings',{user_id:user}))[0];
 const payer=funding(source,u?.preferred_funding??null,s.funding_source);
 stage='credential retrieval/decryption';
 const credential=await db.credential(payer,payer==='guild'?guild:user);
 stage='OpenAI inference';
 last=Date.now();return await openai.infer(credential,s.model,prompt,s.system_instructions,Math.min(1024,s.output_limit));
 }catch(error){failure(stage,error);throw error;}finally{busy=false;console.info('Inference attempt finished',{durationMs:Date.now()-started});}
}
const command=new SlashCommandBuilder().setName('ask').setDescription('Ask chromatic').addStringOption(o=>o.setName('prompt').setDescription('Your question').setRequired(true).setMaxLength(4000)).addStringOption(o=>o.setName('funding').setDescription('Choose whose API key to use').addChoices({name:'Personal',value:'personal'},{name:'Server',value:'guild'}));
client.on('interactionCreate',async i=>{
 if(!i.isChatInputCommand()||i.commandName!=='ask'||i.guildId!==guild)return;
 let stage='interaction defer/member lookup';const started=Date.now();
 try{await i.deferReply();const member=await i.guild!.members.fetch({user:i.user.id,force:true});stage='inference';const answer=await infer(i.user.id,i.channelId,[...member.roles.cache.keys()],i.options.getString('prompt',true),i.options.getString('funding'));stage='Discord delivery';const parts=chunks(answer);await i.editReply({content:parts[0],allowedMentions:mentions});for(const part of parts.slice(1))await i.followUp({content:part,allowedMentions:mentions});console.info('Discord response delivered',{durationMs:Date.now()-started});}catch(error){failure(stage,error);if(i.deferred)await i.editReply({content:'Request unavailable. Check configuration, permissions or cooldown.',allowedMentions:mentions}).catch(()=>{});}
});
client.on('messageCreate',async m=>{
 if(m.guildId!==guild||m.author.bot||m.webhookId||m.author.id!==tester)return;
 let stage='message settings';const started=Date.now();
 try{const s=await settings();if(!s?.enabled)return;const mention=new RegExp('^<@!?'+client.user!.id+'>');const match=m.content.match(mention);if(!match&&!m.content.startsWith(s.prefix))return;const prompt=m.content.slice(match?match[0].length:s.prefix.length).trim();stage='member lookup';const member=await m.guild!.members.fetch({user:m.author.id,force:true});stage='inference';const answer=await infer(m.author.id,m.channelId,[...member.roles.cache.keys()],prompt,null);stage='Discord delivery';for(const part of chunks(answer))await m.reply({content:part,allowedMentions:mentions});console.info('Discord response delivered',{durationMs:Date.now()-started});}catch(error){failure(stage,error);await m.reply({content:'Request unavailable. Check configuration, permissions or cooldown.',allowedMentions:mentions}).catch(()=>{});}
});
client.once('clientReady',()=>console.log('chromatic test bot online'));
client.on('error',()=>console.error('Discord client error'));
async function start(){await new REST({version:'10'}).setToken(token).put(Routes.applicationGuildCommands(app,guild),{body:[command.toJSON()]});await client.login(token);}
start().catch(error=>{failure('startup command registration/login',error);process.exitCode=1;client.destroy();});
