import {begin,env,origin} from '../../../lib/server';
import {NextResponse} from 'next/server';
export async function GET(){const u=new URL('https://discord.com/oauth2/authorize');u.search=new URLSearchParams({client_id:env('DISCORD_CLIENT_ID'),redirect_uri:origin()+'/auth/callback',response_type:'code',scope:'identify guilds',state:await begin()}).toString();return NextResponse.redirect(u);}
