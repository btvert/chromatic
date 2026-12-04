import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {me,db} from '../../../lib/server';
import {kidConfig,kidTester} from '../../../lib/kid';
import {Brand} from '../../shell';
import Theme from '../../theme';
import KidWidget from '../widget';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Age & permissions | chromatic',robots:{index:false,follow:false}};
export default async function Verify(){
 if(process.env.KID_TEST_ENABLED!=='true'||process.env.VERCEL_ENV==='production'||!process.env.DASHBOARD_URL||['chromatic.bot','www.chromatic.bot'].includes(new URL(process.env.DASHBOARD_URL).hostname))notFound();
 const u=await me().catch(()=>null);
 const config=kidConfig();
 const permitted=!!u&&kidTester(u.id);
 const rows=permitted?await db<{session_id:string|null;challenge_id:string|null;adult_verified:boolean;chat_allowed:boolean;memory_allowed:boolean;checked_at:string}[]>('kid_test_eligibility',{user_id:'eq.'+u!.id,select:'session_id,challenge_id,adult_verified,chat_allowed,memory_allowed,checked_at'}).catch(()=>[]):[];
 return <div className="marketing"><header className="marketing-header"><div className="marketing-header-inner"><Brand/><nav className="marketing-nav"><Theme/><a href="/dashboard">Dashboard</a></nav></div></header><main className="marketing-main verify-main"><section className="marketing-section verify-page"><div className="verify-intro"><span className="verify-tag">Restricted test</span><h1>Age &amp; permissions</h1><p>Default safety profile: age-appropriate. This is a restricted k-ID test integration. Test results cannot grant live inference or adult privileges.</p><p>Use synthetic test details only; do not submit real identity documents or a real minor's information. k-ID processes age assurance separately under its own policies. <a href="/privacy">Privacy Notice</a> · <a href="/terms">Terms of Service</a></p></div>{!u?<a className="primary-link" href="/auth/login">Sign in with Discord, then return here</a>:!permitted?<p>Age assurance testing is currently limited to approved test accounts.</p>:!config?<p>Test verification configuration unavailable.</p>:<KidWidget publishableKey={config.publishable} baseUrl={config.base} sessionId={rows[0]?.session_id??undefined} challengeId={rows[0]?.challenge_id??undefined} initial={rows[0]?.session_id?{adult:rows[0].adult_verified,chat:rows[0].chat_allowed,memory:rows[0].memory_allowed,checkedAt:rows[0].checked_at}:null}/>}</section></main></div>;
}
