import {test} from 'node:test';
import assert from 'node:assert/strict';
import {integerField} from '../packages/rate-limits/index.ts';
test('strict bounded policy settings',()=>{assert.equal(integerField('6',1,30),6);for(const v of [null,'','0','31','1.5','1e1','-1','Infinity',6])assert.throws(()=>integerField(v,1,30));});
