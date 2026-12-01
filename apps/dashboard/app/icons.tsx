import type {ReactNode} from 'react';
export type IconName='home'|'user'|'server'|'key'|'memory'|'chart'|'settings'|'shield'|'gauge'|'roles'|'chevron'|'search'|'logout'|'check'|'channels';
const paths:Record<IconName,ReactNode>={
 home:<><path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/></>,
 user:<><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2z"/></>,
 server:<><rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01"/></>,
 key:<><circle cx="8" cy="8" r="5"/><path d="m12 12 9 9m-5-5 3-3m0 6 3-3"/></>,
 memory:<><path d="m3 7 9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4"/></>,
 chart:<><path d="M4 20h16M6 17V9m6 8V4m6 13v-6"/></>,
 settings:<><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="7"/></>,
 shield:<><path d="m12 3 8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6z"/><path d="m9 12 2 2 4-4"/></>,
 gauge:<><path d="M3 18a9 9 0 1 1 18 0zM12 13l4-4"/><circle cx="12" cy="13" r="1"/></>,
 roles:<><circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2zM16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5v1"/></>,
 chevron:<path d="m6 9 6 6 6-6"/>,
 search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
 logout:<><path d="M10 4H4v16h6m4-12 4 4-4 4m-6-4h12"/></>,
 check:<path d="m5 12 4 4L19 6"/>,
 channels:<><path d="M9 3 7 21M17 3l-2 18M3 9h18M3 15h18"/></>
};
export function Icon({name,size=19}:{name:IconName;size?:number}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;}
