import './globals.css';
import type {ReactNode} from 'react';
import type {Metadata} from 'next';
export const metadata:Metadata={title:'chromatic',description:'Open-source Discord AI. Bring your own key.'};
const themeScript="try{document.documentElement.dataset.theme=localStorage.getItem('chromatic-theme')==='light'?'light':'dark'}catch{}";
export default function Layout({children}:{children:ReactNode}){return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeScript}}/></head><body>{children}</body></html>;}
