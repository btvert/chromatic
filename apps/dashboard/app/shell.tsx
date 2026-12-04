import type {ReactNode} from 'react';
import GuildPicker,{Avatar,type GuildChoice} from './guild-picker';
import {Icon,type IconName} from './icons';
import Theme from './theme';
import {signout} from './actions';
import SearchNav from './search-nav';
import {dashboardPath,workspaceUrl,sourceUrl} from '../lib/routes';
type User={id:string;username:string;global_name?:string|null;avatar?:string|null};
export type NavItem={label:string;href:string;icon:IconName};
export function Brand({href='/'}:{href?:string}={}){return <a className="brand" href={href}><img src="/brand.webp" width="32" height="32" alt=""/>chromatic</a>;}
const personal:NavItem[]=[{label:'Overview',href:dashboardPath,icon:'home'},{label:'Age & permissions',href:'/dashboard#age-assurance',icon:'shield'},{label:'AI providers & preferences',href:'/dashboard#credentials',icon:'key'},{label:'Conversation memory',href:'/dashboard#memory',icon:'memory'},{label:'My usage',href:'/dashboard#usage',icon:'chart'}];
export function serverItems(id:string):NavItem[]{const url=workspaceUrl(id);return [{label:'General',href:url+'#general',icon:'settings'},{label:'Context & funding',href:url+'#context',icon:'memory'},{label:'Rate limits',href:url+'#limits',icon:'gauge'},{label:'Role policies',href:url+'#roles',icon:'roles'},{label:'AI providers',href:url+'#providers',icon:'key'},{label:'Usage',href:url+'#usage',icon:'chart'}];}
export function Shell({user,servers,selected,children,available=true}:{user:User;servers:GuildChoice[];selected?:GuildChoice;children:ReactNode;available?:boolean}){
 const items=selected?(available?serverItems(selected.id):[]):personal;
 const name=user.global_name||user.username;
 return <div className="dashboard-shell">
  <aside className="sidebar"><Brand href={dashboardPath}/><div className="sidebar-body">
   <span className="nav-caption">Workspace</span>
   <a href={dashboardPath} className={'side-link '+(!selected?'current':'')} aria-current={!selected?'page':undefined}><Icon name="user"/>Personal account</a>
   <div className="sidebar-divider"/>
   <span className="nav-caption">Manage servers</span>
   <GuildPicker choices={servers} value={selected?.id??''} label="Select a server"/>
   {!servers.length&&<p className="small-note">No manageable servers.</p>}
   <div className="sidebar-divider"/>
   <span className="nav-caption">{selected?'Server settings':'Personal settings'}</span>
   <nav className="side-nav" aria-label="Workspace sections">{items.map(item=><a className="side-link" href={item.href} key={item.href}><Icon name={item.icon}/>{item.label}</a>)}</nav>
  </div><div className="sidebar-footer"><span className="preview-dot"/>Release preview</div></aside>
  <div className="workspace"><header className="workspace-header"><SearchNav items={items}/><div className="header-actions"><Theme/><details className="profile-menu"><summary><Avatar name={name} id={user.id} hash={user.avatar} kind="avatars" size={35}/><span>{user.username}</span><Icon name="chevron" size={15}/></summary><div className="profile-popover"><strong>{name}</strong><p>Signed in with Discord</p><a href={dashboardPath}>Personal account</a><a href="/">Public website</a><form action={signout}><button type="submit" className="secondary"><Icon name="logout" size={16}/>Sign out</button></form></div></details></div></header>
   <main className="workspace-main">{children}<footer className="workspace-footer">M6 release preview · Global hosting safety limits apply. <a href={sourceUrl}>Source code</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="mailto:support@chromatic.bot">Contact</a></footer></main></div>
 </div>;
}
