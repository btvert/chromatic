export function requireEnv(name:string, env:NodeJS.ProcessEnv=process.env):string { const value=env[name]; if(!value?.trim()) throw new Error(`Missing configuration: ${name}`); return value; }
