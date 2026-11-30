export const cloudUrl = import.meta.env.VITE_SUPABASE_URL;
export const cloudKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const cloudEnabled = Boolean(cloudUrl && cloudKey && ['https:', 'http:'].includes(location.protocol));

export function accountKey(key: string, userId?: string) {
  return userId ? `jc.account.${userId}.${key}` : key;
}
