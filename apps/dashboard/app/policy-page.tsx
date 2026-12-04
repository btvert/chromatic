import {Brand} from './shell';
import Theme from './theme';
import {policies,policyUpdated,policyNotice} from '../lib/policies';
import {dashboardPath,sourceUrl} from '../lib/routes';

export default function PolicyPage({kind}:{kind:'terms'|'privacy'}){
 const policy=policies[kind];
 const other=kind==='terms'?'privacy':'terms';
 return <div className="policy-screen">
  <header className="marketing-header"><div className="marketing-header-inner"><Brand/><nav className="marketing-nav" aria-label="Main navigation"><a href="/">Home</a><a href={dashboardPath}>Dashboard</a><Theme/></nav></div></header>
  <main className="policy-main">
   <div className="policy-heading"><span className="marketing-kicker">Policies · Release preview</span><h1>{policy.title}</h1><p>Last revised: {policyUpdated}</p></div>
   <aside className="policy-notice" aria-label="Draft status">{policyNotice}</aside>
   <nav className="policy-tabs" aria-label="Policies"><a href="/terms" aria-current={kind==='terms'?'page':undefined}>Terms of Service</a><a href="/privacy" aria-current={kind==='privacy'?'page':undefined}>Privacy Notice</a></nav>
   <nav className="policy-contents" aria-label="On this page"><h2>Contents</h2><ul>{policy.sections.map(s=><li key={s.id}><a href={'#'+s.id}>{s.title}</a></li>)}</ul></nav>
   <article className="policy-article" aria-label={policy.title}>{policy.sections.map(s=><section id={s.id} key={s.id} aria-labelledby={s.id+'-heading'}><h2 id={s.id+'-heading'}>{s.title}</h2>{s.paragraphs.map((p,i)=><p key={i}>{p}</p>)}</section>)}<section aria-labelledby="references-heading"><h2 id="references-heading">Related policies and references</h2><ul>{policy.links.map(l=><li key={l.href}><a href={l.href}>{l.label}</a></li>)}</ul><p>See also the <a href={'/'+other}>{policies[other].title}</a>.</p></section></article>
  </main>
  <footer className="marketing-footer"><div className="marketing-footer-inner"><Brand/><nav aria-label="Footer navigation"><a href="/">Home</a><a href={dashboardPath}>Dashboard</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href={sourceUrl}>GitHub</a><a href="mailto:support@chromatic.bot">Contact</a></nav></div></footer>
 </div>;
}
