'use client';
import {useEffect,useRef,useState} from 'react';
import {Icon} from './icons';
import {workspaceUrl} from '../lib/routes';
export type GuildChoice={id:string;name:string;icon?:string|null};
export function Avatar({name,id,hash,kind='icons',size=32}:{name:string;id:string;hash?:string|null;kind?:'icons'|'avatars';size?:number}){
 const url=/^\d{1,20}$/.test(id)&&hash&&/^(a_)?[a-f0-9]{32}$/i.test(hash)?'https://cdn.discordapp.com/'+kind+'/'+id+'/'+hash+'.png?size=128':null;
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[url]);
 return <span className={'avatar '+(kind==='avatars'?'avatar-user':'')} style={{width:size,height:size}} aria-hidden="true">{url&&!failed?<img src={url} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:name.trim().slice(0,2).toUpperCase()||'?'}</span>;
}
export default function GuildPicker({choices,value,onChange,label,disabled=false}:{choices:GuildChoice[];value:string;onChange?:(id:string)=>void;label:string;disabled?:boolean}){
 const [open,setOpen]=useState(false);const [query,setQuery]=useState('');const ref=useRef<HTMLDivElement>(null);const trigger=useRef<HTMLButtonElement>(null);
 const chosen=choices.find(g=>g.id===value);
 useEffect(()=>{if(!open)return;const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[open]);
 const choose=(id:string)=>{setOpen(false);setQuery('');if(onChange){onChange(id);trigger.current?.focus();}else window.location.assign(workspaceUrl(id));};
 return <div ref={ref} className="guild-picker" onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}}}>
  <button type="button" ref={trigger} className="guild-trigger" aria-label={label+(chosen?': '+chosen.name:'')} aria-expanded={open} disabled={disabled||!choices.length} onClick={()=>{setOpen(!open);setQuery('');}}>
   {chosen?<Avatar name={chosen.name} id={chosen.id} hash={chosen.icon}/>:<span className="avatar placeholder-avatar"><Icon name="server" size={17}/></span>}<span className="guild-name">{chosen?.name??label}</span><Icon name="chevron" size={16}/>
  </button>
  {open&&<div className="guild-menu"><input type="search" aria-label="Search servers" placeholder="Search servers…" autoFocus value={query} onChange={e=>setQuery(e.target.value)}/><div className="guild-options">
   {choices.filter(g=>g.name.toLowerCase().includes(query.trim().toLowerCase())).map(g=><button type="button" key={g.id} className="guild-option" onClick={()=>choose(g.id)}><Avatar name={g.name} id={g.id} hash={g.icon}/><span className="guild-name">{g.name}</span>{g.id===value&&<Icon name="check" size={16}/>}</button>)}
   {!choices.some(g=>g.name.toLowerCase().includes(query.trim().toLowerCase()))&&<p>No matching servers.</p>}
  </div></div>}
 </div>;
}
