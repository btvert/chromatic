'use client';
import {useActionState,useState} from 'react';
import {saveMemory} from './actions';
import GuildPicker,{type GuildChoice} from './guild-picker';

type Membership=GuildChoice;
type Preference={guild_id:string;enabled:boolean};
const initial={ok:false,message:''};

export default function MemoryControls({memberships,preferences,selectedGuild}:{memberships:Membership[];preferences:Preference[];selectedGuild?:string}){
 const [guild,setGuild]=useState(selectedGuild??'');
 const [state,action,pending]=useActionState(saveMemory,initial);
 const [globalState,globalAction,globalPending]=useActionState(saveMemory,initial);
 const optedIn=preferences.some(p=>p.guild_id===guild&&p.enabled);
 return <>
  {guild&&<p className="small-note">{optedIn?'Opted in for this server.':'Not opted in for this server.'}</p>}
  <p>These controls manage your saved conversation history only, not persistent server instructions or other members’ history.</p><p>Before opting in, a server administrator must enable memory under Manage servers → Context and funding and save server settings.</p>
  <form action={action} onSubmit={e=>{const b=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;if((b?.value==='clear'||b?.value==='off')&&!window.confirm('Delete only your saved conversation history in this server? Other members’ memory and server instructions will not change.'))e.preventDefault();}}>
   <div className="field full"><span>Server</span><GuildPicker choices={memberships} value={guild} onChange={setGuild} label="Select a server" disabled={pending}/><input type="hidden" name="guild" value={guild}/></div>
   <button name="mode" value="on" disabled={pending||!guild||optedIn}>Opt in</button>
   <button className="secondary" name="mode" value="off" disabled={pending||!guild}>Opt out and delete</button>
   <button className="secondary" name="mode" value="clear" disabled={pending||!guild}>Clear my memory in this server</button>
  </form>
  {state.message&&<p role={state.ok?'status':'alert'}>{state.message}</p>}
  <form action={globalAction} onSubmit={e=>{if(!window.confirm('Clear your saved memory across all servers?'))e.preventDefault();}}><button name="mode" value="clear" disabled={globalPending}>Clear my memory across all servers</button></form>
  {globalState.message&&<p role={globalState.ok?'status':'alert'}>{globalState.message}</p>}
 </>;
}
