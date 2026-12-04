import assert from 'node:assert/strict';
import {test} from 'node:test';
import {admissionModel,DEFAULT_MODEL,fundingSuggestions,maySuggest,modelSuggestions,type SuggestionSettings} from '../apps/bot/src/suggestions.ts';

const s:SuggestionSettings={enabled:true,allowed_channels:['channel'],allowed_funding:'both',provider:'openai',model:'gpt-4.1',allowed_models:['openai:gpt-4o','anthropic:claude-sonnet-4-6']};
const values=(choices:{value:string}[])=>choices.map(c=>c.value);
test('funding suggestions track current guild policy and typed query',()=>{
 assert.deepEqual(values(fundingSuggestions('personal','')),['personal']);
 assert.deepEqual(values(fundingSuggestions('guild','')),['guild']);
 assert.deepEqual(values(fundingSuggestions('both','')),['personal','guild']);
 assert.deepEqual(values(fundingSuggestions('both','SER')),['guild']);
 assert.deepEqual(fundingSuggestions('personal','server'),[]);
 assert.deepEqual(fundingSuggestions('invalid',''),[]);
});
test('model suggestions show default and explicit allowed alternatives only',()=>{
 assert.deepEqual(values(modelSuggestions(s,'',null)),[DEFAULT_MODEL,'openai:gpt-4o','anthropic:claude-sonnet-4-6']);
 assert.deepEqual(values(modelSuggestions({...s,allowed_models:[]},'',null)),[DEFAULT_MODEL]);
 assert.match(modelSuggestions(s,'',null)[0].name,/gpt-4\.1/);
 assert.deepEqual(values(modelSuggestions(s,'claude',null)),['anthropic:claude-sonnet-4-6']);
 assert.deepEqual(values(modelSuggestions({...s,allowed_models:['openai:gpt-4o','openai:gpt-4o','openai:gpt-4o:bad','unknown:fake','gemini:obsolete']},'',null)),[DEFAULT_MODEL,'openai:gpt-4o']);
 assert.deepEqual(values(modelSuggestions({...s,allowed_models:['openai:gpt-4.1']},'',null)),[DEFAULT_MODEL,'openai:gpt-4.1']);
});
test('known funding filters models by configured provider metadata',()=>{
 assert.deepEqual(values(modelSuggestions(s,'','personal',new Set(['anthropic']))),['anthropic:claude-sonnet-4-6']);
 assert.deepEqual(values(modelSuggestions(s,'','guild',new Set(['openai']))),[DEFAULT_MODEL,'openai:gpt-4o']);
 assert.deepEqual(modelSuggestions(s,'','guild',new Set()),[]);
 assert.deepEqual(modelSuggestions(s,'','guild'),[]);
 assert.deepEqual(modelSuggestions({...s,allowed_funding:'personal'},'','guild',new Set(['openai'])),[]);
 assert.deepEqual(modelSuggestions(s,'','arbitrary',new Set(['openai'])),[]);
});
test('suggestions require enabled service, configured guild/channel and allowed role with deny precedence',()=>{
 const allow={role_id:'role',allowed:true},deny={role_id:'blocked',allowed:false};
 assert.equal(maySuggest(s,'channel',['role'],[allow],true),true);
 assert.equal(maySuggest(s,'other',['role'],[allow],true),false);
 assert.equal(maySuggest(s,'channel',['role','blocked'],[allow,deny],true),false);
 assert.equal(maySuggest(s,'channel',['other'],[allow],true),false);
 assert.equal(maySuggest(s,'channel',['role'],[allow],false),false);
 assert.equal(maySuggest({...s,enabled:false},'channel',['role'],[allow],true),false);
 assert.equal(maySuggest(undefined,'channel',['role'],[allow],true),false);
});
test('default alias delegates to atomic admission; all explicit typed values remain unchanged',()=>{
 assert.equal(admissionModel(DEFAULT_MODEL),null);
 assert.equal(admissionModel(null),null);
 assert.equal(admissionModel('openai:gpt-4o'),'openai:gpt-4o');
 assert.equal(admissionModel('unauthorized:model'),'unauthorized:model');
 assert.equal(admissionModel(''),'');
});

test('retired provider is never suggested even from stale settings',()=>{assert.deepEqual(modelSuggestions({...s,provider:'gemini',model:'gemini-3.8-flash',allowed_models:['gemini:gemini-3.8-flash']},'',null),[]);});
