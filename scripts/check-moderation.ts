// Run from the bot container: npm run check:moderation
// Sends only fixed synthetic examples; does not read Discord/Supabase or print secrets.
import {probeSafety} from '../packages/moderation/probe.ts';
import {safetyDiagnostic} from '../packages/moderation/diagnostics.ts';
async function main(){
 try{
  const result=await probeSafety(process.env.CHROMATIC_MODERATION_API_KEY);
  console.log(JSON.stringify(result,null,2));
  if(!result.ok)process.exitCode=1;
 }catch(error){console.error(JSON.stringify({ok:false,diagnostic:safetyDiagnostic(error)}));process.exitCode=1;}
}
void main();
