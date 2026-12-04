import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {token} from '../lib/server';
import {dashboardPath,loginPath,docsUrl,sourceUrl,inviteUrl,workspaceUrl} from '../lib/routes';
import {Brand} from './shell';
import Theme from './theme';
import {Icon,type IconName} from './icons';
import FeatureGraphic from './feature-graphic';

export const dynamic='force-dynamic';
const title='chromatic — Your AI. Your keys. Your Discord.';
const description='Open-source AI for Discord. Bring your own API key, manage conversation memory and track usage with configurable server permissions.';
export const metadata:Metadata={title,description,openGraph:{title,description,type:'website',siteName:'chromatic'},twitter:{card:'summary',title,description}};

const steps=[
 {title:'Invite',copy:'Add Chromatic to a Discord server you manage.',icon:'server'},
 {title:'Configure',copy:'Connect a supported API key, select channels and roles, and set your usage limits.',icon:'settings'},
 {title:'Ask',copy:'Start a conversation directly in Discord with /ask, mentions or an enabled custom prefix.',icon:'memory'}
] as const;
const principles:{title:string;copy:string;icon:IconName}[]=[
 {title:'Open source',copy:'Inspect the code or run your own instance under AGPL-3.0.',icon:'home'},
 {title:'Encrypted credentials',copy:'Your API credentials are encrypted when stored and used only for authorized requests.',icon:'key'},
 {title:'Administrative control',copy:'Manage allowed channels, roles, models, funding sources and usage ceilings.',icon:'shield'},
 {title:'Optional memory',copy:'Members choose whether short-term conversation context is retained where the server permits it.',icon:'memory'}
];

function Invite({url}:{url:string|null}){return url?<a className="primary-link marketing-invite" href={url}><Icon name="server" size={17}/>Invite to server</a>:<span className="marketing-invite-unavailable">Invitation unavailable</span>;}

export default async function Home({searchParams}:{searchParams:Promise<{guild?:string;days?:string;error?:string}>}){
 const q=await searchParams;
 // Existing query-based workspace links continue to resolve after the route move.
 if(typeof q.guild==='string'||typeof q.days==='string')redirect(workspaceUrl(typeof q.guild==='string'?q.guild:undefined,typeof q.days==='string'?q.days:undefined));
 const signedIn=await token().then(()=>true).catch(()=>false);
 const invite=inviteUrl(process.env.DISCORD_CLIENT_ID);
 return <div className="marketing">
  <header className="marketing-header"><div className="marketing-header-inner"><Brand/><nav aria-label="Main navigation" className="marketing-nav"><a className="marketing-nav-link" href={sourceUrl}>GitHub</a><Theme/><a className="marketing-nav-link" href={signedIn?dashboardPath:loginPath}>{signedIn?'Dashboard':'Sign in'}</a><Invite url={invite}/></nav></div></header>
  <main className="marketing-main">
   <section className="marketing-hero" aria-labelledby="hero-heading">
    <span className="marketing-eyebrow"><span className="preview-dot"/>Release preview · Open-source Discord AI</span>
    <h1 id="hero-heading">Your AI. Your keys.<br/>Your Discord.</h1>
    <p className="marketing-lead">Bring powerful AI models into your Discord community with customizable permissions, conversational memory and transparent usage controls.</p>
    <div className="marketing-actions"><Invite url={invite}/><a className="marketing-secondary" href={sourceUrl}>View on GitHub <span aria-hidden="true">↗</span></a></div>
    <p className="marketing-hero-note">Bring your own API key. Provider charges may apply.</p><p className="marketing-hero-note policy-entry-links">Review our <a href="/terms">Terms of Service</a> and <a href="/privacy">Privacy Notice</a>.</p>
    <p className="marketing-preview-note">Hosted access is currently limited to approved testing servers and users. Installing the bot does not grant access to inference during preview.</p>
    {q.error==='login'&&<p role="alert">Discord sign-in could not be completed. <a href={loginPath}>Try again.</a></p>}
   </section>
   <figure className="marketing-figure"><div className="marketing-figure-header"><span className="marketing-figure-brand"><img src="/brand.webp" width="26" height="26" alt=""/>chromatic</span><span>Illustrative feature overview</span></div><FeatureGraphic/></figure>
   <section className="marketing-section" aria-labelledby="start-heading"><div className="marketing-section-intro"><span className="marketing-kicker">Getting started</span><h2 id="start-heading">From setup to conversation.</h2><p>Three steps to configure your own AI experience.</p></div><div className="marketing-steps">{steps.map((step,i)=><article key={step.title} className="marketing-step"><div className="marketing-step-top"><Icon name={step.icon} size={23}/><span>0{i+1}</span></div><h3>{step.title}</h3><p>{step.copy}</p></article>)}</div></section>
   <section className="marketing-section marketing-principles" aria-labelledby="principles-heading"><div className="marketing-section-intro"><span className="marketing-kicker">Built around your community</span><h2 id="principles-heading">Control without unnecessary complexity.</h2><p>Choose your provider and configure your community's access. Prompts and selected context are sent to your chosen AI provider; Discord messages remain visible according to channel permissions.</p></div><div className="marketing-principle-grid">{principles.map(item=><article key={item.title}><Icon name={item.icon} size={22}/><div><h3>{item.title}</h3><p>{item.copy}</p></div></article>)}</div></section>
   <section className="marketing-final"><div><h2>Make Discord your AI workspace.</h2><p>Explore the hosted preview or self-host from the source.</p></div><div className="marketing-actions"><Invite url={invite}/><a className="marketing-secondary" href={dashboardPath}>Open dashboard</a></div></section>
  </main>
  <footer className="marketing-footer"><div className="marketing-footer-inner"><div><Brand/><p>Open-source · AGPL-3.0 · Hosted release preview</p></div><nav aria-label="Footer navigation"><a href={sourceUrl}>GitHub</a><a href={docsUrl}>Documentation</a><a href="/commands">Commands</a><a href="mailto:support@chromatic.bot">Contact</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href={dashboardPath}>Dashboard</a></nav></div></footer>
 </div>;
}
