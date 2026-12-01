import './globals.css';
import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import Theme from './theme';
export const metadata: Metadata={title:'chromatic',description:'Open-source Discord AI. Bring your own key.'};
const themeScript="try{document.documentElement.dataset.theme=localStorage.getItem('chromatic-theme')==='light'?'light':'dark'}catch{}";
export default function Layout({children}:{children:ReactNode}) {return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeScript}}/></head><body><header className="site-header"><a className="brand" href="/"><img src="/icon.svg" width="26" height="26" alt=""/>chromatic</a><Theme/></header>{children}</body></html>;}
