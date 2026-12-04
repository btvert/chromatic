import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chunks,formatResponse,responseLimit} from '../apps/bot/src/response-length.ts';
const footer='\n\n— Personal API key · OpenAI / fixture';
test('default cap includes footer and shortening notice in one Discord message',()=>{
 for(const answer of ['a'.repeat(6000),'😀'.repeat(3000),'A sentence. '.repeat(1000),'\x60\x60\x60js\n'+'a'.repeat(6000)]){
  const r=formatResponse(answer,footer,undefined);
  assert.equal(r.truncated,true);assert.ok(r.text.length<=2000);assert.equal(chunks(r.text).length,1);
  assert.ok(r.text.endsWith(footer));assert.match(r.body,/Response shortened/);
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(r.text));
 }
});
test('larger configured limits retain the Discord per-message ceiling and content',()=>{
 for(const limit of [4000,6000,10000]){
  const r=formatResponse('A paragraph.\n\n'.repeat(1000),footer,limit);
  const parts=chunks(r.text);
  assert.ok(r.text.length<=limit);assert.ok(parts.every(p=>p.length<=2000));assert.equal(parts.join(''),r.text);
 }
 assert.equal(formatResponse('Short answer.',footer,2000).text,'Short answer.'+footer);
 assert.equal(responseLimit(10001),2000);assert.equal(responseLimit('4000'),2000);assert.equal(responseLimit(4000),4000);
});
