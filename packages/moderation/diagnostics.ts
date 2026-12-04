// Closed diagnostic vocabulary: never retain exception text, upstream messages, bodies,
// arbitrary header values, credentials, prompts or provider-generated content.
export type SafetyLayer='baseline'|'context'|'validation'|'unknown';
export type SafetyFailure='configuration'|'invalid_input'|'missing_scope'|'authentication'|'permission'|'model_access'|'billing'|'rate_limit'|'invalid_request'|'upstream'|'http_error'|'timeout'|'network'|'invalid_response'|'refusal'|'incomplete'|'unexpected';
export type SafetyDiagnostic={layer:SafetyLayer;failure:SafetyFailure;httpStatus?:number};
export const BASELINE_TIMEOUT_MS=6000;
export const CONTEXT_TIMEOUT_MS=12000;

export class ModerationUnavailable extends Error{
 readonly diagnostic:Readonly<SafetyDiagnostic>;
 constructor(layer:SafetyLayer='unknown',failure:SafetyFailure='unexpected',httpStatus?:number){
  super('Safety classification unavailable');
  this.name='ModerationUnavailable';
  this.diagnostic=Object.freeze({layer,failure,...(Number.isInteger(httpStatus)&&httpStatus!>=400&&httpStatus!<=599?{httpStatus}:{})});
 }
}
export function safetyDiagnostic(error:unknown):SafetyDiagnostic{
 if(error instanceof ModerationUnavailable)return {...error.diagnostic};
 return {layer:'unknown',failure:'unexpected'};
}
export function normalizeFailure(error:unknown,layer:SafetyLayer,signal?:AbortSignal):ModerationUnavailable{
 if(error instanceof ModerationUnavailable)return error;
 if(signal?.aborted||(error instanceof Error&&['TimeoutError','AbortError'].includes(error.name)))return new ModerationUnavailable(layer,'timeout');
 return new ModerationUnavailable(layer,'network');
}
export async function httpFailure(layer:SafetyLayer,response:Response):Promise<ModerationUnavailable>{
 const status=response.status;
 // Use exact comparisons only, never copy the provider's arbitrary error strings into logs.
 const payload=await response.json().catch(()=>null) as {error?:{code?:unknown}}|null;
 const code=payload?.error?.code;
 let failure:SafetyFailure;
 if(code==='missing_scope')failure='missing_scope';
 else if(code==='insufficient_quota'||code==='billing_hard_limit_reached'||status===402)failure='billing';
 else if(status===401)failure='authentication';
 else if(status===403)failure='permission';
 else if(status===404||code==='model_not_found')failure='model_access';
 else if(status===429)failure='rate_limit';
 else if(status===400||status===422)failure='invalid_request';
 else if(status>=500)failure='upstream';
 else failure='http_error';
 return new ModerationUnavailable(layer,failure,status);
}
export async function safetyJSON(response:Response,layer:SafetyLayer,signal:AbortSignal):Promise<unknown>{
 try{return await response.json();}
 catch(error){
  if(signal.aborted||(error instanceof Error&&['TimeoutError','AbortError'].includes(error.name)))throw new ModerationUnavailable(layer,'timeout');
  throw new ModerationUnavailable(layer,'invalid_response');
 }
}
