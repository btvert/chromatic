import assert from 'node:assert/strict';
import {test} from 'node:test';
import {workspaceSection,workspaceSections} from '../apps/dashboard/lib/workspace-sections.ts';
test('workspace views and legacy links resolve safely',()=>{
 for(const scope of ['personal','server'] as const){
  for(const section of workspaceSections[scope])assert.equal(workspaceSection(scope,'#'+section),section);
  for(const value of ['', '#unknown','#__proto__','#constructor'])assert.equal(workspaceSection(scope,value),'overview');
 }
 assert.equal(workspaceSection('server','#roles'),'access');
 assert.equal(workspaceSection('server','#context'),'responses');
 assert.equal(workspaceSection('server','#response-visibility'),'responses');
 assert.equal(workspaceSection('personal','#roles'),'overview');
});
