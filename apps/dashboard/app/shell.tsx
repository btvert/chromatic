import type {ReactNode} from 'react';
import GuildPicker,{Avatar,type GuildChoice} from './guild-picker';
import {Icon,type IconName} from './icons';
import Theme from './theme';
import {signout} from './actions';
import SearchNav from './search-nav';
import {WorkspaceNav} from './workspace-views';
import {dashboardPath,sourceUrl} from '../lib/routes';
type User={id:string;username:string;global_name?:string|null;avatar?:string|null};
export type NavItem={label:string;href:string;icon:IconName};
export function Brand({href='/'}:{href?:string}={}){return <a className="brand" href={href}><img src="/brand.svg" width="32" height="32" alt=""/>chromatic</a>;}
const personal:NavItem[]=[{label:'Overview',href:'#overview',icon:'home'},{label:'Age & permissions',href:'#age-assurance',icon:'shield'},{label:'AI providers & preferences',href:'#credentials',icon:'key'},{label:'Conversation memory',href:'#memory',icon:'memory'},{label:'My usage',href:'#usage',icon:'chart'},{label:'Account & privacy',href:'#privacy',icon:'shield'}];
export function serverItems():NavItem[]{return [{label:'Overview',href:'#overview',icon:'home'},{label:'General',href:'#general',icon:'settings'},{label:'Channels & roles',href:'#access',icon:'roles'},{label:'AI & funding',href:'#providers',icon:'key'},{label:'Responses & memory',href:'#responses',icon:'memory'},{label:'Limits & safety',href:'#limits',icon:'gauge'},{label:'Usage',href:'#usage',icon:'chart'}];}
export function Shell({user,servers,selected,children,available=true}:{user:User;servers:GuildChoice[];selected?:GuildChoice;children:ReactNode;available?:boolean}){
 const items=selected?(available?serverItems():[]):personal;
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
   <WorkspaceNav scope={selected?'server':'personal'} items={items}/>
  </div><div className="sidebar-footer"><span className="preview-dot"/>Release preview</div></aside>
  <div className="workspace"><header className="workspace-header"><SearchNav items={items}/><div className="header-actions"><Theme/><details className="profile-menu"><summary><Avatar name={name} id={user.id} hash={user.avatar} kind="avatars" size={35}/><span>{user.username}</span><Icon name="chevron" size={15}/></summary><div className="profile-popover"><strong>{name}</strong><p>Signed in with Discord</p><a href={dashboardPath}>Personal account</a><a href="/">Public website</a><form action={signout}><button type="submit" className="secondary"><Icon name="logout" size={16}/>Sign out</button></form></div></details></div></header>
   <main className="workspace-main">{children}<footer className="workspace-footer">M6 release preview · Global hosting safety limits apply. <a href={sourceUrl}>Source code</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="mailto:support@chromatic.bot">Contact</a></footer></main></div>
 </div>;
}
