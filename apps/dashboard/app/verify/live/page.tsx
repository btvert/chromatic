import type {Metadata} from 'next';
import {me,origin} from '../../../lib/server';
import {kidConfig,kidLiveTester} from '../../../lib/kid';
import {liveRow} from '../../../lib/kid-live';
import {Brand} from '../../shell';
import Theme from '../../theme';
import KidWidget from '../widget';
import RetryRemoval from './retry';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Live age & permissions | chromatic',robots:{index:false,follow:false}};
export default async function LiveVerify(){
 const u=await me().catch(()=>null);
 const permitted=!!u&&kidLiveTester(u.id)&&origin()==='https://chromatic.bot';
 const config=kidConfig(process.env,'live');
 let row:Awaited<ReturnType<typeof liveRow>>=null,failed=false;
 if(permitted){try{row=await liveRow(u!.id);}catch{failed=true;}}
 return <div className="marketing"><header className="marketing-header"><div className="marketing-header-inner"><Brand/><nav className="marketing-nav"><Theme/><a href="/dashboard">Dashboard</a><a href="/verify">Test environment</a></nav></div></header><main className="marketing-main verify-main"><section className="marketing-section verify-page">
 <div className="verify-intro"><span className="verify-tag">Restricted live pilot</span><h1>Age &amp; permissions</h1><p>This is real production age assurance, not a simulation. k-ID processes age and permissions under its own notices. Chromatic stores a session or challenge reference and coarse eligibility, not your identity documents or date of birth. Participation is optional; do not submit another person's information. The updated beta bot checks these permissions before inference. Verified adults can use /ask-adult in age-restricted channels; all adult command replies are private.</p><p><a href="/privacy">Privacy Notice</a> · <a href="/terms">Terms of Service</a></p></div>
 {!u?<a className="primary-link" href="/auth/login">Sign in with Discord, then return here</a>:!permitted?<p>Live verification is limited to approved pilot accounts.</p>:!config||failed?<p>Live verification is temporarily unavailable.</p>:row?.state==='claiming'?<p>A live claim is awaiting reconciliation. Contact support@chromatic.bot before trying again.</p>:row?.state==='deleting'?<div className="dashboard-card"><p>Live verification removal is pending. Retry removal or contact support if the provider cannot confirm deletion.</p><RetryRemoval/><a href="/dashboard">Return to dashboard</a></div>:<KidWidget environment="live" publishableKey={config.publishable} baseUrl={config.base} sessionId={row?.state==='ready'?row.session_id??undefined:undefined} challengeId={row?.state==='ready'?row.challenge_id??undefined:undefined} initial={row?.state==='ready'&&row.session_id?{adult:row.adult_verified,chat:row.chat_allowed,memory:row.memory_allowed,checkedAt:row.checked_at}:null}/>}
 </section></main></div>;
}
