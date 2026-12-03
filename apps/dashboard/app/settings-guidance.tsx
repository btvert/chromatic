'use client';

import {useEffect,useId,useRef,useState} from 'react';
import {fundingConflict} from '../lib/settings-validation';
import {Icon} from './icons';

// A focusable button, not a form submitter. No reliance on native title tooltips.
export function Info({label,text}:{label:string;text:string}){
 const id=useId();
 const ref=useRef<HTMLSpanElement>(null);
 const tooltip=useRef<HTMLSpanElement>(null);
 const [hover,setHover]=useState(false);
 const [focus,setFocus]=useState(false);
 const [pinned,setPinned]=useState(false);
 const [dismissed,setDismissed]=useState(false);
 const open=!dismissed&&(hover||focus||pinned);
 const [position,setPosition]=useState({left:12,top:0});
 useEffect(()=>{
  if(!open)return;
  const place=()=>{const box=ref.current?.getBoundingClientRect();if(!box)return;const width=Math.min(270,window.innerWidth-24),height=tooltip.current?.offsetHeight??0;const below=box.bottom+6;const top=below+height<=window.innerHeight-12?below:Math.max(12,box.top-height-6);setPosition({left:Math.max(12,Math.min(box.left,window.innerWidth-width-12)),top});};
  place();window.addEventListener('resize',place);window.addEventListener('scroll',place,true);
  function outside(e:PointerEvent){if(!ref.current?.contains(e.target as Node)){setPinned(false);setDismissed(true);}}
  function escape(e:KeyboardEvent){if(e.key==='Escape'){setPinned(false);setDismissed(true);}}
  document.addEventListener('pointerdown',outside);
  document.addEventListener('keydown',escape);
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);};
 },[open]);
 return <span className="setting-info" ref={ref} onMouseEnter={()=>{setHover(true);setDismissed(false);}} onMouseLeave={()=>setHover(false)}>
  <button className="setting-info-button" type="button" aria-label={'About '+label} aria-describedby={id}
   onFocus={()=>{setFocus(true);setDismissed(false);}} onBlur={()=>{setFocus(false);setPinned(false);}}
   onClick={()=>{setPinned(!pinned);setDismissed(pinned);}}>i</button>
  <span ref={tooltip} className="setting-tooltip" id={id} role="tooltip" data-open={open} style={{left:position.left,top:position.top}}>{text}</span>
 </span>;
}
export function FieldTitle({id,label,text}:{id:string;label:string;text:string}){
 return <span className="setting-title"><label htmlFor={id}>{label}</label><Info label={label} text={text}/></span>;
}

export function ChannelControls({channels,selected,savedEnabled}:{channels:{id:string;name:string}[];selected:string[];savedEnabled:boolean}){
 const [checked,setChecked]=useState(()=>selected.filter(id=>channels.some(c=>c.id===id)));
 const [enabled,setEnabled]=useState(savedEnabled);
 useEffect(()=>{
  const read=()=>{const form=document.getElementById('server-settings') as HTMLFormElement|null;if(form)setEnabled(new FormData(form).get('enabled')==='on');};
  read();
  document.addEventListener('change',read);
  return ()=>document.removeEventListener('change',read);
 },[savedEnabled]);
 return <>
  <div className="setting-section-heading"><h3 className="subheading">Allowed channels</h3><Info label="Allowed channels" text="Chromatic only responds in these selected channels and their threads if the thread access setting permits them. An empty list denies all requests. Select channels and save server settings to apply changes."/><span className="setting-count" aria-live="polite">{checked.length} selected</span></div>
  <div className="channel-list">{channels.map(c=><label key={c.id} className="channel-option"><input form="server-settings" type="checkbox" name="channel" value={c.id} checked={checked.includes(c.id)} onChange={e=>{const on=e.target.checked;setChecked(previous=>on?[...new Set([...previous,c.id])]:previous.filter(id=>id!==c.id));}}/><Icon name="channels" size={16}/>{c.name}</label>)}{!channels.length&&<p>No eligible text channels.</p>}</div>
  {enabled&&!checked.length&&<p className="configuration-warning" role="status">No channels selected. Select a channel before saving with the bot enabled, or disable the bot.</p>}
 </>;
}
export function FundingHint({mode,payer}:{mode:string;payer:string}){
 const [message,setMessage]=useState<string|null>(()=>fundingConflict(mode,payer));
 useEffect(()=>{
  const read=()=>{const form=document.getElementById('server-settings') as HTMLFormElement|null;if(form){const data=new FormData(form);setMessage(fundingConflict(data.get('allowed_funding'),data.get('funding')));}};
  read();
  document.addEventListener('change',read);
  return ()=>document.removeEventListener('change',read);
 },[mode,payer]);
 return message?<p className="configuration-warning full" role="status">{message}</p>:null;
}
