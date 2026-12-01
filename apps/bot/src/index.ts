import {Client,GatewayIntentBits,REST,Routes,SlashCommandBuilder} from 'discord.js';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {requireEnv} from '../../../packages/config/index.ts';
import {openai,ProviderError} from '../../../packages/providers/index.ts';
import {Database} from './db.ts';
import {chunks} from './policy.ts';
import {packTurn,unpackHistory,type StoredTurn,type Scope} from '../../../packages/encryption/memory.ts';
const envPath=fileURLToPath(new URL('../../../.env',import.meta.url));if(existsSync(envPath))process.loadEnvFile(envPath);
const token=requireEnv('DISCORD_BOT_TOKEN'), app=requireEnv('DISCORD_CLIENT_ID'), guild=requireEnv('CHROMATIC_TEST_GUILD_ID'), tester=requireEnv('CHROMATIC_TEST_USER_ID');
const secret=requireEnv('SUPABASE_SECRET_KEY'),url=requireEnv('SUPABASE_URL'),key=Buffer.from(requireEnv('CREDENTIAL_KEY_V1'),'base64');
if(!secret.startsWith('sb_secret_')||key.length!==32||!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url))throw new Error('Invalid server configuration');
const memoryKey=Buffer.from(requireEnv('MEMORY_KEY_V1'),'base64');
if(memoryKey.length!==32||memoryKey.equals(key))throw new Error('Invalid or reused memory encryption key');
const db=new Database(url,secret,key);
type Settings={enabled:boolean;model:string|null;prefix:string;allowed_channels:string[];system_instructions:string;input_limit:number;output_limit:number;cooldown_seconds:number;funding_source:string|null};
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent]});
const mentions={parse:[] as never[],repliedUser:false};
type Admission={ok:false;reason:string}|{ok:true;model:string;instructions:string;output_limit:number;funding:'personal'|'guild';reserved_tokens:number;history:StoredTurn[];remember:boolean};
function failure(stage:string,error:unknown){
 const e=error as {code?:unknown;status?:unknown;name?:unknown}|null;
 const name=e?.name;
 console.error('chromatic failure',{stage,name:typeof name==='string'&&['Error','TypeError','TimeoutError','AbortError','DiscordAPIError'].includes(name)?name:'other',code:typeof e?.code==='number'?e.code:undefined,status:typeof e?.status==='number'?e.status:undefined});
}
async function settings(){return (await db.rows<Settings>('guild_settings',{guild_id:guild}))[0];}
class RequestError extends Error{}
const denied:Record<string,string>={channel_or_guild:'The bot is disabled or this channel is not permitted.',role:'Your roles do not permit this request.',input_limit:'Your input exceeds the configured context budget.',funding:'This funding source is not permitted or configured.',cooldown:'Please wait for your cooldown to finish.',user_rate:'Your request rate limit has been reached.',role_rate:'A role request rate limit has been reached.',rate:'The server or service request limit has been reached.',concurrency:'An active request already occupies the available capacity.',token_budget:'The configured token budget has been reached.',duplicate:'This request was already handled.',stale:'This request is too old.'};
const providerMessages:Record<string,string>={key:'The selected API key was rejected. Update it in the dashboard.',balance:'The selected API account has insufficient credits.',throttle:'The provider is rate limiting requests. Try again later.',timeout:'The provider timed out. The request may still have incurred usage.',model:'The selected model is unavailable for this key.',provider:'The provider request failed.',usage:'The provider returned an incomplete response.'};
function userError(e:unknown){return e instanceof RequestError?e.message:e instanceof ProviderError?providerMessages[e.code]:'Request unavailable. Check configuration or try again.';}
async function finish(body:Record<string,unknown>){
 // Reconciliation is idempotent: repeat the identical payload once if the response was lost.
 try{return await db.rpc<boolean>('m5_finish',body);}catch{return await db.rpc<boolean>('m5_finish',body);}
}
async function infer(request:string,user:string,channel:string,roles:string[],prompt:string,source:string|null){
 if(user!==tester||!prompt.trim()||Buffer.byteLength(prompt,'utf8')>4096)throw new RequestError('Request unavailable or prompt too long.');
 const started=Date.now();let stage='quota admission',reserved=false,dispatched=false;let settlement:Record<string,unknown>|null=null;
 try{
 const a=await db.rpc<Admission>('m5_reserve',{p_request:request,p_guild:guild,p_user:user,p_channel:channel,p_roles:roles,p_prompt_bytes:Buffer.byteLength(prompt,'utf8'),p_funding:source});
 if(!a.ok)throw new RequestError(denied[a.reason]??'Request denied.');
 reserved=true;
 const scope:Scope={guild,channel,user,funding:a.funding};
 const history=unpackHistory(scope,a.history,memoryKey);
 const fullBudget=Buffer.byteLength(prompt,'utf8')+Buffer.byteLength(a.instructions,'utf8')+128+a.history.reduce((sum,t)=>sum+t.byte_budget,0)+a.output_limit;
 if(fullBudget!==a.reserved_tokens||fullBudget>8192)throw new Error('Invalid reservation');
 stage='credential retrieval';let credential:string;
 try{credential=await db.credential(a.funding,a.funding==='guild'?guild:user);}catch{throw new RequestError('The selected API key is unavailable. Configure it in the dashboard.');}
 if(Date.now()-started>20000)throw new RequestError('Request admission expired. Try again.');
 stage='OpenAI inference';dispatched=true;
 const result=await openai.infer(credential,a.model,prompt,a.instructions,a.output_limit,history);
 let turn:ReturnType<typeof packTurn>=null;
 if(a.remember)try{turn=packTurn(scope,request,prompt,result.answer,memoryKey);}catch(e){failure('memory encryption',e);}
 settlement={p_request:request,p_outcome:'success',p_input:result.inputTokens,p_output:result.outputTokens,p_latency:Date.now()-started,p_error:null,p_envelope:turn?.envelope??null,p_bytes:turn?.bytes??null};
 stage='quota reconciliation';
 if(!await finish(settlement))throw new Error('Reservation unavailable');
 return result.answer+'\n\n— '+(a.funding==='personal'?'Personal':'Server')+' API key';
 }catch(error){
 failure(stage,error);
 if(reserved)try{await finish(settlement??{p_request:request,p_outcome:dispatched?'failure':'release',p_input:0,p_output:0,p_latency:Date.now()-started,p_error:error instanceof ProviderError?error.code:null,p_envelope:null,p_bytes:null});}catch(e){failure('quota recovery',e);}
 throw error;
 }finally{console.info('Inference attempt finished',{durationMs:Date.now()-started});}
}
const command=new SlashCommandBuilder().setName('ask').setDescription('Ask chromatic').addStringOption(o=>o.setName('prompt').setDescription('Your question').setRequired(true).setMaxLength(4000)).addStringOption(o=>o.setName('funding').setDescription('Choose whose API key to use').addChoices({name:'Personal',value:'personal'},{name:'Server',value:'guild'}));
const memoryCommand=new SlashCommandBuilder().setName('memory').setDescription('Manage your optional conversation memory').addStringOption(o=>o.setName('mode').setDescription('Memory preference for this server').setRequired(true).addChoices({name:'On',value:'on'},{name:'Off',value:'off'}));
const resetCommand=new SlashCommandBuilder().setName('reset').setDescription('Clear your conversation memory in this channel');
client.on('interactionCreate',async i=>{
 if(!i.isChatInputCommand()||i.guildId!==guild||i.user.id!==tester)return;
 if(i.commandName==='memory'||i.commandName==='reset'){
  try{await i.deferReply({flags:64});const action=i.commandName==='reset'?'reset':i.options.getString('mode',true);const ok=await db.rpc<boolean>('m5_memory',{p_user:i.user.id,p_guild:guild,p_channel:i.channelId,p_action:action});await i.editReply(ok?(action==='on'?'Memory enabled for this server. Exchanges expire after 24 hours.':action==='off'?'Memory disabled and your server history cleared.':'Your memory in this channel was cleared.'):'Memory is not available on this server.');}catch(e){failure('memory command',e);if(i.deferred)await i.editReply('Memory update unavailable.').catch(()=>{});}return;
 }
 if(i.commandName!=='ask')return;
 let stage='interaction defer/member lookup';const started=Date.now();
 try{await i.deferReply();const member=await i.guild!.members.fetch({user:i.user.id,force:true});stage='inference';const answer=await infer('i:'+i.id,i.user.id,i.channelId,[...member.roles.cache.keys()],i.options.getString('prompt',true),i.options.getString('funding'));stage='Discord delivery';const parts=chunks(answer);await i.editReply({content:parts[0],allowedMentions:mentions});for(const part of parts.slice(1))await i.followUp({content:part,allowedMentions:mentions});console.info('Discord response delivered',{durationMs:Date.now()-started});}catch(error){failure(stage,error);if(i.deferred)await i.editReply({content:userError(error),allowedMentions:mentions}).catch(()=>{});}
});
client.on('messageCreate',async m=>{
 if(m.guildId!==guild||m.author.bot||m.webhookId||m.author.id!==tester)return;
 let stage='message settings';const started=Date.now();
 try{const s=await settings();if(!s?.enabled)return;const mention=new RegExp('^<@!?'+client.user!.id+'>');const match=m.content.match(mention);if(!match&&!m.content.startsWith(s.prefix))return;const prompt=m.content.slice(match?match[0].length:s.prefix.length).trim();stage='member lookup';const member=await m.guild!.members.fetch({user:m.author.id,force:true});stage='inference';const answer=await infer('m:'+m.id,m.author.id,m.channelId,[...member.roles.cache.keys()],prompt,null);stage='Discord delivery';for(const part of chunks(answer))await m.reply({content:part,allowedMentions:mentions});console.info('Discord response delivered',{durationMs:Date.now()-started});}catch(error){failure(stage,error);await m.reply({content:userError(error),allowedMentions:mentions}).catch(()=>{});}
});
client.once('clientReady',()=>{console.log('chromatic test bot online');const cleanup=()=>void db.rpc<boolean>('m5_cleanup',{}).catch(e=>failure('retention cleanup',e));cleanup();setInterval(cleanup,60000).unref();});
client.on('error',()=>console.error('Discord client error'));
async function start(){await new REST({version:'10'}).setToken(token).put(Routes.applicationGuildCommands(app,guild),{body:[command.toJSON(),memoryCommand.toJSON(),resetCommand.toJSON()]});await client.login(token);}
start().catch(error=>{failure('startup command registration/login',error);process.exitCode=1;client.destroy();});
