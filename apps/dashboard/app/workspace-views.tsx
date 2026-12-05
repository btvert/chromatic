'use client';
import {useEffect,useState,type ReactNode} from 'react';
import {workspaceSection,type WorkspaceScope} from '../lib/workspace-sections';
import {Icon} from './icons';
import type {NavItem} from './shell';
function useSection(scope:WorkspaceScope){
 const [section,setSection]=useState('overview');
 useEffect(()=>{
  const read=()=>setSection(workspaceSection(scope,window.location.hash));
  read();window.addEventListener('hashchange',read);
  return ()=>window.removeEventListener('hashchange',read);
 },[scope]);
 return section;
}
export function WorkspaceViews({scope,views}:{scope:WorkspaceScope;views:{id:string;content:ReactNode}[]}){
 const active=useSection(scope);
 useEffect(()=>{const scroll=()=>requestAnimationFrame(()=>document.querySelector('.workspace-main')?.scrollIntoView({block:'start',behavior:'instant'}));window.addEventListener('hashchange',scroll);return()=>window.removeEventListener('hashchange',scroll);},[]);
 return <div className="workspace-views">{views.map(view=><div className="workspace-view" key={view.id} id={'view-'+view.id} data-section={view.id} hidden={active!==view.id}>{view.content}</div>)}</div>;
}
export function WorkspaceNav({scope,items}:{scope:WorkspaceScope;items:NavItem[]}){
 const active=useSection(scope);
 return <nav className="side-nav" aria-label="Workspace sections">{items.map(item=>{
  const current=item.href==='#'+active;
  return <a className={'side-link '+(current?'current':'')} aria-current={current?'page':undefined} href={item.href} key={item.href}><Icon name={item.icon}/>{item.label}</a>;
 })}</nav>;
}
