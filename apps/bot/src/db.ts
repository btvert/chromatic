import {open} from '../../../packages/encryption/index.ts';
export class Database {
 private url:string;
 private secret:string;
 private key:Buffer;
 constructor(url:string,secret:string,key:Buffer){this.url=url;this.secret=secret;this.key=key;}
 async rows<T>(table:string,filters:Record<string,string>):Promise<T[]>{
 const url=new URL('/rest/v1/'+table,this.url);for(const [k,v] of Object.entries(filters))url.searchParams.set(k,'eq.'+v);
 const res=await fetch(url,{headers:{apikey:this.secret},signal:AbortSignal.timeout(10000)});
 console.info('Database response',{table,status:res.status});
 if(!res.ok)throw new Error('Database unavailable');return await res.json() as T[];
 }
 async credential(source:'personal'|'guild',id:string){
 const rows=await this.rows<{key_version:number;nonce:string;tag:string;ciphertext:string}>('credentials',{[source==='guild'?'guild_id':'user_id']:id,provider:'openai'});
 if(rows.length!==1||rows[0].key_version!==1)throw new Error('Credential unavailable');
 const row=rows[0];const decode=(v:string)=>{if(!/^\\x[0-9a-f]+$/i.test(v))throw new Error('Invalid credential');return Buffer.from(v.slice(2),'hex').toString('base64');};
 console.info('Credential decryption started');
 const plaintext=open({version:1,nonce:decode(row.nonce),tag:decode(row.tag),ciphertext:decode(row.ciphertext)},this.key,(source==='guild'?'guild:':'user:')+id);
 console.info('Credential decryption succeeded');
 return plaintext;
 }
}
