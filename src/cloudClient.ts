import { createClient } from '@supabase/supabase-js';
import { cloudEnabled, cloudKey, cloudUrl } from './cloudConfig';

export const cloud = cloudEnabled
  ? createClient(cloudUrl, cloudKey, { auth: { flowType: 'pkce' } })
  : undefined;

export function webReturnUrl() {
  return new URL(import.meta.env.BASE_URL, location.origin).href;
}
