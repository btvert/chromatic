import {Client,GatewayIntentBits,REST,Routes,SlashCommandBuilder,type AutocompleteInteraction,ActivityType,InteractionContextType,PermissionFlagsBits} from 'discord.js';
import {createServer} from 'node:http';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {requireEnv} from '../../../packages/config/index.ts';
import {ProviderError} from '../../../packages/providers/index.ts';
import {inferDirect} from '../../../packages/providers/direct.ts';
import {providerNames,validModel,type ProviderId,type ProviderCredential} from '../../../packages/providers/catalog.ts';
import {modeAllows,parseMode} from '../../../packages/config/runtime.ts';
import {Database} from './db.ts';
import {extraCommands} from './commands/catalog.ts';
import {handleExtra,handleHelpSelect,handleSetupComponent} from './commands/experience.ts';
import {liveAccess,eligibilityMessage} from './eligibility.ts';
import {allowsAudience,checkUnchanged,inferenceInstructions,type LiveAccess} from '../../../packages/moderation/live-eligibility.ts';
import {delivery,type Visibility} from '../../../packages/moderation/age.ts';
import {moderationInputs} from '../../../packages/moderation/index.ts';
import {noteSafetyAvailability,prefixFailure} from './safety-health.ts';
import {safetyDiagnostic} from '../../../packages/moderation/diagnostics.ts';
import {evaluateSafety,safetyDelivery,SAFETY_POLICY_VERSION,type SafetyDecision,type SafetyContent,type Stage} from '../../../packages/moderation/context.ts';
import {chunks,containsLikelyKey} from './policy.ts';
import {formatResponse} from './response-length.ts';
import {deliverSlashResponse,publicResponseAllowed,responseAudience,DeliveryWithheld} from './response-delivery.ts';
import {admissionModel,fundingPermitted,fundingSuggestions,maySuggest,modelSuggestions,type SuggestionSettings,type SuggestionRole,type Suggestion} from './suggestions.ts';
import {packTurn,unpackHistory,type StoredTurn,type Scope} from '../../../packages/encryption/memory.ts';
const envPath=fileURLToPath(new URL('../../../.env',import.meta.url));if(existsSync(envPath))process.loadEnvFile(envPath);
const token=requireEnv('DISCORD_BOT_TOKEN'), app=requireEnv('DISCORD_CLIENT_ID'), mode=parseMode(process.env.CHROMATIC_MODE),testGuild=process.env.CHROMATIC_TEST_GUILD_ID??'',tester=process.env.CHROMATIC_TEST_USER_ID??'';
const betaGuilds=(process.env.CHROMATIC_BETA_GUILD_IDS??'').split(',').map(x=>x.trim()).filter(Boolean);if(mode==='preview'&&(!/^\d{1,20}$/.test(testGuild)||!/^\d{1,20}$/.test(tester)))throw new Error('Invalid preview IDs');if(mode==='beta'&&(!betaGuilds.length||betaGuilds.some(x=>!/^\d{1,20}$/.test(x))))throw new Error('Invalid beta allowlist');
const prefixEnabled=process.env.CHROMATIC_PREFIX_ENABLED!=='false'&&mode==='preview'||process.env.CHROMATIC_PREFIX_ENABLED==='true';
const allowed=(guild:string,user:string)=>modeAllows(mode,guild,user,testGuild,tester,betaGuilds);
let active=0,activeSuggestions=0,stopping=false,lastDbSuccess=0;
const secret=requireEnv('SUPABASE_SECRET_KEY'),url=requireEnv('SUPABASE_URL'),key=Buffer.from(requireEnv('CREDENTIAL_KEY_V1'),'base64');
if(!secret.startsWith('sb_secret_')||key.length!==32||!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url))throw new Error('Invalid server configuration');
const memoryKey=Buffer.from(requireEnv('MEMORY_KEY_V1'),'base64');
if(memoryKey.length!==32||memoryKey.equals(key))throw new Error('Invalid or reused memory encryption key');
const db=new Database(url,secret,key);
type Settings={enabled:boolean;model:string|null;prefix:string;allowed_channels:string[];system_instructions:string;input_limit:number;output_limit:number;cooldown_seconds:number;funding_source:string|null;thread_mode?:string;response_visibility?:Visibility};
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,...(prefixEnabled?[GatewayIntentBits.MessageContent]:[])]});
const mentions={parse:[] as never[],repliedUser:false};
type Admission={ok:false;reason:string}|{ok:true;model:string;provider:ProviderId;instructions:string;custom_instructions:string;output_limit:number;response_char_limit?:number;funding:'personal'|'guild';reserved_tokens:number;history:StoredTurn[];remember:boolean};
function failure(stage:string,error:unknown){
 const e=error as {code?:unknown;status?:unknown;name?:unknown}|null;
 const name=e?.name;
 console.error('chromatic failure',{stage,name:typeof name==='string'&&['Error','TypeError','TimeoutError','AbortError','DiscordAPIError'].includes(name)?name:'other',code:typeof e?.code==='number'?e.code:undefined,status:typeof e?.status==='number'?e.status:undefined});
}
async function settings(guild:string){return (await db.rows<Settings>('guild_settings',{guild_id:guild}))[0];}
class RequestError extends Error{}
async function visibility(guild:string):Promise<Visibility>{const s=await settings(guild);if(!s||!s.response_visibility||!['public','private','private-only'].includes(s.response_visibility))throw new RequestError('Response settings unavailable.');return s.response_visibility;}
const denied:Record<string,string>={eligibility:'Age or permission status changed. Use /verify to review your permissions and retry.',visibility:'This server requires a different response visibility. Use /ask or retry.',consent:'Before using AI, review /privacy and run /consent to authorize safety processing by OpenAI and inference by your selected provider.',suspended:'Hosted inference is suspended for this account or server. Contact support@chromatic.bot to appeal.',not_configured:'This server is not configured. Ask a manager to run /setup.',guild_disabled:'AI inference is disabled on this server. Ask a manager to run /setup.',channel:'This channel or thread is not permitted. Use /status or ask a manager.',channel_or_guild:'Check /status or ask a manager to run /setup.',role:'Your roles do not permit this request.',input_limit:'Your input exceeds the configured context budget.',funding:'This funding source is not permitted or configured.',cooldown:'Please wait for your cooldown to finish.',user_rate:'Your request rate limit has been reached.',role_rate:'A role request rate limit has been reached.',rate:'The server or service request limit has been reached.',concurrency:'An active request already occupies the available capacity.',token_budget:'The configured token budget has been reached.',duplicate:'This request was already handled.',stale:'This request is too old.',model:'This model is not permitted or available.',service_disabled:'Inference is temporarily disabled by the service operator.'};
const providerMessages:Record<string,string>={key:'The selected API key was rejected. Update it in the dashboard.',balance:'The selected API account has insufficient credits.',throttle:'The provider is rate limiting requests. Try again later.',timeout:'The provider timed out. The request may still have incurred usage.',model:'The selected model is unavailable for this key.',provider:'The provider request failed.',usage:'The provider returned an incomplete response.'};
function userError(e:unknown){return e instanceof RequestError?e.message:e instanceof ProviderError?providerMessages[e.code]:'Request unavailable. Check configuration or try again.';}
async function finish(body:Record<string,unknown>,sessionId:string|null){
 body={...body,p_session:sessionId};
 // Reconciliation is idempotent: repeat the identical payload once if the response was lost.
 try{return await db.rpc<boolean>('m610_finish',body);}catch{return await db.rpc<boolean>('m610_finish',body);}
}
async function recordSafety(request:string,stage:'input'|'output',outcome:'blocked'|'unavailable'|'credential',categories:string[]=[]){
 try{await db.rpc<boolean>('m66_event',{p_request:request,p_stage:stage,p_outcome:outcome,p_categories:categories});}catch(e){failure('moderation metadata',e);}
}
async function safetyCheck(request:string,stage:Stage,content:SafetyContent,adultCommand=false):Promise<SafetyDecision>{
 const start=Date.now();let verdict:SafetyDecision;
 try{verdict=await evaluateSafety(process.env.CHROMATIC_MODERATION_API_KEY,stage,content);}catch(error){
  noteSafetyAvailability(false);
  console.info('Safety decision',{request,stage,policy:SAFETY_POLICY_VERSION,profile:adultCommand?'verified-adult-private':'age-appropriate',decision:'unavailable',...safetyDiagnostic(error),latencyMs:Date.now()-start});
  await recordSafety(request,stage,'unavailable');
  throw new RequestError('Safety checks are temporarily unavailable. No unverified response will be delivered. '+(stage==='output'?'The provider may have charged for this request.':'Try again later.'));
 }
 noteSafetyAvailability(true);
 console.info('Safety decision',{request,stage,policy:SAFETY_POLICY_VERSION,profile:adultCommand?'verified-adult-private':'age-appropriate',decision:verdict.audience==='general'?'allow':verdict.audience==='adult'?'age-restricted':'blocked',source:verdict.source,reason:verdict.reason,flagSources:verdict.flagSources??[],historyOmitted:verdict.historyOmitted===true,categories:verdict.categories,latencyMs:Date.now()-start});
 if(verdict.audience==='none'||verdict.audience==='adult'&&!adultCommand)await recordSafety(request,stage,'blocked',verdict.categories);
 return verdict;
}
async function recheck(guild:string,user:string){
 if(stopping||process.env.CHROMATIC_INFERENCE_DISABLED==='true')throw new RequestError('Inference temporarily unavailable.');
 const gate=await db.rpc<string>('m66_gate',{p_guild:guild,p_user:user});
 if(gate!=='ok')throw new RequestError(denied[gate]??'Inference unavailable.');
}
async function checkAccess(user:string,adultCommand:boolean){try{return await liveAccess(db,user,adultCommand);}catch(error){throw new RequestError(eligibilityMessage(error));}}
async function verifyAccess(guild:string,user:string,before:LiveAccess,adultCommand:boolean,usedMemory:boolean){
 await recheck(guild,user);
 try{const now=await liveAccess(db,user,adultCommand);checkUnchanged(before,now,adultCommand,usedMemory);const gate=await db.rpc<string>('m610_gate',{p_user:user,p_session:now.sessionId,p_adult:adultCommand,p_memory:usedMemory});if(gate!=='ok')throw Error('Eligibility changed');}catch(error){throw new RequestError(eligibilityMessage(error));}
}
async function infer(request:string,guild:string,user:string,channel:string,roles:string[],prompt:string,source:string|null,choice:string|null=null,parent:string|null=null,privateReply:boolean|null=null,adultCommand=false){
 if(stopping||process.env.CHROMATIC_INFERENCE_DISABLED==='true'||!allowed(guild,user)||!prompt.trim()||Buffer.byteLength(prompt,'utf8')>4096)throw new RequestError('Request unavailable or prompt too long.');
 if(containsLikelyKey(prompt))throw new RequestError('Possible API credential detected. Never submit keys as prompts. Rotate any key posted publicly and use /keys.');
 const slash=request.startsWith('i:');if(adultCommand&&!slash)throw new RequestError('Use /ask-adult in an age-restricted channel.');
 const access=await checkAccess(user,adultCommand);
 if(adultCommand)privateReply=true;
 const initialMode=await visibility(guild);const initialDelivery=delivery(initialMode,privateReply,false,true,true,slash);if(initialDelivery==='use-slash')throw new RequestError('Use /ask for private responses.');const privateMemory=initialDelivery==='private';
 const started=Date.now();let stage='quota admission',reserved=false,dispatched=false;let settlement:Record<string,unknown>|null=null;
 try{
 const a=await db.rpc<Admission>('m610_reserve',{p_session:access.sessionId,p_adult:adultCommand,p_memory:access.memory&&!privateMemory,p_request:request,p_guild:guild,p_user:user,p_channel:channel,p_roles:roles,p_prompt_bytes:Buffer.byteLength(prompt,'utf8'),p_funding:source,p_choice:choice,p_parent:parent,p_private:privateMemory});
 if(!a.ok)throw new RequestError(denied[a.reason]??'Request denied.');
 reserved=true;
 if(!validModel(a.provider,a.model))throw new RequestError('This model is not permitted or available.');
 const scope:Scope={guild,channel,user,funding:a.funding,provider:a.provider};
 const history=unpackHistory(scope,a.history,memoryKey);
 const fullBudget=Buffer.byteLength(prompt,'utf8')+Buffer.byteLength(a.instructions,'utf8')+128+a.history.reduce((sum,t)=>sum+t.byte_budget,0)+a.output_limit;
 if(fullBudget!==a.reserved_tokens||fullBudget>8192)throw new Error('Invalid reservation');
 stage='input moderation';
 const parts=moderationInputs(prompt,a.custom_instructions,history);
 if(parts.some(containsLikelyKey)){await recordSafety(request,'input','credential');throw new RequestError('Possible credential in prompt, instructions or context. Remove it and clear saved memory if needed.');}
 let safetyContent:SafetyContent={prompt,instructions:a.custom_instructions,history};
 const input=await safetyCheck(request,'input',safetyContent,adultCommand);
 if(input.audience==='adult'&&!adultCommand&&access.adult)throw new RequestError('This topic requires /ask-adult in an age-restricted channel. No AI inference was sent.');
 if(!allowsAudience(input.audience,adultCommand,access))throw new RequestError(input.categories.some(c=>c.startsWith('self-harm'))?'This request was blocked by safety checks. If you are in immediate danger, contact local emergency services or someone you trust.':'This request was blocked by Chromatic safety checks. No AI inference was sent. Contact support@chromatic.bot if you believe this is an error.');
 // A context-isolated request never reads the omitted turns at inference/output or saves a new turn.
 const effectiveHistory=input.historyOmitted?[]:history;
 const usedMemory=a.remember&&!input.historyOmitted;
 if(input.historyOmitted)safetyContent={...safetyContent,history:effectiveHistory};
 stage='credential retrieval';let credential:ProviderCredential;
 try{credential=await db.credential(a.funding,a.funding==='guild'?guild:user,a.provider);}catch{throw new RequestError('The selected API key is unavailable. Use /keys for personal keys or ask a server manager to configure a server key.');}
 await verifyAccess(guild,user,access,adultCommand,usedMemory);
 if(Date.now()-started>40000)throw new RequestError('Request admission expired. Try again.');
 stage='provider inference';dispatched=true;
 const result=await inferDirect(a.provider,credential,a.model,prompt,inferenceInstructions(a.instructions,adultCommand),a.output_limit,effectiveHistory);
 // Record known provider charges even if output moderation fails or consent is revoked.
 settlement={p_request:request,p_outcome:'success',p_input:result.inputTokens,p_output:result.outputTokens,p_latency:Date.now()-started,p_error:null,p_envelope:null,p_bytes:null};
 stage='output moderation';
 if(containsLikelyKey(result.answer)){await recordSafety(request,'output','credential');throw new RequestError('The response was withheld because it may contain a credential. Provider charges may apply.');}
 let output=await safetyCheck(request,'output',{...safetyContent,answer:result.answer},adultCommand);
 if(output.audience==='adult'&&!adultCommand&&access.adult)throw new RequestError('This response requires /ask-adult in an age-restricted channel. Provider charges may apply.');
 if(!allowsAudience(output.audience,adultCommand,access))throw new RequestError('The response was withheld by Chromatic safety checks. Provider charges may apply. Contact support@chromatic.bot to raise a concern.');
 const footer='\n\n— '+(a.funding==='personal'?'Personal':'Server')+' API key · '+providerNames[a.provider]+' / '+a.model;
 const display=formatResponse(result.answer,footer,a.response_char_limit);
 if(display.truncated){
  const shortened=await safetyCheck(request,'output',{...safetyContent,answer:display.body},adultCommand);
  if(!allowsAudience(shortened.audience,adultCommand,access))throw new RequestError('The shortened response was withheld by Chromatic safety checks. Provider charges may apply.');
  if(responseAudience(output,shortened)==='adult')output={...output,audience:'adult'};
 }
 await verifyAccess(guild,user,access,adultCommand,usedMemory);
 const finalDelivery=safetyDelivery(await visibility(guild),privateMemory?true:privateReply,adultCommand&&access.adult,input,output,slash);if(finalDelivery==='use-slash'||finalDelivery==='withhold')throw new RequestError('Response visibility changed. Use /ask. Provider charges may apply.');
 let turn:ReturnType<typeof packTurn>=null;
 if(usedMemory&&finalDelivery==='public')try{turn=packTurn(scope,request,prompt,display.body,memoryKey);}catch(e){failure('memory encryption',e);}
 settlement={p_request:request,p_outcome:'success',p_input:result.inputTokens,p_output:result.outputTokens,p_latency:Date.now()-started,p_error:null,p_envelope:turn?.envelope??null,p_bytes:turn?.bytes??null};
 stage='quota reconciliation';
 if(!await finish(settlement,access.sessionId))throw new Error('Reservation unavailable');
 await verifyAccess(guild,user,access,adultCommand,usedMemory);
 return {access,adultCommand,usedMemory,answer:display.text,private:finalDelivery==='private',audience:responseAudience(input,output)};
 }catch(error){
 failure(stage,error);
 if(reserved)try{await finish(settlement??{p_request:request,p_outcome:dispatched?'failure':'release',p_input:0,p_output:0,p_latency:Date.now()-started,p_error:error instanceof ProviderError?error.code:null,p_envelope:null,p_bytes:null},access.sessionId);}catch(e){failure('quota recovery',e);}
 throw error;
 }finally{console.info('Inference attempt finished',{durationMs:Date.now()-started});}
}
const command=new SlashCommandBuilder().setName('ask').setDescription('Ask chromatic').setContexts(InteractionContextType.Guild).addStringOption(o=>o.setName('prompt').setDescription('Your question').setRequired(true).setMaxLength(4000)).addStringOption(o=>o.setName('funding').setDescription('Choose a permitted API key source').setAutocomplete(true).setMaxLength(16)).addStringOption(o=>o.setName('model').setDescription('Choose the server default or an allowed model').setAutocomplete(true).setMaxLength(100)).addBooleanOption(o=>o.setName('private').setDescription('Only you see the response; no saved memory is used or stored'));
const adultCommand=new SlashCommandBuilder().setName('ask-adult').setDescription('Private AI conversation for verified adults in age-restricted channels').setNSFW(true).setContexts(InteractionContextType.Guild).addStringOption(o=>o.setName('prompt').setDescription('Your question').setRequired(true).setMaxLength(4000)).addStringOption(o=>o.setName('funding').setDescription('Choose a permitted API key source').setAutocomplete(true).setMaxLength(16)).addStringOption(o=>o.setName('model').setDescription('Choose the server default or an allowed model').setAutocomplete(true).setMaxLength(100));
const memoryCommand=new SlashCommandBuilder().setName('memory').setDescription('Manage your optional conversation memory').setContexts(InteractionContextType.Guild).addStringOption(o=>o.setName('mode').setDescription('Memory preference for this server').setRequired(true).addChoices({name:'On',value:'on'},{name:'Off',value:'off'},{name:'Status',value:'status'},{name:'Clear server history',value:'clear'}));
const resetCommand=new SlashCommandBuilder().setName('reset').setDescription('Clear your conversation memory in this channel').setContexts(InteractionContextType.Guild);
// Autocomplete reads only current policy and, when selected, the payer's provider metadata.
async function autocomplete(i:AutocompleteInteraction){
 if(i.commandName!=='ask'&&i.commandName!=='ask-adult'){await i.respond([]).catch(()=>{});return;}
 const guild=i.guildId;
 if(!guild||!allowed(guild,i.user.id)||stopping||process.env.CHROMATIC_INFERENCE_DISABLED==='true'||activeSuggestions>=8){
  await i.respond([]).catch(()=>{});return;
 }
 activeSuggestions++;
 let choices:Suggestion[]=[];
 try{
  const focused=i.options.getFocused(true);
  if(focused.name==='funding'||focused.name==='model'){
   const memberRoles=i.inCachedGuild()?[...i.member.roles.cache.keys()]:i.inRawGuild()?i.member.roles:null;
   if(memberRoles){
    const roles=[...new Set([guild,...memberRoles])];
    // Discord requires a prompt response; share a short deadline across all reads.
    const signal=AbortSignal.timeout(1700);
    const opts={signal,quiet:true};
    const [settings,policies,service,ch]=await Promise.all([
     db.rows<SuggestionSettings&{thread_mode:string}>('guild_settings',{guild_id:guild},{...opts,select:'enabled,allowed_channels,allowed_funding,provider,model,allowed_models,thread_mode'}),
     db.rows<SuggestionRole>('role_policies',{guild_id:guild},{...opts,select:'role_id,allowed'}),
     db.rows<{inference_enabled:boolean}>('service_controls',{singleton:'true'},{...opts,select:'inference_enabled'}),
     Promise.resolve(i.channel)
    ]);
    const s=settings[0];
    const parent=ch?.isThread()?ch.parentId:null;
    if(settings.length===1&&ch&&(!ch.isThread()||parent)&&(parent?s.thread_mode!=='channel':s.thread_mode!=='threads')&&maySuggest(s,parent??i.channelId??'',roles,policies,service.length===1&&service[0].inference_enabled===true)){
     if(focused.name==='funding')choices=fundingSuggestions(s.allowed_funding,focused.value);
     else{
      const fundingValue=i.options.get('funding')?.value;
      const selected=typeof fundingValue==='string'&&fundingValue!==''?fundingValue:null;
      if(selected===null)choices=modelSuggestions(s,focused.value,null);
      else if(fundingPermitted(s.allowed_funding,selected)){
       const metadata=await db.rows<{provider:string;key_version:number}>('credentials',{[selected==='guild'?'guild_id':'user_id']:selected==='guild'?guild:i.user.id},{...opts,select:'provider,key_version'});
       choices=modelSuggestions(s,focused.value,selected,new Set(metadata.filter(row=>row.key_version===1).map(row=>row.provider)));
      }
     }
    }
   }
  }
 }catch(error){failure('command autocomplete',error);choices=[];}
 try{await i.respond(stopping?[]:choices);}catch(error){failure('autocomplete response',error);}finally{activeSuggestions--;}
}
const experience=()=>({db,client,app,mode,prefixEnabled,serviceDisabled:process.env.CHROMATIC_INFERENCE_DISABLED==='true'});
client.on('interactionCreate',async i=>{
 if(i.isAutocomplete()){await autocomplete(i);return;}
 if(!i.isChatInputCommand()&&!i.isStringSelectMenu()&&!i.isChannelSelectMenu()&&!i.isRoleSelectMenu()&&!i.isButton())return;
 if(!i.guildId||!allowed(i.guildId,i.user.id)||stopping){if(i.isRepliable())await i.reply({content:stopping?'Chromatic is restarting. Try again shortly.':'Chromatic is not available in this context during the current release mode.',flags:64}).catch(()=>{});return;}
 const guild=i.guildId;
 if(!i.isChatInputCommand()){if(active>=32){await i.reply({content:'Service busy. Try again shortly.',flags:64}).catch(()=>{});return;}active++;try{if(await handleSetupComponent(i,experience()))return;if(i.isStringSelectMenu()&&await handleHelpSelect(i,experience()))return;await i.reply({content:'This control is no longer available. Run /help or /setup.',flags:64});}catch(e){failure('command component',e);if(i.deferred||i.replied)await i.followUp({content:'Could not complete this action. Run /help or /setup again.',flags:64}).catch(()=>{});else await i.reply({content:'Run /help or /setup to reopen this menu.',flags:64}).catch(()=>{});}finally{active--;}return;}
 if(active>=32){await i.reply({content:'Service busy. Try again shortly.',flags:64}).catch(()=>{});return;}active++;
 try{
 if(await handleExtra(i,experience()))return;
 if(i.commandName==='memory'||i.commandName==='reset'){
  try{await i.deferReply({flags:64});const action=i.commandName==='reset'?'reset':i.options.getString('mode',true);if(action==='status'){const [s,p]=await Promise.all([db.rows<{memory_enabled:boolean}>('guild_settings',{guild_id:guild},{select:'memory_enabled'}),db.rows<{enabled:boolean}>('memory_preferences',{guild_id:guild,user_id:i.user.id},{select:'enabled'})]);await i.editReply('Server allows memory: '+Boolean(s[0]?.memory_enabled)+'\nYour opt-in: '+Boolean(p[0]?.enabled)+'\nUp to five exchanges per conversation/payer/provider, expire after 24 hours. /reset clears this conversation only; private /ask never uses memory. Discord messages are not deleted.');return;}const ok=await db.rpc<boolean>('m5_memory',{p_user:i.user.id,p_guild:guild,p_channel:i.channelId,p_action:action});await i.editReply(ok?(action==='on'?'Memory enabled for this server. Exchanges expire after 24 hours.':action==='off'?'Memory disabled and your server history cleared.':action==='clear'?'Your saved memory for this server was cleared; preference unchanged.':'Your memory in this channel was cleared.'):'Memory is not available on this server.');}catch(e){failure('memory command',e);if(i.deferred)await i.editReply('Memory update unavailable.').catch(()=>{});}return;
 }
 if(i.commandName!=='ask'&&i.commandName!=='ask-adult'){await i.reply({content:'Command unavailable. Use /help.',flags:64});return;}
 let stage='interaction defer/member lookup';const started=Date.now();
 try{const isAdult=i.commandName==='ask-adult';const privateReply=isAdult?true:i.options.getBoolean('private');await i.deferReply({flags:64});const member=await i.guild!.members.fetch({user:i.user.id,force:true});const ch=await i.guild!.channels.fetch(i.channelId,{force:true});if(!ch||ch.isThread()&&!ch.parentId)throw new RequestError('Channel unavailable.');
 const ageChannel=async()=>{const current=await i.guild!.channels.fetch(i.channelId,{force:true});if(!current)return false;const base=current.isThread()&&current.parentId?await i.guild!.channels.fetch(current.parentId,{force:true}):current;return !!base&&'nsfw' in base&&base.nsfw===true;};
 if(isAdult&&!await ageChannel())throw new RequestError('Use /ask-adult only in a Discord age-restricted channel.');const me=i.guild!.members.me??await i.guild!.members.fetchMe();if(!ch.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,ch.isThread()?PermissionFlagsBits.SendMessagesInThreads:PermissionFlagsBits.SendMessages]))throw new RequestError('The bot lacks channel or thread permissions. Ask a manager to run /diagnose.');stage='inference';const answer=await infer('i:'+i.id,guild,i.user.id,i.channelId,[...member.roles.cache.keys()],i.options.getString('prompt',true),i.options.getString('funding'),admissionModel(i.options.getString('model')),ch.isThread()?ch.parentId:null,privateReply,isAdult);stage='Discord delivery';const parts=chunks(answer.answer);
 try{await deliverSlashResponse(answer,parts,privateReply,{
  mode:()=>visibility(guild),recheck:async()=>{if(isAdult&&!await ageChannel())throw new RequestError('Age-restricted channel status changed. Response withheld.');await verifyAccess(guild,i.user.id,answer.access,answer.adultCommand,answer.usedMemory);},
  privateFirst:part=>i.editReply({content:part,allowedMentions:mentions}),
  privateNext:part=>i.followUp({content:part,allowedMentions:mentions,flags:64}),
  publicSend:async part=>{if(!i.channel?.isSendable())throw new RequestError('Channel unavailable.');await i.channel.send({content:part,allowedMentions:mentions});},
  clearDeferred:()=>i.deleteReply(),
  cleanupFailure:error=>failure('Discord acknowledgement cleanup',error)
 });}catch(error){if(error instanceof DeliveryWithheld)throw new RequestError('Response visibility changed or requires a private response. Remaining content withheld. Provider charges may apply.');throw error;}
 console.info('Discord response delivered',{durationMs:Date.now()-started});}catch(error){failure(stage,error);if(i.deferred){if(i.ephemeral)await i.editReply({content:userError(error),allowedMentions:mentions}).catch(()=>{});else{try{await i.editReply({content:'Request unavailable. Details sent privately.',allowedMentions:mentions});await i.followUp({content:userError(error),flags:64,allowedMentions:mentions});await i.deleteReply();}catch{await i.editReply({content:'Request unavailable. Use /status for help.',allowedMentions:mentions}).catch(()=>{});}}}}
 }catch(e){failure('command execution',e);const content='Could not complete this command. Check /status or try again.';if(i.deferred||i.replied)await i.editReply({content,allowedMentions:mentions}).catch(()=>{});else await i.reply({content,flags:64,allowedMentions:mentions}).catch(()=>{});}finally{active--;}
});
client.on('messageCreate',async m=>{
 if(!m.inGuild()||m.author.bot||m.webhookId||!allowed(m.guildId,m.author.id)||stopping||active>=32)return;
 const guild=m.guildId;
 if(!prefixEnabled&&!m.content.startsWith('<@'+client.user?.id+'>')&&!m.content.startsWith('<@!'+client.user?.id+'>'))return;
 active++;
 let stage='message settings';let invoked=false;const started=Date.now();
 try{const s=await settings(guild);if(!s?.enabled)return;const mention=new RegExp('^<@!?'+client.user!.id+'>');const match=m.content.match(mention);if(!match&&(!prefixEnabled||!m.content.startsWith(s.prefix)))return;if(s.response_visibility!=='public')return;invoked=true;const prompt=m.content.slice(match?match[0].length:s.prefix.length).trim();stage='member lookup';const member=await m.guild!.members.fetch({user:m.author.id,force:true});const me=m.guild!.members.me??await m.guild!.members.fetchMe();if(m.channel.isThread()&&!m.channel.parentId||!m.channel.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,m.channel.isThread()?PermissionFlagsBits.SendMessagesInThreads:PermissionFlagsBits.SendMessages]))return;stage='inference';const answer=await infer('m:'+m.id,guild,m.author.id,m.channelId,[...member.roles.cache.keys()],prompt,null,null,m.channel.isThread()?m.channel.parentId:null);stage='Discord delivery';if(!publicResponseAllowed(answer,await visibility(guild),null))return;for(const part of chunks(answer.answer)){await verifyAccess(guild,m.author.id,answer.access,false,answer.usedMemory);if(!publicResponseAllowed(answer,await visibility(guild),null))return;await m.reply({content:part,allowedMentions:mentions});}console.info('Discord response delivered',{durationMs:Date.now()-started});}catch(error){failure(stage,error);if(invoked)await m.reply({content:prefixFailure(userError(error)),allowedMentions:mentions}).catch(()=>{});}finally{active--;}
});
client.once('clientReady',()=>{console.log('chromatic bot online',{mode});client.user?.setActivity('/help',{type:ActivityType.Listening});const cleanup=()=>void db.rpc<boolean>('m6_cleanup',{}).then(()=>{lastDbSuccess=Date.now();}).catch(e=>failure('retention cleanup',e));cleanup();setInterval(cleanup,60000).unref();});
client.on('error',()=>console.error('Discord client error'));
client.on('guildDelete',g=>{void db.rpc<boolean>('m6_uninstall',{p_guild:g.id}).catch(e=>failure('guild uninstall',e));});
async function start(){if(mode==='public')throw new Error('Public release blocked: live age eligibility and teen classification are not approved.');const rest=new REST({version:'10'}).setToken(token);const body=[command.toJSON(),adultCommand.toJSON(),memoryCommand.toJSON(),resetCommand.toJSON(),...extraCommands()];for(const guild of mode==='preview'?[testGuild]:betaGuilds)await rest.put(Routes.applicationGuildCommands(app,guild),{body:body.map(({contexts,...definition})=>definition)});await client.login(token);}
const healthPort=Number(process.env.CHROMATIC_HEALTH_PORT??0);if(!Number.isInteger(healthPort)||healthPort<0||healthPort>65535)throw new Error('Invalid health port');
const health=healthPort?createServer((req,res)=>{const ready=client.isReady()&&!stopping&&Date.now()-lastDbSuccess<120000;res.writeHead(req.url==='/health'?ready?200:503:404,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end(ready?'ready':'unavailable');}):null;
health?.listen(healthPort,'127.0.0.1');
function shutdown(){if(stopping)return;stopping=true;health?.close();const deadline=Date.now()+85000;const timer=setInterval(()=>{if(active===0||Date.now()>deadline){clearInterval(timer);client.destroy();}},250);}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
start().catch(error=>{failure('startup command registration/login',error);process.exitCode=1;health?.close();client.destroy();});
