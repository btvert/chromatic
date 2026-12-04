import {test} from 'node:test';import assert from 'node:assert/strict';import {allowed,chunks,funding} from '../apps/bot/src/policy.ts';
test('deny overrides allow',()=>{assert.equal(allowed(['a','b'],[{role_id:'a',allowed:true},{role_id:'b',allowed:false}]),false);assert.equal(allowed([],[]),false);assert.equal(allowed(['a'],[{role_id:'a',allowed:true}]),true);});
test('funding never falls back on invalid selection',()=>{assert.throws(()=>funding('bad','personal','guild'));assert.throws(()=>funding(null,null,null));assert.equal(funding('guild','personal',null),'guild');});
test('chunks preserve unicode',()=>{const s='😀'.repeat(2000);const parts=chunks(s);assert.equal(parts.join(''),s);assert.ok(parts.every(p=>p.length<=2000));});
