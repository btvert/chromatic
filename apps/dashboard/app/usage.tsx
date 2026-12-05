import {workspaceUrl} from '../lib/routes';
export type UsageRow={funding:string|null;provider?:string;model?:string|null;requests:number;successes:number;failures:number;released:number;pending:number;unknown:number;input_tokens:number;output_tokens:number;latency_ms:number;quota_24h:number};
const fmt=(n:number)=>Number(n).toLocaleString('en-US');
export function UsageSummary({rows}:{rows:UsageRow[]}){
 const sum=(key:'requests'|'successes'|'input_tokens'|'output_tokens')=>rows.reduce((n,row)=>n+Number(row[key]),0);
 return <div className="metric-grid"><div><span>Requests</span><strong>{fmt(sum('requests'))}</strong></div><div><span>Actual tokens</span><strong>{fmt(sum('input_tokens')+sum('output_tokens'))}</strong></div><div><span>Successful</span><strong>{fmt(sum('successes'))}</strong></div></div>;
}
export default function Usage({rows,days,guild,quotaLimit}:{rows:UsageRow[];days:number;guild?:string;quotaLimit?:number}){
 const sum=(key:Exclude<keyof UsageRow,'funding'|'provider'|'model'>)=>rows.reduce((n,row)=>n+Number(row[key]),0);
 const spent=sum('quota_24h');
 return <div className="usage-panel"><nav className="period-tabs" aria-label="Usage period">{[1,7,30].map(n=><a key={n} aria-current={n===days?'page':undefined} href={workspaceUrl(guild,n,'usage')}>{n===1?'24 hours':n+' days'}</a>)}</nav>
  <UsageSummary rows={rows}/>
  {quotaLimit!==undefined&&<div className="quota-display"><div><span>24-hour server budget</span><strong>{fmt(Math.max(0,quotaLimit-spent))} remaining</strong></div><progress aria-label="Server token budget consumed" max={quotaLimit} value={Math.min(spent,quotaLimit)}/><small>{fmt(spent)} / {fmt(quotaLimit)} tokens</small></div>}
  {rows.length>0&&<div className="usage-breakdown"><h3>Token usage by model and funding source</h3>{rows.map(row=>{const total=Number(row.input_tokens)+Number(row.output_tokens);const all=rows.reduce((n,r)=>n+Number(r.input_tokens)+Number(r.output_tokens),0);return <div className="usage-bar-row" key={[row.funding,row.provider,row.model].join(':')}><div><span>{row.provider??'openai'} / {row.model??'Legacy'} · {row.funding??'legacy'}</span><strong>{fmt(total)}</strong></div><progress aria-label={'Token share for '+(row.model??'legacy')+' '+(row.funding??'legacy')} max={Math.max(1,all)} value={total}/></div>;})}</div>}
  {!rows.length?<p>No usage in this period.</p>:rows.map(row=><div className="usage-row" key={[row.funding,row.provider,row.model].join(':')}><div className="usage-row-heading"><strong>{row.funding==='guild'?'Server key':row.funding==='personal'?'Personal key':'Legacy'} · {row.provider??'openai'}{row.model?' / '+row.model:''}</strong><strong>{fmt(Number(row.input_tokens)+Number(row.output_tokens))} tokens</strong></div><dl className="usage-details">{Object.entries({Requests:row.requests,Success:row.successes,Failure:row.failures,Released:row.released,Pending:row.pending,Unknown:row.unknown,Input:row.input_tokens,Output:row.output_tokens,'Mean latency':fmt(row.latency_ms)+' ms','24h quota':row.quota_24h}).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{typeof value==='number'?fmt(value):value}</dd></div>)}</dl></div>)}
  <p className="small-note">Actual tokens are provider-reported. Unknown outcomes count conservatively against quota. Requests include admitted attempts, not policy denials.</p>
 </div>;
}
