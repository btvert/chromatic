import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const files=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const patterns=[/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,/\bsb_secret_[A-Za-z0-9_-]{24,}\b/,/\bsk-(?:proj-|ant-api\d+-)?[A-Za-z0-9_-]{35,}\b/,/\bAIza[A-Za-z0-9_-]{35}\b/];
let failures=0;
for(const file of files){
 if(/(^|\/)\.env(?:\.|$)/.test(file)&&!file.endsWith('.env.example')){console.error('Tracked environment file:',file);failures++;continue;}
 if(!/\.(?:ts|tsx|js|mjs|json|md|sql|ya?ml|txt)$/.test(file)||file==='scripts/check-secrets.mjs')continue;
 const content=readFileSync(file,'utf8');
 if(patterns.some(r=>r.test(content))){console.error('Potential secret in:',file);failures++;}
}
if(failures)process.exitCode=1;else console.log('Basic tracked-file secret scan passed (not a historical scan).');
