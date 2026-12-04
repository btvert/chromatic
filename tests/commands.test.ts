import assert from 'node:assert/strict';
import {test} from 'node:test';
import {extraCommands,adminCommands,limitRanges,modelChoices} from '../apps/bot/src/commands/catalog.ts';
test('command definitions are unique and complete',()=>{
 const defs=extraCommands();
 assert.equal(defs.length,19);
 assert.equal(new Set(defs.map(x=>x.name)).size,defs.length);
 for(const name of ['help','setup','ping','status','about','invite','support','dashboard','privacy','models','profile','keys','preferences','usage','diagnose','config','report','consent','verify'])assert.ok(defs.some(x=>x.name===name));
 for(const d of defs){assert.deepEqual(d.contexts,[0]);if(adminCommands.has(d.name))assert.equal(d.default_member_permissions,'32');}
});
test('config definitions are bounded and cannot accept keys',()=>{
 const config=extraCommands().find(x=>x.name==='config')!;
 assert.equal(config.options?.length,14);
 assert.ok(config.options?.some(x=>x.name==='threads'));
 assert.ok(config.options?.some(x=>x.name==='clear-memory'));
 assert.ok(!config.options?.some(x=>/key|credential/.test(x.name)));
 assert.equal(limitRanges.guild_concurrency[1],8);
 assert.ok(modelChoices.every(x=>x.value.includes(':')));
});

import {containsLikelyKey} from '../apps/bot/src/policy.ts';
test('accidental credential guard detects likely keys but not ordinary prose',()=>{
 assert.equal(containsLikelyKey('sk-'+'a'.repeat(25)),true);
 assert.equal(containsLikelyKey('AIza'+'z'.repeat(35)),true);
 assert.equal(containsLikelyKey('API keys belong in the dashboard.'),false);
});
