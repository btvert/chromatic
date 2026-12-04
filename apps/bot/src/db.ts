import {validateCredential,type ProviderId,type ProviderCredential} from '../../../packages/providers/catalog.ts';
import {open} from '../../../packages/encryption/index.ts';
export class Database {
 private url:string;
 private secret:string;
 private key:Buffer;
 constructor(url:string,secret:string,key:Buffer){this.url=url;this.secret=secret;this.key=key;}
 async rows<T>(table:string,filters:Record<string,string>,options:{select?:string;signal?:AbortSignal;quiet?:boolean}={}):Promise<T[]>{
 const url=new URL('/rest/v1/'+table,this.url);for(const [k,v] of Object.entries(filters))url.searchParams.set(k,'eq.'+v);
 if(options.select)url.searchParams.set('select',options.select);
 const res=await fetch(url,{headers:{apikey:this.secret},signal:options.signal??AbortSignal.timeout(10000)});
 if(!options.quiet)console.info('Database response',{table,status:res.status});
 if(!res.ok)throw new Error('Database unavailable');return await res.json() as T[];
 }
 async rpc<T>(name:'m6_reserve'|'m65_reserve'|'m66_reserve'|'m66_gate'|'m66_consent'|'m66_event'|'m67_visibility'|'m67_reserve'|'m610_reserve'|'m610_sync'|'m610_gate'|'m610_finish'|'m65_config'|'m65_preference'|'m6_usage'|'m6_finish'|'m5_memory'|'m6_cleanup'|'m6_uninstall',body:Record<string,unknown>):Promise<T>{
 const res=await fetch(new URL('/rest/v1/rpc/'+name,this.url),{method:'POST',headers:{apikey:this.secret,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw new Error('Quota database unavailable');
 return await res.json() as T;
 }
 async credential(source:'personal'|'guild',id:string,provider:ProviderId):Promise<ProviderCredential>{
 const rows=await this.rows<{key_version:number;nonce:string;tag:string;ciphertext:string}>('credentials',{[source==='guild'?'guild_id':'user_id']:id,provider});
 if(rows.length!==1||rows[0].key_version!==1)throw new Error('Credential unavailable');
 const row=rows[0];const decode=(v:string)=>{if(!/^\\x[0-9a-f]+$/i.test(v))throw new Error('Invalid credential');return Buffer.from(v.slice(2),'hex').toString('base64');};
 console.info('Credential decryption started');
 const plaintext=open({version:1,nonce:decode(row.nonce),tag:decode(row.tag),ciphertext:decode(row.ciphertext)},this.key,(source==='guild'?'guild:':'user:')+id+(provider==='openai'?'':':'+provider+':v1'));
 console.info('Credential decryption succeeded');
 return validateCredential(provider,provider==='openai'?{apiKey:plaintext}:JSON.parse(plaintext));
 }
}
