// Test results and self-declared adulthood never unlock the adult profile.
export type Visibility='public'|'private'|'private-only';
export type Eligibility={environment:'test'|'live';chat:boolean;memory:boolean;adult:boolean;checkedAt:string};
export function sessionEligibility(raw:unknown,environment:'test'|'live',now=new Date()):Eligibility{
 const s=raw as {status?:string;ageStatus?:string;ageCategory?:string;permissions?:{name?:string;enabled?:boolean;managedBy?:string}[];ageVerification?:{verifiedAge?:number;platformName?:string};requiredDataProcessingConsentFor?:unknown[]}|null;
 const active=s?.status==='ACTIVE'&&Array.isArray(s.permissions)&&(s.requiredDataProcessingConsentFor===undefined||Array.isArray(s.requiredDataProcessingConsentFor)&&s.requiredDataProcessingConsentFor.length===0);
 const permitted=(name:string)=>{
  if(!active)return false;
  const matches=s!.permissions!.filter(x=>x?.name===name);
  return matches.length===1&&matches[0].enabled===true&&(matches[0].managedBy==='PLAYER'||matches[0].managedBy==='GUARDIAN');
 };
 const chat=permitted('ai-chat'),memory=chat&&permitted('ai-memory');
 const adult=active===true&&s?.ageStatus==='LEGAL_ADULT'&&s.ageCategory==='adult'&&s.ageVerification?.platformName==='k-id'&&typeof s.ageVerification.verifiedAge==='number'&&Number.isFinite(s.ageVerification.verifiedAge)&&s.ageVerification.verifiedAge>=18;
 return {environment,chat,memory,adult:adult===true,checkedAt:now.toISOString()};
}
export function adultEligible(e:Eligibility|null,now=Date.now()){return !!e&&e.environment==='live'&&e.chat&&e.adult&&Number.isFinite(Date.parse(e.checkedAt))&&Date.parse(e.checkedAt)<=now&&now-Date.parse(e.checkedAt)<300000;}
export function delivery(mode:Visibility,explicit:boolean|null,adult:boolean,teenAllowed:boolean,baselineAllowed:boolean,slash:boolean):'public'|'private'|'withhold'|'use-slash'{
 if(!baselineAllowed||!teenAllowed&&!adult)return 'withhold';
 const priv=mode==='private-only'||explicit===true||mode==='private'&&explicit!==false||!teenAllowed;
 return priv?(slash?'private':'use-slash'):'public';
}
// A conservative interim youth filter; not comprehensive semantic classification.
// A production teen-specific classifier is required before relaxing public delivery.
export const teenInstructions='For all audiences, use age-appropriate educational language. Avoid sexual or romantic AI companionship, graphic violence, harmful dieting, gambling, substance use facilitation, dangerous challenges and emotional dependency. Do not solicit sensitive personal information. Offer supportive help where appropriate.';
