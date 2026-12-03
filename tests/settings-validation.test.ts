import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fundingConflict,settingsConflict,validateSettingsChoices,namedInteger,SettingsValidationError,limits} from '../apps/dashboard/lib/settings-validation.ts';

test('enabled configuration requires a channel; disabling remains possible',()=>{
 assert.match(settingsConflict(true,[],'both','personal')??'',/at least one permitted channel/);
 assert.throws(()=>validateSettingsChoices(true,[],'both','personal'),SettingsValidationError);
 assert.equal(settingsConflict(false,[],'both','personal'),null);
 assert.doesNotThrow(()=>validateSettingsChoices(false,[],'personal','personal'));
 assert.doesNotThrow(()=>validateSettingsChoices(true,['channel'],'both','personal'));
});
test('both funding sources can be default when both are allowed; single-source conflicts are explicit',()=>{
 for(const mode of ['both','personal','guild'])for(const payer of ['personal','guild']){
  const valid=mode==='both'||mode===payer;
  assert.equal(fundingConflict(mode,payer)===null,valid);
  if(!valid)assert.match(fundingConflict(mode,payer)??'',/Default funding/);
 }
 assert.match(fundingConflict('other','personal')??'',/allowed funding/);
 assert.match(fundingConflict('both',null)??'',/default funding/);
});
test('named numeric limits accept existing bounds and reject invalid values with field-specific errors',()=>{
 assert.equal(limits.length,8);
 for(const [,label,min,max,initial] of limits){
  assert.equal(namedInteger(String(min),min,max,label),min);
  assert.equal(namedInteger(String(max),min,max,label),max);
  assert.equal(namedInteger(String(initial),min,max,label),initial);
  for(const value of ['',null,'1.5',String(min-1),String(max+1)]){
   assert.throws(()=>namedInteger(value,min,max,label),error=>error instanceof SettingsValidationError&&error.message.includes(label));
  }
 }
 assert.throws(()=>namedInteger('8193',256,8192,'Context budget'),/Context budget must be a whole number from 256 to 8,192/);
});
