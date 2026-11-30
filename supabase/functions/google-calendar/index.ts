import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (key: string) => Deno.env.get(key) ?? '';
const project = env('SUPABASE_URL');
const publicKey = env('SUPABASE_ANON_KEY');
const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
const clientId = env('GOOGLE_CALENDAR_CLIENT_ID');
const secret = env('GOOGLE_CALENDAR_CLIENT_SECRET');
const callback = env('GOOGLE_CALENDAR_REDIRECT_URI') || project + '/functions/v1/google-calendar';
const allowed = env('CALENDAR_WEB_URLS').split(',').map(value => value.trim()).filter(Boolean);
const admin = createClient(project, serviceKey, { auth: { persistSession: false } });
const tokenUrl = 'https://oauth2.googleapis.com/token';
const api = 'https://www.googleapis.com/calendar/v3';

async function exchange(fields: Record<string, string>) {
  const response = await fetch(tokenUrl, {
    method: 'POST', body: new URLSearchParams({ ...fields, client_id: clientId, client_secret: secret }),
  });
  if (!response.ok) throw new Error('google-token');
  return await response.json();
}

async function finish(url: URL) {
  const state = url.searchParams.get('state') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(state)) return new Response('Invalid state', { status: 400 });
  const { data, error } = await admin.from('google_calendar_oauth_states').select('return_url')
    .eq('state', state).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error || !data || !allowed.includes(data.return_url)) return new Response('Expired state', { status: 400 });
  const returnUrl = new URL(data.return_url);
  const code = url.searchParams.get('code');
  if (code) {
    returnUrl.searchParams.set('calendarCode', code);
    returnUrl.searchParams.set('calendarState', state);
  } else {
    returnUrl.searchParams.set('googleCalendar', 'failed');
  }
  return new Response(null, { status: 303, headers: { Location: returnUrl.href, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}

async function google(access: string, path: string, options: RequestInit = {}) {
  return await fetch(api + path, {
    ...options, headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json', ...options.headers },
  });
}

Deno.serve(async request => {
  if (request.method === 'GET') return await finish(new URL(request.url));

  const origin = request.headers.get('origin') ?? '';
  const cors = new Headers({
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
    'Cache-Control': 'no-store', 'Vary': 'Origin',
  });
  if (allowed.some(url => new URL(url).origin === origin)) cors.set('Access-Control-Allow-Origin', origin);
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return reply({ error: 'method' }, 405);
  const anon = createClient(project, publicKey, { auth: { persistSession: false } });
  const bearer = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!bearer) return reply({ error: 'auth' }, 401);
  const { data: { user }, error: authError } = await anon.auth.getUser(bearer);
  if (authError || !user) return reply({ error: 'auth' }, 401);

  try {
    const body = await request.json();
    const { action } = body;
    if (action === 'finish') {
      if (typeof body.state !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.state) || typeof body.code !== 'string') {
        return reply({ error: 'state' }, 400);
      }
      const { data, error } = await admin.from('google_calendar_oauth_states').delete().eq('state', body.state)
        .eq('user_id', user.id).gt('expires_at', new Date().toISOString()).select('state').maybeSingle();
      if (error || !data) return reply({ error: 'state' }, 400);
      const tokens = await exchange({ grant_type: 'authorization_code', code: body.code, redirect_uri: callback });
      const scopes = String(tokens.scope).split(' ');
      if (!tokens.refresh_token || !scopes.includes('https://www.googleapis.com/auth/calendar.events')
        || !scopes.includes('https://www.googleapis.com/auth/calendar.calendarlist.readonly')) return reply({ error: 'scope' }, 400);
      const { error: saveError } = await admin.from('google_calendar_connections').upsert({ user_id: user.id, refresh_token: tokens.refresh_token });
      if (saveError) throw saveError;
      return reply({ connected: true });
    }

    if (action === 'connect') {
      if (!clientId || !secret || !allowed.includes(body.returnUrl)) return reply({ error: 'configuration' }, 400);
      const { data, error } = await admin.from('google_calendar_oauth_states').insert({ user_id: user.id, return_url: body.returnUrl }).select('state').single();
      if (error) throw error;
      // Limit stale OAuth requests without touching active requests.
      await admin.from('google_calendar_oauth_states').delete().eq('user_id', user.id).lt('expires_at', new Date().toISOString());
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({
        client_id: clientId, redirect_uri: callback, response_type: 'code', state: data.state,
        scope: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events',
        access_type: 'offline', prompt: 'consent select_account',
      }).toString();
      return reply({ url: url.href });
    }

    const { data: connection, error } = await admin.from('google_calendar_connections').select('refresh_token').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    if (action === 'status') return reply({ connected: Boolean(connection) });
    if (!connection) return reply({ error: 'connect' }, 400);
    if (action === 'disconnect') {
      const revoked = await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST', body: new URLSearchParams({ token: connection.refresh_token }),
      });
      if (!revoked.ok && revoked.status !== 400) return reply({ error: 'revoke' }, 502);
      const { error } = await admin.from('google_calendar_connections').delete().eq('user_id', user.id);
      if (error) throw error;
      return reply({ ok: true });
    }

    const tokens = await exchange({ grant_type: 'refresh_token', refresh_token: connection.refresh_token });
    const access = tokens.access_token;
    if (action === 'calendars') {
      const items = [];
      let page: string | undefined;
      do {
        const query = new URLSearchParams({ minAccessRole: 'writer' });
        if (page) query.set('pageToken', page);
        const response = await google(access, '/users/me/calendarList?' + query);
        if (!response.ok) return reply({ error: 'google-list' }, 502);
        const result = await response.json();
        items.push(...(result.items ?? []).map((item: { id: string; summary: string; summaryOverride?: string }) => ({ id: item.id, name: item.summaryOverride || item.summary })));
        page = result.nextPageToken;
      } while (page);
      return reply({ items });
    }

    if (typeof body.calendar !== 'string' || !body.calendar || body.calendar.length > 1024) return reply({ error: 'calendar' }, 400);
    const eventsPath = '/calendars/' + encodeURIComponent(body.calendar) + '/events';
    if (action === 'events') {
      const params = new URLSearchParams({ maxResults: '2500', singleEvents: 'false', showDeleted: 'true' });
      if (typeof body.page === 'string') params.set('pageToken', body.page);
      const response = await google(access, eventsPath + '?' + params);
      if (!response.ok) return reply({ error: 'google-events' }, 502);
      const result = await response.json();
      return reply({ items: result.items ?? [], next: result.nextPageToken });
    }
    if (action !== 'write') return reply({ error: 'action' }, 400);
    const id = body.id;
    if (typeof id !== 'string' || !id || id.length > 1024) return reply({ error: 'id' }, 400);
    const path = eventsPath + '/' + encodeURIComponent(id);
    const etag = typeof body.etag === 'string' ? body.etag : '';
    const entry = body.entry;
    if (entry === null && !etag) return reply({ error: 'etag' }, 400);
    let response: Response;
    if (entry === null) {
      response = await google(access, path + '?sendUpdates=none', { method: 'DELETE', headers: { 'If-Match': etag } });
    } else {
      if (!entry || typeof entry.summary !== 'string' || !entry.start || !entry.end) return reply({ error: 'entry' }, 400);
      const patch = { summary: entry.summary, description: entry.description ?? '', start: entry.start, end: entry.end };
      response = await google(access, (etag ? path : eventsPath) + '?sendUpdates=none', {
        method: etag ? 'PATCH' : 'POST',
        headers: etag ? { 'If-Match': etag } : {},
        body: JSON.stringify(etag ? patch : { id, ...patch }),
      });
    }
    if ([404, 409, 410, 412].includes(response.status)) return reply({ stale: true });
    if (!response.ok) return reply({ error: 'google-write' }, 502);
    return reply({ item: response.status === 204 ? null : await response.json() });
  } catch {
    return reply({ error: 'request' }, 500);
  }
});
