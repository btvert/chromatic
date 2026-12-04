import type {NextConfig} from 'next';
const production=process.env.NODE_ENV==='production';
const config:NextConfig={
 poweredByHeader:false,
 async headers(){const baseHeaders=[
  {key:'X-Content-Type-Options',value:'nosniff'},
  {key:'X-Frame-Options',value:'DENY'},
  {key:'Referrer-Policy',value:'no-referrer'},
  {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
  {key:'Content-Security-Policy',value:"default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'self' https://discord.com; img-src 'self' https://cdn.discordapp.com data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'"+(production?'':" 'unsafe-eval'")+"; connect-src 'self'"+(production?'':" ws:")+";"},
  ...(production?[{key:'Strict-Transport-Security',value:'max-age=31536000'}]:[])
 ];const verifyHeaders=baseHeaders.map(h=>h.key==='Content-Security-Policy'?{...h,value:h.value.replace("connect-src 'self'","connect-src 'self' https://kai-api.test.k-id.com")}:h);return [{source:'/:path*',headers:baseHeaders},{source:'/verify',headers:verifyHeaders}];}
};
export default config;
