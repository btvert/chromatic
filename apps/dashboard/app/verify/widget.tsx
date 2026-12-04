'use client';
import {useState,useRef,useCallback} from 'react';
import {KidCoreProvider,KidSessionProvider,KidAgeGate,KidAgeGatePass,KidAgeGatePending,KidAgeGateProhibited,KidAgeGateFail,KidAgeGateError,KidSessionVerifyAge} from '@k-id/core-react';
export default function KidWidget({publishableKey,baseUrl,sessionId,initial}:{publishableKey:string;baseUrl:string;sessionId?:string;initial:{adult:boolean;chat:boolean}|null}){
 const [message,setMessage]=useState(initial?'Saved test status: chat '+(initial.chat?'permitted':'not permitted')+'; adult proof '+(initial.adult?'recorded':'not recorded')+'.':'');
 const [attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false);
 const seen=useRef(new Set<string>());
 const queue=useRef<Promise<void>>(Promise.resolve());
 const submit=useCallback((value:{claimToken:string}|{refresh:true})=>{
  if('claimToken' in value){if(seen.current.has(value.claimToken))return;seen.current.add(value.claimToken);}
  queue.current=queue.current.catch(()=>{}).then(async()=>{
  setBusy(true);
  try{const response=await fetch('/api/kid/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});const result=await response.json() as {ok?:boolean;message?:string;adult?:boolean;chat?:boolean;pending?:boolean};setMessage(response.ok&&result.ok&&typeof result.chat==='boolean'?'Test result confirmed. AI chat: '+(result.chat?'permitted':'not permitted')+'; verified adult: '+(result.adult?'yes':'no')+'. Live privileges unchanged.':result.message??'Unable to confirm test result.');}catch{setMessage('Could not contact Chromatic. Restart the test if needed.');}finally{setBusy(false);}
 });return queue.current;
 },[]);
 const onSession=useCallback(()=>{void submit({refresh:true});},[submit]);
 return <div className="dashboard-card"><KidCoreProvider publishableKey={publishableKey} baseUrl={baseUrl} declare={{permissions:[{name:'ai-chat'},{name:'ai-memory'}],privacyPolicyUrl:'https://chromatic.bot/privacy',termsOfServiceUrl:'https://chromatic.bot/terms',supportEmail:'support@chromatic.bot',iconUrl:'https://chromatic.bot/kid-app-icon.png'}}><KidSessionProvider key={attempt} jurisdiction="auto" sessionId={attempt===0?sessionId:undefined} onClaim={token=>void submit({claimToken:token})} onSession={onSession}><KidAgeGate><KidAgeGatePending><p>Test authorization pending. Follow the k-ID instructions.</p></KidAgeGatePending><KidAgeGateProhibited><p>Test access not permitted.</p></KidAgeGateProhibited><KidAgeGateFail><p>Test verification denied or expired.</p></KidAgeGateFail><KidAgeGateError><p>Verification service unavailable. Restart the test.</p></KidAgeGateError><KidAgeGatePass><p>Age gate completed. You may test adult age assurance below if eligible.</p><KidSessionVerifyAge/></KidAgeGatePass></KidAgeGate></KidSessionProvider></KidCoreProvider><p role="status">{busy?'Confirming with k-ID…':message}</p><button type="button" disabled={busy} onClick={()=>void submit({refresh:true})}>Refresh verified test status</button> <button type="button" disabled={busy} className="secondary" onClick={()=>{setAttempt(x=>x+1);setMessage('');}}>Restart test</button></div>;
}
