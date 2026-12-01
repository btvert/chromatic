'use client';
import {useEffect,useRef,useState} from 'react';
import type {NavItem} from './shell';
import {Icon} from './icons';
export default function SearchNav({items}:{items:NavItem[]}){
 const [query,setQuery]=useState('');const [open,setOpen]=useState(false);const input=useRef<HTMLInputElement>(null);const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();input.current?.focus();}else if(e.key==='Escape'){setOpen(false);input.current?.blur();}};const click=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('keydown',key);document.addEventListener('pointerdown',click);return()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',click);};},[]);
 const matches=items.filter(i=>i.label.toLowerCase().includes(query.toLowerCase().trim()));
 return <div className="workspace-search" ref={root}><div className="search-field"><Icon name="search"/><input ref={input} aria-label="Search workspace settings" placeholder="Search settings…" value={query} onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true);}}/><kbd>Ctrl K</kbd></div>{open&&<div className="search-results">{matches.map(i=><a href={i.href} key={i.href} onClick={()=>{setOpen(false);setQuery('');}}><Icon name={i.icon}/>{i.label}</a>)}{!matches.length&&<p>No matching settings.</p>}</div>}</div>;
}
