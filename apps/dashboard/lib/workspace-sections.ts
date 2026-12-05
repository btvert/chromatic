export type WorkspaceScope='personal'|'server';
export const workspaceSections={
 personal:['overview','age-assurance','credentials','memory','usage','privacy'],
 server:['overview','general','access','providers','responses','limits','usage']
} as const;
const legacyServer:Record<string,string>={roles:'access',context:'responses','response-visibility':'responses'};
export function workspaceSection(scope:WorkspaceScope,hash:string):string{
 const raw=hash.replace(/^#/,'');
 const candidate=scope==='server'?(Object.hasOwn(legacyServer,raw)?legacyServer[raw]:raw):raw;
 return (workspaceSections[scope] as readonly string[]).includes(candidate)?candidate:'overview';
}
