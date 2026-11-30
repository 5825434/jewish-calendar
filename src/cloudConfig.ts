export const cloudUrl = import.meta.env.VITE_SUPABASE_URL;
export const cloudKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const webPlatform = ['https:', 'http:'].includes(location.protocol);
export const installedApp = location.protocol === 'calendar:'
  || matchMedia('(display-mode: standalone)').matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const cloudEnabled = Boolean(cloudUrl && cloudKey && webPlatform);
export const googleEnabled = import.meta.env.VITE_GOOGLE_ENABLED === 'true';

export function accountKey(key: string, userId?: string) {
  return userId ? `jc.account.${userId}.${key}` : key;
}
