import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const cloud = url && key && ['https:', 'http:'].includes(location.protocol)
  ? createClient(url, key, { auth: { flowType: 'pkce' } })
  : undefined;

export function webReturnUrl() {
  return new URL(import.meta.env.BASE_URL, location.origin).href;
}

export function accountKey(key: string, userId?: string) {
  return userId ? `jc.account.${userId}.${key}` : key;
}
