'use client';
import {useState,useRef,useCallback,useEffect} from 'react';
import {KidCoreProvider,KidSessionProvider,KidAgeGate,KidAgeGatePass,KidAgeGatePending,KidAgeGateProhibited,KidAgeGateFail,KidAgeGateError,KidSettingsProvider,KidSettings,useKidPermissionSettings} from '@k-id/core-react';
import type {PermissionState} from '../../lib/kid';
import type {KidAction} from '../../lib/kid-request';

type Status={adult:boolean;chat:boolean;memory:boolean;checkedAt?:string;chatState?:PermissionState;memoryState?:PermissionState};
type Result=Partial<Status>&{ok?:boolean;message?:string;pending?:boolean;sessionId?:string};
const descriptions:Record<PermissionState,string>={enabled:'Enabled by k-ID',disabled:'Off — follow the k-ID permission control to verify or enable',guardian:'Off — guardian approval required',prohibited:'Not available under k-ID policy',missing:'Not returned by k-ID',inactive:'Session inactive or consent outstanding',unknown:'Permission not confirmed by k-ID'};
// CSS custom properties follow the existing Chromatic theme without remounting the SDK.
const appearance={variables:{colorPrimary:'var(--button)',colorOnPrimary:'var(--button-text)',colorText:'var(--text)',colorTextMuted:'var(--muted)',colorSurface:'var(--surface)',colorSurfaceMuted:'var(--panel)',colorBorder:'var(--border)',colorDanger:'var(--danger)',radius:'8px'}};

