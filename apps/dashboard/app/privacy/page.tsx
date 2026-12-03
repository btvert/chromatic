import type {Metadata} from 'next';
import PolicyPage from '../policy-page';
import {policies} from '../../lib/policies';
export const metadata:Metadata={title:policies.privacy.title+' | chromatic',description:policies.privacy.description};
export default function Page(){return <PolicyPage kind="privacy"/>;}
