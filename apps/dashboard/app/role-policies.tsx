'use client';

import {useState,useTransition} from 'react';
import {server} from './actions';

type Role={id:string;name:string};
type Policy={role_id:string;allowed:boolean;requests_per_minute:number|null};

function PolicyRow({guild,role,policy,onDiscard,onSaved}:{guild:string;role:Role;policy?:Policy;onDiscard:()=>void;onSaved:()=>void}){
 const [mode,setMode]=useState(policy?(policy.allowed?'allow':'deny'):'');
 const [rpm,setRpm]=useState(policy?.requests_per_minute?.toString()??'');
 const [pending,startTransition]=useTransition();
 const [error,setError]=useState('');
 function submit(remove:boolean){
  setError('');
  const data=new FormData();
  data.set('guild',guild);
  data.set('action','role');
  data.set('role',role.id);
  data.set('mode',remove?'none':mode);
  data.set('role_rpm',!remove&&mode==='allow'?rpm:'');
  startTransition(async()=>{
   try{
    await server(data);
    if(remove||!policy)onSaved();
   }catch{
    setError('Unable to save role policy. Verify your server access and try again.');
   }
  });
 }
 return <div className="role-policy-card">
  <div className="role-policy-heading"><strong>{role.name}</strong>{!policy&&<span className="role-policy-draft">Unsaved</span>}</div>
  <form className="role-policy-form" onSubmit={event=>{event.preventDefault();submit(false);}}>
   <label>Policy
    <select value={mode} onChange={event=>setMode(event.target.value)} required disabled={pending}>
     <option value="" disabled>Select policy</option>
     <option value="allow">Allow</option><option value="deny">Deny</option>
    </select>
   </label>
   <label>Requests/minute (optional)
    <input type="number" min={1} max={120} value={rpm} onChange={event=>setRpm(event.target.value)} disabled={pending||mode!=='allow'} placeholder="No role limit"/>
   </label>
   <div className="role-policy-actions">
    <button type="submit" disabled={pending||!mode}>{pending?'Saving…':'Save role'}</button>
    <button type="button" className="role-policy-secondary" disabled={pending} onClick={()=>policy?submit(true):onDiscard()}>Remove</button>
   </div>
  </form>
  {error&&<p role="alert" className="role-policy-error">{error}</p>}
 </div>;
}

export default function RolePolicies({guild,roles,policies}:{guild:string;roles:Role[];policies:Policy[]}){
 const [drafts,setDrafts]=useState<string[]>([]);
 const [open,setOpen]=useState(false);
 const [query,setQuery]=useState('');
 const saved=new Map(policies.map(policy=>[policy.role_id,policy]));
 const visible=roles.filter(role=>saved.has(role.id)||drafts.includes(role.id));
 const permitted=roles.filter(role=>saved.get(role.id)?.allowed===true).length;
 const available=roles.filter(role=>!saved.has(role.id)&&!drafts.includes(role.id));
 const matches=available.filter(role=>role.name.toLowerCase().includes(query.trim().toLowerCase()));
 const discard=(id:string)=>setDrafts(previous=>previous.filter(value=>value!==id));
 function add(id:string){
  setDrafts(previous=>previous.includes(id)?previous:[...previous,id]);
  setQuery('');
  setOpen(false);
 }
 return <div className="role-policies">
  <p className="setting-count" aria-live="polite">{permitted} permitted {permitted===1?'role':'roles'} · {roles.filter(role=>saved.get(role.id)?.allowed===false).length} denied</p>
  <div className="role-picker" onKeyDown={event=>{if(event.key==='Escape'){setOpen(false);setQuery('');event.currentTarget.querySelector('button')?.focus();}}}>
   <button type="button" className="role-picker-trigger" aria-expanded={open} aria-controls="role-picker-options" disabled={!available.length} onClick={()=>{setOpen(!open);setQuery('');}}>
    <span className="role-picker-plus" aria-hidden="true">+</span><span>{available.length?'Select a role to add':'All roles have been added'}</span><span className="role-picker-count">{visible.length} added</span><span aria-hidden="true">⌄</span>
   </button>
   {open&&<div className="role-picker-menu" id="role-picker-options">
    <input type="search" aria-label="Search roles" placeholder="Search roles…" autoFocus value={query} onChange={event=>setQuery(event.target.value)}/>
    <div className="role-picker-options">
     {matches.map(role=><button type="button" key={role.id} className="role-picker-option" onClick={()=>add(role.id)}><span>{role.name}</span><span aria-hidden="true">+</span></button>)}
     {!matches.length&&<p>No matching roles.</p>}
    </div>
   </div>}
  </div>
  {!visible.length&&<p className="role-policy-empty">No role policies configured. Add a role to get started.</p>}
  <div className="role-policy-list">
   {visible.map(role=>{
    const policy=saved.get(role.id);
    return <PolicyRow key={role.id+':'+(policy?String(policy.allowed)+':'+String(policy.requests_per_minute):'draft')} guild={guild} role={role} policy={policy} onDiscard={()=>discard(role.id)} onSaved={()=>discard(role.id)}/>;
   })}
  </div>
 </div>;
}
