import type {Metadata} from 'next';
import PolicyPage from '../policy-page';
import {policies} from '../../lib/policies';
export const metadata:Metadata={title:policies.terms.title+' | chromatic',description:policies.terms.description};
export default function Page(){return <PolicyPage kind="terms"/>;}
