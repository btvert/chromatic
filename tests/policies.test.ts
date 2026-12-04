import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {policies,policyMarkdown,policyNotice} from '../apps/dashboard/lib/policies.ts';

test('public policy content and repository documents stay identical',()=>{
 for(const kind of ['terms','privacy'] as const){
  assert.equal(readFileSync('docs/'+kind+'.md','utf8'),policyMarkdown(kind));
  const policy=policies[kind];
  assert.equal(new Set(policy.sections.map(s=>s.id)).size,policy.sections.length);
  for(const s of policy.sections){assert.match(s.id,/^[a-z][a-z0-9-]*$/);assert.ok(s.paragraphs.length);}
  for(const l of policy.links)assert.equal(new URL(l.href).protocol,'https:');
 }
});
test('preview terms preserve payer, charges, rights and unresolved launch gates',()=>{
 const content=policyMarkdown('terms');
 for(const fragment of ['Personal funding','Server funding','Failed, partial, cancelled or repeated requests','not invoices','AGPL-3.0-only','mandatory consumer protections','support@chromatic.bot','does not guarantee inference access'])assert.ok(content.includes(fragment),fragment);
 assert.match(policyNotice,/before public launch/);
});
test('privacy explains optional memory, external processing and deletion limits',()=>{
 const content=policyMarkdown('privacy');
 for(const fragment of ['24 hours','30 days','five recent exchanges','support@chromatic.bot','does not delete Discord messages','encrypted at rest','member opts in'])assert.ok(content.toLowerCase().includes(fragment.toLowerCase()),fragment);
});

test('policy source and security references use the organization repository',()=>{
 const base='https://github.com/chromatic-bots/chromatic/blob/main/';
 assert.ok(policies.terms.links.some(l=>l.href===base+'LICENSE'));
 for(const kind of ['terms','privacy'] as const)assert.ok(policies[kind].links.some(l=>l.href===base+'SECURITY.md'));
});

test('retired provider is absent from public policies',()=>{for(const kind of ['terms','privacy'] as const)assert.doesNotMatch(policyMarkdown(kind),/gemini/i);});
