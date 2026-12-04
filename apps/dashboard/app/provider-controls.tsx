'use client';
import {useActionState,useRef,useState,useTransition,type FormEvent} from 'react';
import {providerAction,deleteAccount,saveServerSettings,savePersonalPreference,clearGuildMemory,clearGuildInstructions} from './actions';
import {models,providerNames,providers,validModel,type ProviderId} from '../../../packages/providers/catalog';
import {Info,FieldTitle} from './settings-guidance';
import {settingsConflict} from '../lib/settings-validation';
const initial={ok:false,message:''};
function ProviderRow({p,configured,guild}:{p:ProviderId;configured:boolean;guild?:string}){
 const [state,action,pending]=useActionState(providerAction,initial);
 return <details className="provider-card"><summary className="usage-row-heading"><strong>{providerNames[p]}</strong><span className="key-status"><span className={'status-dot '+(configured?'configured':'')}/>{configured?'Configured':'Not configured'}</span></summary>
 <form action={action} className="stack-form">{guild&&<input type="hidden" name="guild" value={guild}/>}<input type="hidden" name="provider" value={p}/><input type="hidden" name="mode" value="save"/>
 <label className="field">API key<input name="key" type="password" required autoComplete="off" maxLength={500} placeholder={configured?'Enter replacement key':'Enter API key'}/></label>{p==='anthropic'&&<label className="field">Workspace ID (if required)<input name="workspace" maxLength={128} placeholder="wrkspc_…"/></label>}<button disabled={pending}>{configured?'Verify & replace':'Verify & save'}</button></form>
 {configured&&<form action={action} onSubmit={e=>{const submitter=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;if(submitter?.value==='delete'&&!window.confirm('Delete this provider credential?'))e.preventDefault();}}>{guild&&<input type="hidden" name="guild" value={guild}/>}<input type="hidden" name="provider" value={p}/><button className="secondary" name="mode" value="discover" disabled={pending}>Check models</button><button className="danger" name="mode" value="delete" disabled={pending}>Delete</button></form>}
 {state.message&&<p role={state.ok?'status':'alert'}>{state.message}</p>}{'models' in state&&Array.isArray(state.models)&&<ul className="provider-models">{state.models.map(m=><li key={m}>{m}</li>)}</ul>}</details>;
}
export default function ProviderControls({configured,guild}:{configured:string[];guild?:string}){return <div className="providers-list">{providers.map(p=><ProviderRow key={p} p={p} configured={configured.includes(p)} guild={guild}/>)}</div>;}
export function ModelControls({provider,model,allowed}:{provider:string;model:string|null;allowed:string[]}){
 return <><div className="field full"><FieldTitle id="default-model" label="Default model" text="The AI model used when a member leaves the model option blank or selects the server default."/><select id="default-model" key={provider+':'+(model??'gpt-4o-mini')} form="server-settings" name="model" defaultValue={validModel(provider,model)?provider+':'+model:'openai:gpt-4o-mini'}>{providers.map(p=><optgroup key={p} label={providerNames[p]}>{models[p].map(m=><option key={m} value={p+':'+m}>{m}</option>)}</optgroup>)}</select></div><div className="full"><div className="setting-section-heading"><h3 className="subheading">Optional member model choices</h3><Info label="Optional member model choices" text="Additional supported models members can select in /ask. The selected payer must have a compatible provider credential; provider access is still checked when used."/></div><p className="small-note">Members may select these via /ask. Their selected funding source must have a matching key.</p><div className="channel-list">{providers.flatMap(p=>models[p].map(m=><label className="channel-option" key={p+':'+m}><input key={String(allowed.includes(p+':'+m))} form="server-settings" type="checkbox" name="allowed_model" value={p+':'+m} defaultChecked={allowed.includes(p+':'+m)}/>{m}</label>))}</div></div></>;
}
export function AccountDeletion(){const [state,action,pending]=useActionState(deleteAccount,initial);const [open,setOpen]=useState(false);return <><button type="button" className="danger" onClick={()=>setOpen(!open)}>Delete my account data</button>{open&&<form action={action} className="stack-form"><p>Deletes your personal API keys, preferences and conversation history. Recent usage metadata is retained for up to 30 days for quota integrity. Discord messages and provider copies are not deleted.</p><label className="field">Type DELETE<input name="confirm" required pattern="DELETE" autoComplete="off"/></label><button className="danger" disabled={pending}>Confirm deletion</button>{state.message&&<p role="alert">{state.message}</p>}</form>}</>;}
export function ClearGuildMemory({guild}:{guild:string}){const [state,action,pending]=useActionState(clearGuildMemory,initial);return <form action={action} onSubmit={e=>{if(!window.confirm('Clear saved conversation history for every member in this server? System instructions and memory preferences will stay unchanged.'))e.preventDefault();}}><input type="hidden" name="guild" value={guild}/><button className="danger" disabled={pending}>{pending?'Clearing…':'Clear all server conversation memory'}</button>{state.message&&<p role={state.ok?'status':'alert'}>{state.message}</p>}</form>;}
export function ClearGuildInstructions({guild,hasInstructions}:{guild:string;hasInstructions:boolean}){
 const [state,action,pending]=useActionState(clearGuildInstructions,initial);
 return <form action={action} onSubmit={e=>{if(!window.confirm('Clear the saved system instructions for this server? Other settings and conversation memory will stay unchanged. Unsaved edits to the instructions will be discarded.'))e.preventDefault();}}><input type="hidden" name="guild" value={guild}/><button type="submit" className="secondary" disabled={pending||!hasInstructions}>{pending?'Clearing…':'Clear system instructions'}</button>{state.message&&<p role={state.ok?'status':'alert'}>{state.message}</p>}</form>;
}
// React 19 function-action forms reset uncontrolled fields, including controls
// associated through a form attribute. Settings are persistent, not disposable.
function useSettingsSubmit(save:(previous:typeof initial,data:FormData)=>Promise<typeof initial>,validate?:(data:FormData)=>string|null){
 const [state,setState]=useState(initial);
 const [pending,startTransition]=useTransition();
 const busy=useRef(false);
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy.current)return;
  const data=new FormData(event.currentTarget);
  const problem=validate?.(data);if(problem){setState({ok:false,message:problem});return;}
  busy.current=true;
  setState(initial);
  startTransition(async()=>{
   try{setState(await save(initial,data));}
   catch{setState({ok:false,message:'Unable to confirm the save. Retry or refresh to check saved values.'});}
   finally{busy.current=false;}
  });
 }
 return {state,pending,submit};
}
export function PersonalPreference({value}:{value?:string|null}){
 const {state,pending,submit}=useSettingsSubmit(savePersonalPreference);
 return <form method="post" className="stack-form" onSubmit={submit}><input type="hidden" name="action" value="settings"/><div className="field"><FieldTitle id="preferred-funding" label="Preferred funding" text="Your preferred payer across participating servers, used when a request has no explicit funding choice. Server restrictions still apply."/><select id="preferred-funding" key={value??'personal'} name="funding" defaultValue={value??'personal'}><option value="personal">Personal</option><option value="guild">Server</option></select></div><button type="submit" disabled={pending}>{pending?'Saving…':'Save preference'}</button>{state.message&&<p role={state.ok?'status':'alert'}>{state.message}</p>}</form>;
}
export function SettingsForm({guild}:{guild:string}){
 const {state,pending,submit}=useSettingsSubmit(saveServerSettings,data=>settingsConflict(data.get('enabled')==='on',data.getAll('channel').map(String),data.get('allowed_funding'),data.get('funding')));
 return <><form id="server-settings" method="post" onSubmit={submit}><input type="hidden" name="guild" value={guild}/><input type="hidden" name="action" value="settings"/></form><div className="save-bar"><span>{state.message?<span role={state.ok?'status':'alert'}>{state.message}</span>:'General, context and rate-limit settings save together. Keys and role policies are independent.'}</span><button form="server-settings" type="submit" disabled={pending}>{pending?'Saving…':'Save server settings'}</button></div></>;
}
