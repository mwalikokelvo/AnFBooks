/* Account-sync requests, made for the library page through the native
   shell so a user-entered remote HTTPS (or loopback) sync server works
   without widening the page CSP to arbitrary origins. Narrow by design:
   only the account-sync API paths/methods below, only to the exact
   server the user entered and consented to in the panel, no URL
   credentials, no cookies, no redirects. Bodies are the client's
   already-encrypted JSON; the shell never sees plaintext or keys. */
'use strict';
const LIMIT = 16 * 1024 * 1024, TIMEOUT = 60000;
const NAMESPACES = ['anf', 'books', 'spanish', 'kevoroom'];

function server(value) {
  try {
    const text = String(value || '').trim();
    const u = new URL(text);
    const loopback = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loopback)) return null;
    if (u.username || u.password || u.search || u.hash || text.length > 500) return null;
    return text.replace(/\/+$/, '');
  } catch { return null; }
}

// The complete account-sync API surface. Anything else is refused, so
// this bridge can never become a general-purpose request proxy.
function allowedCall(method, path) {
  if (typeof path !== 'string' || path.length > 200 || path.includes('?') || path.includes('#')) return false;
  if (method === 'POST' && [
    '/api/account/register', '/api/account/login', '/api/account/salt',
    '/api/account/reset', '/api/account/signout-everywhere',
    '/api/account/passkey/register/options', '/api/account/passkey/register/verify',
    '/api/account/passkey/login/options', '/api/account/passkey/login/verify',
  ].includes(path)) return true;
  if (method === 'GET' && ['/api/account/devices', '/api/account/export'].includes(path)) return true;
  if (method === 'DELETE' && path === '/api/account') return true;
  if (method === 'POST' && /^\/api\/account\/devices\/[A-Za-z0-9._-]{1,100}\/revoke$/.test(path)) return true;
  const sync = path.match(/^\/api\/sync\/([a-z]+)$/);
  if (sync && NAMESPACES.includes(sync[1]) && (method === 'GET' || method === 'PUT')) return true;
  return false;
}

// Turns the page's request into {url, method, headers, body}; throws a
// plain message when it is not valid.
function build(value) {
  const base = server(value && value.server);
  if (!base) throw new Error('Enter the sync server address: an https address, or http on this device (localhost).');
  const method = value && value.method;
  if (!allowedCall(method, value && value.path)) throw new Error('Invalid account-sync request.');
  const headers = { Accept: 'application/json' };
  if (value.token !== undefined && value.token !== null) {
    if (typeof value.token !== 'string' || !value.token || value.token.length > 4096 || /[\u0000-\u001f]/.test(value.token)) {
      throw new Error('Invalid account-sync request.');
    }
    headers.Authorization = 'Bearer ' + value.token;
  }
  let body;
  if (value.bodyText !== undefined && value.bodyText !== null) {
    if (typeof value.bodyText !== 'string' || value.bodyText.length > LIMIT) {
      throw new Error('The account-sync request is too large.');
    }
    body = value.bodyText;
    headers['Content-Type'] = 'application/json';
  }
  return { url: base + value.path, method, headers, body };
}

/** Returns {status, bodyText} or {error: plain message}. */
async function request(value, fetcher = fetch) {
  let call;
  try { call = build(value); } catch (e) { return { error: e.message }; }
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const response = await fetcher(call.url, {
      method: call.method, headers: call.headers, body: call.body,
      redirect: 'error', credentials: 'omit', cache: 'no-store', signal: controller.signal,
    });
    if (Number(response.headers && response.headers.get && response.headers.get('content-length')) > LIMIT) {
      controller.abort();
      return { error: 'The sync server sent too much data.' };
    }
    const parts = []; let size = 0;
    if (response.body) {
      const reader = response.body.getReader();
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        size += chunk.byteLength;
        if (size > LIMIT) { controller.abort(); return { error: 'The sync server sent too much data.' }; }
        parts.push(chunk);
      }
    }
    const bodyText = Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength))).toString('utf8');
    return { status: response.status, bodyText };
  } catch {
    return { error: 'Could not reach the sync server.' };
  } finally { clearTimeout(timer); }
}

module.exports = { server, allowedCall, build, request, LIMIT };
