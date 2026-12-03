import assert from 'node:assert/strict';
import {test} from 'node:test';
import {dashboardPath,workspaceUrl,inviteUrl,sourceUrl,docsUrl} from '../apps/dashboard/lib/routes.ts';

test('workspace links preserve guild, usage period and section on the dedicated route',()=>{
 assert.equal(workspaceUrl(),dashboardPath);
 assert.equal(workspaceUrl('1234567890'),'/dashboard?guild=1234567890');
 assert.equal(workspaceUrl('1234567890',7,'usage'),'/dashboard?guild=1234567890&days=7#usage');
 assert.equal(workspaceUrl(undefined,30,'usage'),'/dashboard?days=30#usage');
 assert.equal(workspaceUrl(undefined,undefined,'credentials'),'/dashboard#credentials');
 assert.equal(workspaceUrl('x&days=7',undefined,'usage'),'/dashboard?guild=x%26days%3D7#usage');
});
test('public installation uses Discord bot scopes and existing minimum permissions, without login scope',()=>{
 const url=new URL(inviteUrl('1234567890')!);
 assert.equal(url.origin,'https://discord.com');
 assert.equal(url.pathname,'/oauth2/authorize');
 assert.equal(url.searchParams.get('client_id'),'1234567890');
 assert.equal(url.searchParams.get('scope'),'bot applications.commands');
 assert.equal(url.searchParams.get('permissions'),'274877975552');
 assert.equal(BigInt(url.searchParams.get('permissions')!)&8n,0n);
 assert.equal(BigInt(url.searchParams.get('permissions')!)&(1n<<38n),1n<<38n);
 for(const field of ['guild_id','disable_guild_select','redirect_uri','state','client_secret','response_type'])assert.equal(url.searchParams.has(field),false);
 const fixed=new URL(inviteUrl('1234567890','9876543210')!);
 assert.equal(fixed.searchParams.get('guild_id'),'9876543210');
 assert.equal(fixed.searchParams.get('disable_guild_select'),'true');
 assert.equal(inviteUrl(undefined),null);
 assert.equal(inviteUrl('bad'),null);
 assert.equal(inviteUrl('1234567890','bad'),null);
});

test('public source and documentation use the organization repository',()=>{
 assert.equal(sourceUrl,'https://github.com/chromatic-bots/chromatic');
 assert.equal(docsUrl,sourceUrl+'/blob/main/README.md');
});