function PermissionSync({sync,manual}:{sync:()=>void;manual:number}){
 const {permissions,isLoaded,challenge,refresh}=useKidPermissionSettings();
 const signature=isLoaded?JSON.stringify([permissions,challenge?.status]):null;
 useEffect(()=>{if(signature!==null)sync();},[signature,sync]);
 const latest=useRef(refresh);latest.current=refresh;
 const reload=useCallback(()=>{
  void Promise.resolve().then(()=>latest.current()).catch(()=>{}).finally(sync);
 },[sync]);
 useEffect(()=>{
  const resume=()=>{if(document.visibilityState==='visible')reload();};
  window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);
  return ()=>{window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);};
 },[reload]);
 const previous=useRef(manual);
 useEffect(()=>{if(previous.current!==manual){previous.current=manual;reload();}},[manual,reload]);
 return null;
}
function PermissionMenu({sessionId,sync,manual}:{sessionId:string;sync:()=>void;manual:number}){
 return <section className="verify-section" aria-label="k-ID permission settings">
  <h2>Manage permissions</h2><p>Use the k-ID controls to verify your age, opt in or out, or request guardian approval when required. Prohibited features cannot be enabled.</p>
  <div className="verify-sdk"><KidSettingsProvider key={sessionId} sessionId={sessionId}><KidSettings/><PermissionSync sync={sync} manual={manual}/></KidSettingsProvider></div>
 </section>;
}
function StatusRow({label,value,detail}:{label:string;value:string;detail?:string}){
 return <div className="verify-status-row"><dt>{label}</dt><dd><strong>{value}</strong>{detail&&<span>{detail}</span>}</dd></div>;
}
export default function KidWidget({publishableKey,baseUrl,sessionId,challengeId,initial,environment='test'}:{publishableKey:string;baseUrl:string;sessionId?:string;challengeId?:string;initial:Status|null;environment?:'test'|'live'}){
 const live=environment==='live';const endpoint=live?'/api/kid/live/claim':'/api/kid/claim';
 const [message,setMessage]=useState(initial?'Saved status — checking with k-ID.':challengeId?'An authorization challenge is pending.':'Complete the age gate to begin.');
 const [status,setStatus]=useState<Status|null>(initial);
 const [confirmed,setConfirmed]=useState(false);
 const [savedSession,setSavedSession]=useState(sessionId);
 const [gateChallenge,setGateChallenge]=useState(challengeId);
 const [attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false),[manual,setManual]=useState(0);
 const [resetting,setResetting]=useState(false);
 const seen=useRef(new Set<string>());
 const queue=useRef<Promise<void>>(Promise.resolve());
 const refreshQueued=useRef(false);
 const pending=useRef(0);
 const generation=useRef(0);
 const resetLock=useRef(false);
 const submit=useCallback((value:Exclude<KidAction,{reset:true}>,source:number)=>{
  if(resetLock.current||source!==generation.current)return;
  if('claimToken' in value){if(seen.current.has(value.claimToken))return;seen.current.add(value.claimToken);}
  else {if(refreshQueued.current)return;refreshQueued.current=true;}
  pending.current++;setBusy(true);setConfirmed(false);
  queue.current=queue.current.catch(()=>{}).then(async()=>{
   if('refresh' in value)refreshQueued.current=false;
   if(source!==generation.current)return;
   try{
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
    const result=await response.json() as Result;
    if(source!==generation.current)return;
    if(response.ok&&result.ok&&typeof result.chat==='boolean'&&typeof result.memory==='boolean'&&typeof result.adult==='boolean'&&typeof result.sessionId==='string'){
     setSavedSession(result.sessionId);setGateChallenge(undefined);setStatus({adult:result.adult,chat:result.chat,memory:result.memory,checkedAt:result.checkedAt,chatState:result.chatState,memoryState:result.memoryState});setConfirmed(true);
    }else{setStatus(null);setConfirmed(false);if('claimToken' in value||result.pending)setSavedSession(undefined);}
    setMessage(result.message??'Unable to confirm result.');
   }catch{if(source===generation.current){setStatus(null);setConfirmed(false);setMessage('Could not contact Chromatic. Refresh or contact support if needed.');}}
  }).finally(()=>{pending.current--;if(!pending.current)setBusy(false);});
  return queue.current;
 },[endpoint]);
 const sync=useCallback(()=>{void submit({refresh:true},attempt);},[submit,attempt]);
 // Check saved sessions/challenges on mount, including after a hard reload.
 const hadReference=useRef(!!sessionId||!!challengeId);
 useEffect(()=>{if(hadReference.current){hadReference.current=false;sync();}},[sync]);
 const restart=async()=>{
  if(resetLock.current||pending.current)return;
  if(!window.confirm(live?'Remove this live verification session from Chromatic and k-ID? This does not delete your k-ID account or passkey.':'Start a new test? Chromatic will clear its saved test session and permissions. Your k-ID account and passkey will not be deleted.'))return;
  resetLock.current=true;setResetting(true);setConfirmed(false);
  try{
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reset:true})});
   const result=await response.json() as Result;
   if(!response.ok||!result.ok)throw Error('Reset unavailable');
   generation.current++;seen.current.clear();refreshQueued.current=false;
   setSavedSession(undefined);setGateChallenge(undefined);setStatus(null);setManual(0);setMessage(live?'Live session removed. Complete a new age gate if needed.':'Saved test session cleared. Complete the age gate to begin again.');setAttempt(generation.current);
  }catch{setStatus(null);setMessage('Could not confirm removal. Reload or contact support before starting again.');}
  finally{resetLock.current=false;setResetting(false);}
 };
 const waiting=busy||resetting;
 return <div className="dashboard-card verify-card">
  <KidCoreProvider publishableKey={publishableKey} baseUrl={baseUrl} appearance={appearance} declare={{permissions:[{name:'ai-chat'},{name:'ai-memory'}],privacyPolicyUrl:'https://chromatic.bot/privacy',termsOfServiceUrl:'https://chromatic.bot/terms',supportEmail:'support@chromatic.bot',iconUrl:'https://chromatic.bot/kid-app-icon.png'}}>
   {savedSession?<PermissionMenu key={savedSession} sessionId={savedSession} sync={sync} manual={manual}/>:<section className="verify-section" aria-label="Age gate">
    <h2>Age gate</h2><p>Complete the initial age check. Additional verification, if required, will appear in the permission controls.</p>
    <div className="verify-sdk"><KidSessionProvider key={attempt} jurisdiction="auto" challengeId={gateChallenge} onClaim={token=>void submit({claimToken:token},attempt)} onSession={sync}>
     <KidAgeGate><KidAgeGatePending><p>Authorization pending. Follow the k-ID instructions.</p></KidAgeGatePending><KidAgeGateProhibited><p>Access not permitted.</p></KidAgeGateProhibited><KidAgeGateFail><p>Verification denied or expired.</p></KidAgeGateFail><KidAgeGateError><p>Verification service unavailable. Refresh or contact support.</p></KidAgeGateError><KidAgeGatePass><p>Age gate completed. Confirming your session with Chromatic.</p></KidAgeGatePass></KidAgeGate>
    </KidSessionProvider></div>
   </section>}
  </KidCoreProvider>
  <section className="verify-section verify-results" aria-label="Chromatic verification status" aria-busy={waiting}>
   <div className="verify-heading"><h2>{live?'Chromatic live status':'Chromatic test status'}</h2><span className="verify-tag">{confirmed&&!waiting?'Server confirmed':waiting?'Checking':live?'Live verification':'Test only'}</span></div>
   <p role="status">{resetting?'Removing saved session…':busy?'Confirming with k-ID…':message}</p>
   {status&&<dl className="verify-status">
    <StatusRow label="Age verification" value={status.adult?'Adult proof recorded':'Adult proof not recorded'}/>
    <StatusRow label="AI Chat" value={status.chat?'Permitted':'Not permitted'} detail={status.chatState?descriptions[status.chatState]:undefined}/>
    <StatusRow label="AI Memory" value={status.memory?'Permitted':'Not permitted'} detail={(status.memoryState?descriptions[status.memoryState]:'')+(!status.chat&&status.memoryState==='enabled'?' — requires AI Chat in Chromatic':'')||undefined}/>
    <StatusRow label="Last check" value={status.checkedAt?new Date(status.checkedAt).toISOString():'Not available'} detail={confirmed&&!waiting?'Confirmed by Chromatic':'Saved result — not currently confirmed'}/>
   </dl>}
   <p className="small-note">{live?'Live permissions are checked by the updated beta bot. /ask-adult requires verified adult status and an age-restricted channel; mandatory safety checks still apply.':'Live safety profile: age-appropriate. Test permissions never change Discord inference or live privileges.'}</p>
  </section>
  <div className="verify-actions"><button type="button" disabled={waiting} onClick={()=>{if(savedSession)setManual(x=>x+1);else sync();}}>{live?'Refresh verified status':'Refresh verified test status'}</button>
   <button type="button" disabled={waiting} className="secondary" onClick={()=>void restart()}>{live?'Remove live verification':'Restart test'}</button></div>
 </div>;
}
