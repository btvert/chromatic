'use client';
import {useActionState,useState} from 'react';
import {saveMemory} from './actions';

type Membership={id:string;name:string};
type Preference={guild_id:string;enabled:boolean};
const initial={ok:false,message:''};

export default function MemoryControls({memberships,preferences,selectedGuild}:{memberships:Membership[];preferences:Preference[];selectedGuild?:string}){
 const [guild,setGuild]=useState(selectedGuild??'');
 const [state,action,pending]=useActionState(saveMemory,initial);
 const [globalState,globalAction,globalPending]=useActionState(saveMemory,initial);
 const optedIn=preferences.some(p=>p.guild_id===guild&&p.enabled);
 return <>
  <p>Before opting in, a server administrator must enable memory under Manage servers → Context and funding and save server settings.</p>
  <form action={action}>
   <label>Server <select name="guild" required value={guild} onChange={e=>setGuild(e.target.value)} disabled={pending}>
    <option value="">Select a server</option>
    {memberships.map(g=><option key={g.id} value={g.id}>{g.name}{preferences.some(p=>p.guild_id===g.id&&p.enabled)?' (opted in)':''}</option>)}
   </select></label>
   <button name="mode" value="on" disabled={pending||!guild||optedIn}>Opt in</button>
   <button name="mode" value="off" disabled={pending||!guild}>Opt out and delete</button>
   <button name="mode" value="clear" disabled={pending||!guild}>Clear server memory</button>
  </form>
  {state.message&&<p role={state.ok?'status':'alert'}>{state.message}</p>}
  <form action={globalAction}><button name="mode" value="clear" disabled={globalPending}>Clear my memory across all servers</button></form>
  {globalState.message&&<p role={globalState.ok?'status':'alert'}>{globalState.message}</p>}
 </>;
}
