'use client';
import {useState,useRef,useCallback,useEffect} from 'react';
import {KidCoreProvider,KidSessionProvider,KidAgeGate,KidAgeGatePass,KidAgeGatePending,KidAgeGateProhibited,KidAgeGateFail,KidAgeGateError,KidSessionVerifyAge,KidSettingsProvider,KidSettings,useKidPermissionSettings,useKidSession} from '@k-id/core-react';
import type {PermissionState} from '../../lib/kid';
type Status={adult:boolean;chat:boolean;memory:boolean;checkedAt?:string;chatState?:PermissionState;memoryState?:PermissionState};
type Result=Partial<Status>&{ok?:boolean;message?:string;pending?:boolean;sessionId?:string};
const descriptions:Record<PermissionState,string>={enabled:'Enabled by k-ID',disabled:'Off — enable in k-ID settings if eligible',guardian:'Off — guardian approval required',prohibited:'Not available under k-ID policy',missing:'Not returned by k-ID',inactive:'Session inactive or consent outstanding',unknown:'Permission not confirmed by k-ID'};
function PermissionSync({sync}:{sync:()=>void}){
 const {permissions,isLoaded,challenge,refresh}=useKidPermissionSettings();
 const signature=isLoaded?JSON.stringify([permissions,challenge?.status]):null;
 useEffect(()=>{if(signature!==null)sync();},[signature,sync]);
 const latest=useRef(refresh);latest.current=refresh;
 useEffect(()=>{
  const resume=()=>{if(document.visibilityState==='visible'){void Promise.resolve().then(()=>latest.current()).catch(()=>{});sync();}};
  window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);
  return ()=>{window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);};
 },[sync]);
 return null;
}
function AgeSync({sync}:{sync:()=>void}){
 const {isLoaded,verifyAge,ageVerification}=useKidSession();
 const verified=!!ageVerification;
 useEffect(()=>{if(isLoaded)sync();},[isLoaded,verified,verifyAge.status,sync]);
 return null;
}
function PermissionMenu({sessionId,sync}:{sessionId:string;sync:()=>void}){
 return <section aria-label="k-ID permission settings"><h2>Manage permissions with k-ID</h2><p className="small-note">Use the k-ID controls to opt in, opt out or request approval. k-ID hides prohibited features. Chromatic independently confirms changes.</p><KidSettingsProvider key={sessionId} sessionId={sessionId}><KidSettings/><PermissionSync sync={sync}/></KidSettingsProvider></section>;
}
export default function KidWidget({publishableKey,baseUrl,sessionId,challengeId,initial}:{publishableKey:string;baseUrl:string;sessionId?:string;challengeId?:string;initial:Status|null}){
 const [message,setMessage]=useState(initial?'Saved test status — refresh to confirm with k-ID.':challengeId?'A test challenge is pending.':'');
 const [status,setStatus]=useState<Status|null>(initial);
 const [confirmed,setConfirmed]=useState(false);
 const [savedSession,setSavedSession]=useState(sessionId);
 const [attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false);
 const seen=useRef(new Set<string>());
 const queue=useRef<Promise<void>>(Promise.resolve());
 const refreshQueued=useRef(false);
 const submit=useCallback((value:{claimToken:string}|{refresh:true})=>{
  if('claimToken' in value){if(seen.current.has(value.claimToken))return;seen.current.add(value.claimToken);}
  else {if(refreshQueued.current)return;refreshQueued.current=true;}
  setBusy(true);
  queue.current=queue.current.catch(()=>{}).then(async()=>{
   if('refresh' in value)refreshQueued.current=false;
   try{
    const response=await fetch('/api/kid/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
    const result=await response.json() as Result;
    if(response.ok&&result.ok&&typeof result.chat==='boolean'&&typeof result.memory==='boolean'&&typeof result.adult==='boolean'&&typeof result.sessionId==='string'){
     setSavedSession(result.sessionId);setStatus({adult:result.adult,chat:result.chat,memory:result.memory,checkedAt:result.checkedAt,chatState:result.chatState,memoryState:result.memoryState});setConfirmed(true);
    }else{setStatus(null);setConfirmed(false);if('claimToken' in value||result.pending)setSavedSession(undefined);}
    setMessage(result.message??'Unable to confirm test result.');
   }catch{setStatus(null);setConfirmed(false);setMessage('Could not contact Chromatic. Refresh or restart the test if needed.');}
  }).finally(()=>{if(!refreshQueued.current)setBusy(false);});
  return queue.current;
 },[]);
 const sync=useCallback(()=>{void submit({refresh:true});},[submit]);
 return <div className="dashboard-card">
  <KidCoreProvider publishableKey={publishableKey} baseUrl={baseUrl} declare={{permissions:[{name:'ai-chat'},{name:'ai-memory'}],privacyPolicyUrl:'https://chromatic.bot/privacy',termsOfServiceUrl:'https://chromatic.bot/terms',supportEmail:'support@chromatic.bot',iconUrl:'https://chromatic.bot/kid-app-icon.png'}}>
   <KidSessionProvider key={attempt} jurisdiction="auto" sessionId={attempt===0?sessionId:undefined} challengeId={attempt===0?challengeId:undefined} onClaim={token=>void submit({claimToken:token})} onSession={sync}>
    <KidAgeGate><KidAgeGatePending><p>Test authorization pending. Follow the k-ID instructions.</p></KidAgeGatePending><KidAgeGateProhibited><p>Test access not permitted.</p></KidAgeGateProhibited><KidAgeGateFail><p>Test verification denied or expired.</p></KidAgeGateFail><KidAgeGateError><p>Verification service unavailable. Restart the test.</p></KidAgeGateError><KidAgeGatePass><p>Age gate completed. You may test adult age assurance below if eligible.</p><KidSessionVerifyAge/><AgeSync sync={sync}/></KidAgeGatePass></KidAgeGate>
   </KidSessionProvider>
   {savedSession&&<><div className="card-divider"/><PermissionMenu sessionId={savedSession} sync={sync}/></>}
  </KidCoreProvider>
  <div className="card-divider"/><h2>Chromatic test status</h2>
  <p role="status">{busy?'Confirming with k-ID…':message}</p>
  {status&&<dl><dt>Verification</dt><dd>{status.adult?'Adult proof recorded':'Adult proof not recorded'}</dd><dt>AI Chat</dt><dd>{status.chat?'Permitted':'Not permitted'}{status.chatState?' — '+descriptions[status.chatState]:''}</dd><dt>AI Memory</dt><dd>{status.memory?'Permitted':'Not permitted'}{status.memoryState?' — '+descriptions[status.memoryState]:''}{!status.chat&&status.memoryState==='enabled'?' (requires AI Chat in Chromatic)':''}</dd><dt>Last check</dt><dd>{status.checkedAt?new Date(status.checkedAt).toISOString():'Not available'}{!confirmed?' (saved, not current)':''}</dd></dl>}
  <p className="small-note">Test only. The live safety profile remains age-appropriate. No test permission grants live access.</p>
  <button type="button" disabled={busy} onClick={sync}>Refresh verified test status</button>{' '}
  <button type="button" disabled={busy} className="secondary" onClick={()=>{setAttempt(x=>x+1);setMessage('');setStatus(null);setConfirmed(false);setSavedSession(undefined);}}>Restart test</button>
 </div>;
}
