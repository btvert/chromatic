'use client';
import {useState} from 'react';
export default function RetryRemoval(){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 return <><button type="button" disabled={busy} onClick={async()=>{setBusy(true);try{const r=await fetch('/api/kid/live/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reset:true})});const v=await r.json();if(r.ok&&v.ok){window.location.reload();return;}setMessage('Removal is still pending. Contact support@chromatic.bot for assistance.');}catch{setMessage('Could not confirm removal. Try again or contact support.');}finally{setBusy(false);}}}>Retry removal</button><p role="status">{message}</p></>;
}
