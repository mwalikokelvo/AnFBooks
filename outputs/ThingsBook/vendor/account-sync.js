'use strict';
// Account sync (same account, many devices): client core + panel.
// Original code, no dependencies, WebCrypto only. Book files are never
// synced by this module; see the panel note. Voice-pack data is untouched.
(() => {
// Account sync client core: same account, many devices, end-to-end encrypted.
// Original small core, duplicated per app. WebCrypto only, no dependencies.
// Contract: account-sync spec (Dec 26). The server stores ciphertext only;
// the master key is derived on this device and never sent anywhere.
//
// Crypto summary:
//   salt       16 random bytes per account, stored server-side (base64).
//   masterKey  PBKDF2-HMAC-SHA256(password, salt, 600000) -> 256 bit.
//   authProof  SHA-256(masterKey || "anf-auth-v1") hex; the password and the
//              master key themselves are never sent.
//   records    AES-256-GCM(masterKey, random 12-byte IV), AAD = ns + "/" + id.
//   recovery   32 random bytes shown once as grouped base32; wraps the master
//              key under PBKDF2(recoveryKey, salt, 600000). Lost password and
//              lost recovery key means the synced data cannot be recovered.
//   passkey    WebAuthn signs in (session) but does not decrypt: decryption
//              still needs the password or the recovery key, unless a future
//              PRF wrap is stored. The UI says this plainly; nothing is faked.

const PBKDF2_ITERATIONS = 600000;
const NAMESPACES = ['anf', 'books', 'spanish', 'kevoroom'];
const AUTH_LABEL = 'anf-auth-v1';
const RECOVERY_LABEL = 'anf-recovery-v1';
const KEY_ID_LABEL = 'anf-key-id-v1';
const VERIFIER_PLAINTEXT = 'anf-account-verifier-v1';
const MAX_RECORD_BYTES = 512 * 1024;

const subtle = () => {
  const c = globalThis.crypto;
  if (!c || !c.subtle) throw new Error('WebCrypto is unavailable on this device, so account sync cannot run safely.');
  return c.subtle;
};
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes) {
  let text = '';
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 8192) text += String.fromCharCode(...view.subarray(i, i + 8192));
  return btoa(text);
}
function base64ToBytes(text) {
  // Accept standard base64 and base64url, padded or not: this client
  // emits standard base64, the server canonicalises to base64url.
  let clean = String(text || '').replace(/-/g, '+').replace(/_/g, '/');
  while (clean.length % 4) clean += '=';
  const raw = atob(clean);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
function bytesToHex(bytes) {
  return [...(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
}
function randomBytes(length) {
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
}

// --- key derivation -------------------------------------------------------

async function pbkdf2Bits(material, saltBytes) {
  const base = await subtle().importKey('raw', material, 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle().deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations: PBKDF2_ITERATIONS }, base, 256);
  return new Uint8Array(bits);
}

/** Derive the 32-byte master key from a password and the account salt (base64). */
async function deriveMasterKey(password, saltBase64) {
  if (!password) throw new Error('Enter your account password.');
  return pbkdf2Bits(encoder.encode(String(password)), base64ToBytes(saltBase64));
}

async function importAesKey(rawBytes) {
  return subtle().importKey('raw', rawBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function sha256Hex(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const joined = new Uint8Array(total);
  let at = 0;
  for (const part of parts) { joined.set(part, at); at += part.length; }
  return bytesToHex(new Uint8Array(await subtle().digest('SHA-256', joined)));
}

/** Proof sent to the server instead of the password or the master key. */
function authProof(masterKeyBytes) {
  return sha256Hex([masterKeyBytes, encoder.encode(AUTH_LABEL)]);
}

/** Proof that the caller holds the recovery key, without sending the key. */
function recoveryProof(recoveryKeyBytes) {
  return sha256Hex([recoveryKeyBytes, encoder.encode(RECOVERY_LABEL)]);
}

/**
 * Local epoch tag for a master key: SHA-256(masterKey || label), first
 * 16 hex chars. Stored only beside local records (never sent; the
 * server whitelists record fields and would strip it) so the offline
 * queue can tell which key epoch encrypted a record after a password
 * reset changes the master key. Reveals nothing usable: the master
 * key is 256-bit and the tag is a one-way hash of it.
 */
async function keyIdFor(masterKeyBytes) {
  return (await sha256Hex([masterKeyBytes, encoder.encode(KEY_ID_LABEL)])).slice(0, 16);
}

/** Wire shape of a record: local-only fields (keyId) never leave the device. */
function wireRecord(record) {
  const { keyId, ...wire } = record;
  return wire;
}

// --- record encryption ----------------------------------------------------

async function encryptRecord(masterKeyBytes, namespace, id, value) {
  const plaintext = encoder.encode(JSON.stringify(value === undefined ? null : value));
  if (plaintext.length > MAX_RECORD_BYTES) {
    throw new Error('Record "' + id + '" is ' + plaintext.length + ' bytes; account sync caps one record at ' + MAX_RECORD_BYTES + ' bytes. It was not synced.');
  }
  const iv = randomBytes(12);
  const key = await importAesKey(masterKeyBytes);
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(namespace + '/' + id) }, key, plaintext);
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) };
}

/** Throws (AES-GCM authentication failure) on a wrong key or tampered data. */
async function decryptRecord(masterKeyBytes, namespace, record) {
  const key = await importAesKey(masterKeyBytes);
  const plaintext = await subtle().decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(record.iv), additionalData: encoder.encode(namespace + '/' + record.id) },
    key, base64ToBytes(record.ciphertext));
  return JSON.parse(decoder.decode(plaintext));
}

/**
 * Raw-byte variants for reset re-encryption: plaintext bytes are
 * preserved exactly, whatever JSON shape another app wrote.
 */
async function decryptRecordRaw(masterKeyBytes, namespace, record) {
  const key = await importAesKey(masterKeyBytes);
  const plaintext = await subtle().decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(record.iv), additionalData: encoder.encode(namespace + '/' + record.id) },
    key, base64ToBytes(record.ciphertext));
  return new Uint8Array(plaintext);
}

async function encryptRecordRaw(masterKeyBytes, namespace, id, plaintextBytes) {
  const iv = randomBytes(12);
  const key = await importAesKey(masterKeyBytes);
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(namespace + '/' + id) }, key, plaintextBytes);
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) };
}

// --- recovery key ---------------------------------------------------------

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function formatRecoveryKey(bytes) {
  let bits = 0, value = 0, out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += BASE32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out.replace(/(.{4})/g, '$1-').replace(/-$/, '');
}
function parseRecoveryKey(text) {
  const clean = String(text || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  if (clean.length < 52) throw new Error('That recovery key is too short. Check it and try again.');
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | BASE32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  const bytes = new Uint8Array(out.slice(0, 32));
  if (bytes.length !== 32) throw new Error('That recovery key does not decode to 32 bytes.');
  return bytes;
}

/** Wrap the master key under the recovery key. Returns an opaque JSON string. */
async function wrapMasterKey(masterKeyBytes, recoveryKeyBytes, saltBase64) {
  const wrapKey = await pbkdf2Bits(recoveryKeyBytes, base64ToBytes(saltBase64));
  const iv = randomBytes(12);
  const key = await importAesKey(wrapKey);
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(RECOVERY_LABEL) }, key, masterKeyBytes);
  return JSON.stringify({ v: 1, iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) });
}

/** Unwrap with the recovery key. Throws on a wrong recovery key. */
async function unwrapMasterKey(wrappedKey, recoveryKeyBytes, saltBase64) {
  let blob;
  try { blob = typeof wrappedKey === 'string' ? JSON.parse(wrappedKey) : wrappedKey; } catch { throw new Error('The stored recovery wrap is unreadable.'); }
  if (!blob || !blob.iv || !blob.ciphertext) throw new Error('The stored recovery wrap is unreadable.');
  const wrapKey = await pbkdf2Bits(recoveryKeyBytes, base64ToBytes(saltBase64));
  const key = await importAesKey(wrapKey);
  const raw = await subtle().decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(blob.iv), additionalData: encoder.encode(RECOVERY_LABEL) },
    key, base64ToBytes(blob.ciphertext));
  return new Uint8Array(raw);
}

// --- version vectors and merge (identical rule on client and server) ------

/** -1: a is dominated by b, 0: equal, 1: a dominates b, 2: concurrent. */
function compareVersionVectors(a, b) {
  let aAhead = false, bAhead = false;
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const key of keys) {
    const av = (a && a[key]) || 0, bv = (b && b[key]) || 0;
    if (av > bv) aAhead = true;
    if (bv > av) bAhead = true;
  }
  if (aAhead && bAhead) return 2;
  if (aAhead) return 1;
  if (bAhead) return -1;
  return 0;
}

function writerOf(record) {
  if (record && typeof record.deviceId === 'string' && record.deviceId) return record.deviceId;
  // Records without a writer field: largest vv key, the same fallback
  // the server and the other app clients use.
  return Object.keys(record?.vv || {}).sort().pop() || '';
}

function canonicalBase64(text) {
  // Server canonicalises to base64url, this client emits standard
  // base64: identity must compare decoded bytes, not spellings.
  try { return bytesToBase64(base64ToBytes(text)); } catch { return String(text || ''); }
}
function contentKey(record) {
  // Full authenticated identity: ciphertext AND iv AND tombstone.
  // Same ciphertext under a different iv decrypts differently (or
  // fails), so iv-blind identity made merge order decide the winner
  // with no receipt — noncommutative data loss.
  return canonicalBase64(record.ciphertext) + '.' + canonicalBase64(record.iv)
    + '.' + (record.tombstone ? '1' : '0');
}
function sameContent(a, b) {
  return contentKey(a) === contentKey(b);
}

/**
 * Merge two versions of one record. Dominance wins (a causal tombstone
 * still deletes; a causal revive still revives, receipted as a
 * superseded deletion). Concurrent delete-vs-edit is deterministic,
 * never clock luck: the edited copy wins in both clock orders, with
 * the union version vector so it dominates the tombstone everywhere,
 * and the superseded deletion is receipted on both devices. Other
 * concurrent versions use last-writer-wins on updatedAt, ties go to
 * the larger device id. A loser is never dropped silently.
 */
function mergeRecords(a, b, now = Date.now()) {
  if (!a) return { winner: b, receipt: null };
  if (!b) return { winner: a, receipt: null };
  const order = compareVersionVectors(a.vv, b.vv);
  if (order === 1 || order === -1) {
    const winner = order === 1 ? a : b;
    const loser = order === 1 ? b : a;
    const receipt = !winner.tombstone && loser.tombstone ? {
      id: winner.id, reason: 'deletion-superseded',
      winnerVv: winner.vv, loserVv: loser.vv,
      winnerDevice: writerOf(winner), loserDevice: writerOf(loser),
      winnerTombstone: false, loserTombstone: true, at: now,
    } : null;
    return { winner, receipt };
  }
  if (order === 0 && sameContent(a, b)) return { winner: a, receipt: null };
  if (!!a.tombstone !== !!b.tombstone) {
    const live = a.tombstone ? b : a;
    const dead = a.tombstone ? a : b;
    const vv = { ...dead.vv };
    for (const [device, counter] of Object.entries(live.vv || {})) {
      vv[device] = Math.max(vv[device] || 0, counter);
    }
    // Equal vectors: the union dominates neither side, so bump the
    // kept copy's writer or the receipt repeats every round.
    if (order === 0) { const w = writerOf(live); vv[w] = (vv[w] || 0) + 1; }
    // Stamp past the tombstone: a server whose merge is plain
    // last-writer-wins must also accept the re-PUT winner, or the
    // earlier-clock edit never converges there and the deleter is
    // never told. Dominance merges ignore the stamp either way.
    const winner = { ...live, vv,
      updatedAt: Math.max(now, (dead.updatedAt || 0) + 1, live.updatedAt || 0) };
    return {
      winner,
      receipt: {
        id: winner.id, reason: 'concurrent-delete-vs-edit',
        winnerVv: winner.vv, loserVv: dead.vv,
        winnerDevice: writerOf(live), loserDevice: writerOf(dead),
        winnerTombstone: false, loserTombstone: true, at: now,
      },
    };
  }
  let winner, reason;
  if (order === 0) {
    // Same vv, different bytes: deterministic pick, still receipted.
    winner = contentKey(a) >= contentKey(b) ? a : b;
    reason = 'same-vv';
  } else if (a.updatedAt !== b.updatedAt) {
    winner = a.updatedAt > b.updatedAt ? a : b;
    reason = 'concurrent-lww';
  } else if (writerOf(a) !== writerOf(b)) {
    winner = writerOf(a) > writerOf(b) ? a : b;
    reason = 'concurrent-tie-device';
  } else {
    winner = contentKey(a) >= contentKey(b) ? a : b;
    reason = 'concurrent-tie-ciphertext';
  }
  const loser = winner === a ? b : a;
  const receipt = sameContent(winner, loser) ? null : {
    id: winner.id,
    reason,
    winnerVv: winner.vv, loserVv: loser.vv,
    winnerDevice: writerOf(winner), loserDevice: writerOf(loser),
    winnerTombstone: !!winner.tombstone, loserTombstone: !!loser.tombstone,
    at: now,
  };
  return { winner, receipt };
}

/** Merge two record lists by id. Returns { merged, receipts }. */
function mergeRecordSets(local, remote, now = Date.now()) {
  const byId = new Map();
  const receipts = [];
  for (const record of local || []) byId.set(record.id, record);
  for (const record of remote || []) {
    const existing = byId.get(record.id);
    if (!existing) { byId.set(record.id, record); continue; }
    const { winner, receipt } = mergeRecords(existing, record, now);
    byId.set(record.id, winner);
    if (receipt) receipts.push(receipt);
  }
  return { merged: [...byId.values()], receipts };
}

// --- HTTP client ----------------------------------------------------------

function normalizeServerUrl(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw new Error('Enter your sync server address, for example http://127.0.0.1:3001'); }
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    throw new Error('The sync server must use HTTPS (plain HTTP is only accepted for localhost).');
  }
  if (url.username || url.password) throw new Error('The sync server address must not contain a username or password.');
  if (url.search || url.hash) throw new Error('The sync server address must not contain a query or fragment.');
  return url.href.replace(/\/+$/, '');
}

/**
 * Transport routes. The page CSP allows direct fetch only to the
 * app's own origin and http://127.0.0.1:3001, and a static meta CSP
 * cannot bind a runtime user-entered origin — widening it to any
 * https would let any script reach arbitrary origins. So remote
 * HTTPS goes through the installed app's native shell (desktop IPC
 * / Android bridge, same pattern as KOReader sync): the shell
 * validates the exact user-entered server, an allowlist of
 * account-sync paths/methods, no URL credentials, no cookies, no
 * redirects. In a plain browser, same-origin and loopback servers
 * work directly; a remote server is refused plainly with the route
 * named, never invited and then CSP-blocked.
 */
function isLoopbackServer(url) {
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
}
function nativeBridgeAvailable() {
  return typeof globalThis !== 'undefined' && !!(
    (globalThis.ThingsBookDesktop && typeof globalThis.ThingsBookDesktop.accountSync === 'function')
    || (globalThis.ThingsBookAndroid && typeof globalThis.ThingsBookAndroid.accountSyncRequest === 'function'));
}
function planServerRoute(server, { nativeAvailable, origin } = {}) {
  const normalized = normalizeServerUrl(server);
  const url = new URL(normalized);
  const ownOrigin = origin !== undefined ? origin
    : (typeof globalThis.location !== 'undefined' ? globalThis.location.origin : null);
  const direct = url.origin === 'http://127.0.0.1:3001' || (ownOrigin && url.origin === ownOrigin);
  if (nativeAvailable) {
    return {
      route: 'native', server: normalized, origin: url.origin,
      needsConsent: url.protocol === 'https:' && !isLoopbackServer(url) && url.origin !== ownOrigin,
    };
  }
  if (direct) return { route: 'direct', server: normalized, origin: url.origin, needsConsent: false };
  throw new Error('A remote sync server (' + url.origin + ') needs the installed AnF Books app, '
    + 'whose native shell connects to exactly the server you enter and approve. In this browser '
    + 'build, use a sync server on this device (http://127.0.0.1:3001) or the same origin serving '
    + 'the app. Nothing was sent to ' + url.origin + '.');
}
// Back-compat name: direct-fetch gate used by tests/panel fallback.
function assertServerAllowedInBuild(server, origin) {
  return planServerRoute(server, { nativeAvailable: false, origin }).server;
}
/**
 * Explicit consent for one remote origin, remembered per origin.
 * confirmFn(origin) must return true to proceed; declining throws
 * before anything is sent.
 */
function ensureOriginConsent(server, { consentedOrigins = [], confirmFn } = {}) {
  // Consent is for the exact server address (origin + any path
  // prefix): changing the prefix re-prompts instead of riding the
  // old approval to a different endpoint on the same host.
  const exact = normalizeServerUrl(server);
  const url = new URL(exact);
  if (consentedOrigins.includes(exact)) return consentedOrigins;
  const approved = typeof confirmFn === 'function' && confirmFn(url.origin);
  if (!approved) {
    throw new Error('Connection to ' + url.origin + ' was not approved, so nothing was sent there.');
  }
  return [...consentedOrigins, exact];
}
/** Revoke consent for one exact server (and any legacy origin entry). */
function forgetOriginConsent(server, consentedOrigins = []) {
  let exact = null, origin = null;
  try { exact = normalizeServerUrl(server); origin = new URL(exact).origin; } catch { /* forget by raw text below */ }
  const drop = new Set([exact, origin, server]
    .filter(v => typeof v === 'string').map(v => v.toLowerCase()));
  return (Array.isArray(consentedOrigins) ? consentedOrigins : [])
    .filter(entry => !drop.has(String(entry).toLowerCase()));
}
/**
 * Sync-account <-> library-owner binding: 'ok' (same pair), 'bind'
 * (nothing bound yet), 'mismatch' (a different library or account —
 * needs explicit re-confirmation before any round, so one library
 * is never collected into another library's account by accident).
 */
function checkOwnerBinding(stored, accountTag, ownerTag) {
  if (!stored || !stored.accountTag || !stored.ownerTag) return 'bind';
  return stored.accountTag === accountTag && stored.ownerTag === ownerTag ? 'ok' : 'mismatch';
}

// Android bridge replies arrive by id (see MainActivity).
const nativePending = new Map();
const ThingsAccountSyncNative = {
    receive(id, resultText) {
      const pending = nativePending.get(id);
      if (!pending) return;
      nativePending.delete(id);
      clearTimeout(pending.wait);
      try { pending.resolve(JSON.parse(resultText)); }
      catch { pending.reject(new Error('The sync server sent an unreadable reply.')); }
    },
};
if (typeof window !== 'undefined') window.ThingsAccountSyncNative = ThingsAccountSyncNative;
function nativeRequest(value) {
  if (globalThis.ThingsBookDesktop && typeof globalThis.ThingsBookDesktop.accountSync === 'function') {
    return globalThis.ThingsBookDesktop.accountSync(value);
  }
  return new Promise((resolve, reject) => {
    const id = (globalThis.crypto && globalThis.crypto.randomUUID)
      ? globalThis.crypto.randomUUID() : 'sync-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    const wait = setTimeout(() => {
      nativePending.delete(id);
      reject(new Error('The sync server did not answer.'));
    }, 90000);
    nativePending.set(id, { resolve, reject, wait });
    globalThis.ThingsBookAndroid.accountSyncRequest(id, JSON.stringify(value));
  });
}
/** fetch-shaped adapter over the native shell for one exact server. */
function nativeFetchFor(server) {
  if (!nativeBridgeAvailable()) return null;
  return async (url, options = {}) => {
    const text = String(url);
    if (!text.startsWith(server + '/api/')) throw new Error('Invalid account-sync request.');
    const headers = options.headers || {};
    const authorization = headers.authorization || headers.Authorization || '';
    const result = await nativeRequest({
      server,
      path: text.slice(server.length),
      method: options.method || 'GET',
      token: authorization.startsWith('Bearer ') ? authorization.slice(7) : null,
      bodyText: options.body === undefined ? null : String(options.body),
    });
    if (!result || result.error) throw new Error((result && result.error) || 'Could not reach the sync server.');
    return {
      ok: result.status >= 200 && result.status < 300,
      status: result.status,
      json: async () => (result.bodyText ? JSON.parse(result.bodyText) : {}),
    };
  };
}

class AccountClient {
  constructor({ server, fetchFn } = {}) {
    this.server = normalizeServerUrl(server);
    // Installed app: native shell transport (remote HTTPS works,
    // CSP untouched). Browser: direct fetch, route-gated by panel.
    this.fetchFn = fetchFn || nativeFetchFor(this.server) || ((...args) => globalThis.fetch(...args));
    this.token = null;
    this.deviceId = null;
    this.email = null;
    this.masterKey = null; // memory only, never persisted
    this.keyId = null; // epoch tag of masterKey (see keyIdFor)
    // True only when this key was proven against the server (login /
    // register / recovery reset / server-record decrypt / login-proof
    // check) or a local verifier created after such a proof and bound
    // to this server+account. A passkey session alone never proves
    // it, so a wrong password on a fresh passkey device stays locked
    // and no record is encrypted or uploaded under an unproven key.
    this.masterKeyProven = false;
    // True only when the proof is against the server's CURRENT
    // salt (login/register/reset/server proof, or a verifier whose
    // salt was just confirmed current). A bound-verifier offline
    // unlock is proven but NOT current: the password may have been
    // reset on another device, so uploading under it could strand
    // records under a dead epoch. flush/pull confirm first.
    this.proofCurrent = false;
    this.salt = null; // account salt, kept so a bound verifier can unlock offline
    this.resetting = false; // true while resetPassword runs; engines refuse mutations
  }

  async request(path, { method = 'GET', body, auth = false } = {}) {
    let response;
    try {
      response = await this.fetchFn(this.server + path, {
        method,
        credentials: 'omit',
        redirect: 'error',
        headers: {
          'content-type': 'application/json',
          ...(auth && this.token ? { authorization: 'Bearer ' + this.token } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      const offline = new Error('Could not reach the sync server. Changes stay queued on this device.');
      offline.code = 'offline';
      offline.cause = error;
      throw offline;
    }
    const declared = Number(response.headers && response.headers.get
      && response.headers.get('content-length'));
    if (declared > 16 * 1024 * 1024) throw new Error('The sync server sent too much data.');
    let data = null;
    try { data = await response.json(); } catch { /* empty body */ }
    if (!response.ok) {
      const error = new Error((data && data.error) || ('Sync server answered ' + response.status + '.'));
      error.status = response.status;
      throw error;
    }
    return data || {};
  }

  async fetchSalt(email) {
    const data = await this.request('/api/account/salt', { method: 'POST', body: { email } });
    if (!data.salt) throw new Error('The sync server did not return an account salt.');
    this.salt = data.salt;
    return data.salt;
  }

  /** Create the account. Returns the recovery key text, shown to the user once. */
  async register(email, password, deviceName) {
    if (!password || String(password).length < 8) throw new Error('Choose an account password of at least 8 characters.');
    const salt = bytesToBase64(randomBytes(16));
    this.salt = salt;
    const masterKey = await deriveMasterKey(password, salt);
    const recoveryKeyBytes = randomBytes(32);
    const wrappedKey = await wrapMasterKey(masterKey, recoveryKeyBytes, salt);
    const data = await this.request('/api/account/register', {
      method: 'POST',
      body: {
        email, salt, wrappedKey, deviceName,
        authProof: await authProof(masterKey),
        recoveryProof: await recoveryProof(recoveryKeyBytes),
      },
    });
    await this.adoptSession(data, email, masterKey);
    return { recoveryKey: formatRecoveryKey(recoveryKeyBytes), deviceId: this.deviceId };
  }

  async login(email, password, deviceName) {
    const salt = await this.fetchSalt(email);
    const masterKey = await deriveMasterKey(password, salt);
    const data = await this.request('/api/account/login', {
      method: 'POST',
      body: { email, deviceName, authProof: await authProof(masterKey) },
    });
    await this.adoptSession(data, email, masterKey);
    return { deviceId: this.deviceId };
  }

  async setMasterKey(masterKey, proven = false, current = proven) {
    this.masterKey = masterKey || null;
    this.keyId = masterKey ? await keyIdFor(masterKey) : null;
    this.masterKeyProven = !!(masterKey && proven);
    this.proofCurrent = !!(masterKey && proven && current);
  }
  /**
   * Confirm a verifier-unlocked key is still the current epoch:
   * fetch the server's current salt and compare with the verifier
   * salt. Match: uploads/discards may proceed. Mismatch: the
   * password was reset elsewhere — lock the key and demand sign-in
   * with the new password; nothing uploads under the stale epoch
   * and no pending reset copy is discarded on stale proof.
   * Offline: throws, queue stays queued.
   */
  async confirmCurrentEpoch() {
    if (!this.masterKey || !this.masterKeyProven) {
      throw new Error('Enter your account password to unlock decryption on this device.');
    }
    if (this.proofCurrent) return true;
    const verifierSalt = this.salt;
    const currentSalt = await this.fetchSalt(this.email);
    if (verifierSalt && currentSalt === verifierSalt) {
      this.proofCurrent = true;
      return true;
    }
    await this.setMasterKey(null, false);
    const error = new Error('Your account password was reset on another device, so this device is locked again. '
      + 'Sign in with the new password; queued changes stay queued on this device and nothing was uploaded under the old password.');
    error.code = 'epoch-stale';
    throw error;
  }

  /**
   * Prove a derived master key belongs to this account BEFORE it is
   * adopted: decrypt any server record across namespaces (the
   * passkey session token authorises the read), else ask the server
   * to verify the auth proof via login (empty account, or every
   * record stranded under an older epoch). Throws — and adopts
   * nothing — on a wrong password. Returns how it was proven.
   */
  async proveMasterKey(masterKey, deviceName) {
    if (!this.token || !this.email) throw new Error('Sign in to your account first.');
    let sawRecords = false;
    for (const namespace of NAMESPACES) {
      const data = await this.request('/api/sync/' + namespace, { auth: true });
      const held = Array.isArray(data.records) ? data.records : [];
      if (held.length) sawRecords = true;
      for (const record of held) {
        try {
          await decryptRecordRaw(masterKey, namespace, record);
          return 'server-record';
        } catch { /* not this key, or a stranded old-epoch record */ }
      }
    }
    try {
      const data = await this.request('/api/account/login', {
        method: 'POST',
        body: { email: this.email, deviceName: deviceName || 'This device', authProof: await authProof(masterKey) },
      });
      if (!data.token || !data.deviceId) throw new Error('The sync server did not return a session.');
      // Adopt the proof session: it is this device, freshly verified.
      this.token = data.token;
      this.deviceId = data.deviceId;
      return sawRecords ? 'login-proof' : 'login-proof-empty-account';
    } catch (error) {
      if (error && error.status === 401) {
        throw new Error('That password is not correct for this account. Nothing was decrypted, queued or uploaded.');
      }
      throw error;
    }
  }

  /**
   * Unlock decryption with a password. A bound local verifier (made
   * only after a server proof, for this server+account) allows
   * offline unlock; otherwise the key must prove itself against the
   * server first. A wrong password adopts nothing and writes
   * nothing. `pendingKeyId` (a prepared reset copy for this account
   * whose epoch matches the derived key) also proves the new
   * password, because that copy was prepared inside an authenticated
   * reset. Returns how the key was proven.
   */
  async unlockWithPassword(password, { verifier = null, deviceName, pendingKeyId = null } = {}) {
    if (!this.token || !this.email) throw new Error('Sign in to your account first.');
    // Bound verifier blob {salt, verifier}: offline unlock without
    // a server round-trip. A mismatch falls through to server proof
    // (the password may have been reset on another device).
    let verifierText = verifier;
    try {
      const blob = verifier ? JSON.parse(verifier) : null;
      if (blob && blob.salt && blob.verifier) {
        const offlineKey = await deriveMasterKey(password, blob.salt);
        if (await checkVerifier(offlineKey, blob.verifier)) {
          this.salt = blob.salt;
          // Proven offline, NOT proven current (see proofCurrent):
          // flush/pull must confirm the salt before any upload.
          await this.setMasterKey(offlineKey, true, false);
          return 'local-verifier';
        }
        verifierText = blob.verifier;
      }
    } catch { /* unreadable verifier: server proof below decides */ }
    const salt = await this.fetchSalt(this.email);
    const masterKey = await deriveMasterKey(password, salt);
    const derivedKeyId = await keyIdFor(masterKey);
    let provenBy = null;
    if (verifierText && await checkVerifier(masterKey, verifierText)) provenBy = 'local-verifier';
    else if (pendingKeyId && pendingKeyId === derivedKeyId) provenBy = 'pending-reset';
    else provenBy = await this.proveMasterKey(masterKey, deviceName);
    // Salt came from the server just now, so this proof is current
    // even when the verifier blob matched it.
    await this.setMasterKey(masterKey, true, true);
    return provenBy;
  }

  async adoptSession(data, email, masterKey) {
    if (!data.token || !data.deviceId) throw new Error('The sync server did not return a session.');
    this.token = data.token;
    this.deviceId = data.deviceId;
    this.email = email;
    // Always replace the key state: a passkey session (masterKey
    // null) must not inherit a previous account's proven key.
    await this.setMasterKey(masterKey || null, !!masterKey);
  }

  signOutLocal() {
    this.token = null;
    this.deviceId = null;
    this.email = null;
    this.masterKey = null;
    this.keyId = null;
    this.masterKeyProven = false;
    this.proofCurrent = false;
  }
  /** Library lock: drop token + master key from memory at once. */
  lockLocal() { this.signOutLocal(); }

  async devices() {
    const data = await this.request('/api/account/devices', { auth: true });
    return Array.isArray(data.devices) ? data.devices : (Array.isArray(data) ? data : []);
  }
  revokeDevice(id) {
    return this.request('/api/account/devices/' + encodeURIComponent(id) + '/revoke', { method: 'POST', auth: true, body: {} });
  }
  signOutEverywhere() {
    return this.request('/api/account/signout-everywhere', { method: 'POST', auth: true, body: {} });
  }
  exportAccount() {
    return this.request('/api/account/export', { auth: true });
  }
  async deleteAccount(password) {
    const salt = await this.fetchSalt(this.email);
    const masterKey = await deriveMasterKey(password, salt);
    return this.request('/api/account', {
      method: 'DELETE', auth: true, body: { authProof: await authProof(masterKey) },
    });
  }

  // Passkeys: sign-in only. Decryption still needs password/recovery (above).
  async passkeyRegister() {
    if (!this.masterKey || !this.masterKeyProven) {
      throw new Error('Unlock decryption with your account password before adding a passkey, so a stolen session token alone cannot add one.');
    }
    await this.confirmCurrentEpoch();
    const options = await this.request('/api/account/passkey/register/options', { method: 'POST', auth: true, body: {} });
    const credential = await createPasskeyCredential(options);
    return this.request('/api/account/passkey/register/verify', { method: 'POST', auth: true, body: { credential } });
  }
  async passkeyLogin(email, deviceName) {
    const options = await this.request('/api/account/passkey/login/options', { method: 'POST', body: { email } });
    const credential = await getPasskeyCredential(options);
    const data = await this.request('/api/account/passkey/login/verify', {
      method: 'POST', body: { email, deviceName, credential },
    });
    await this.adoptSession(data, email, null); // session only; master key stays locked
    return { deviceId: this.deviceId, decryptionLocked: true };
  }

  /**
   * Password reset with the recovery key, atomic. The master key is
   * derived from the password, so a new password means a new master
   * key: every namespace is downloaded, decrypted with the recovered
   * old key and re-encrypted under the new key LOCALLY, then the
   * re-encrypted records and the new credentials are sent in ONE
   * reset commit. The server swaps both in a single transaction, so
   * closing the app or failing anywhere mid-reset leaves the old
   * credentials and old-key records intact together — never a mix.
   * If records changed during the reset the server refuses (409,
   * nothing changed) and this retries from a fresh download.
   */
  async resetPassword(email, recoveryKeyText, newPassword, deviceName, onProgress, engines) {
    if (!newPassword || String(newPassword).length < 8) throw new Error('Choose a new account password of at least 8 characters.');
    if (this.resetting) throw new Error('A password reset is already running on this device.');
    this.resetting = true;
    try {
    const recoveryKeyBytes = parseRecoveryKey(recoveryKeyText);
    const proof = await recoveryProof(recoveryKeyBytes);
    const start = await this.request('/api/account/reset', {
      method: 'POST', body: { email, recoveryProof: proof, deviceName },
    });
    if (!start.wrappedKey || !start.salt) throw new Error('The sync server did not return the recovery wrap.');
    this.salt = start.salt;
    const oldMaster = await unwrapMasterKey(start.wrappedKey, recoveryKeyBytes, start.salt);
    await this.adoptSession(start, email, oldMaster);
    const newSalt = bytesToBase64(randomBytes(16));
    this.salt = newSalt;
    const newMaster = await deriveMasterKey(newPassword, newSalt);
    const wrappedKey = await wrapMasterKey(newMaster, recoveryKeyBytes, newSalt);
    // Offline queues live in separate local storage from this client:
    // a queued pre-reset edit is NOT on the server, so the atomic
    // commit below cannot carry it, and flushing it afterwards under
    // the old key would strand that record. Before committing, each
    // engine prepares a re-encrypted copy of its local records under
    // the new key and persists it as pendingReset WITHOUT touching
    // the live records/queue. Commit success applies it (edits
    // preserved, still queued); failure or a crash before the commit
    // leaves the live queue intact under the old key; a crash after
    // the commit but before the apply is recovered on next unlock,
    // when the pending copy's keyId matches the new master key.
    const localEngines = Array.isArray(engines) ? engines : [];
    // A leftover pending copy whose epoch matches the recovered old
    // master means a previous reset DID commit (its response was
    // lost): apply it first so its queued edits are re-encrypted
    // again below instead of being overwritten by the new prepare.
    for (const engine of localEngines) {
      if (engine.pendingReset && engine.pendingReset.keyId === this.keyId) {
        await engine.applyPendingReset(engine.pendingReset, { deviceId: this.deviceId });
      }
    }
    const prepared = [];
    for (const engine of localEngines) {
      prepared.push({ engine, pending: await engine.preparePendingReset(oldMaster, newMaster) });
    }
    let lastError = null;
    const quarantinedIds = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      const records = {};
      for (const namespace of NAMESPACES) {
        if (onProgress) onProgress(namespace);
        const data = await this.request('/api/sync/' + namespace, { auth: true });
        const held = Array.isArray(data.records) ? data.records : [];
        records[namespace] = [];
        for (const record of held) {
          let plaintext;
          try { plaintext = await decryptRecordRaw(oldMaster, namespace, record); }
          catch {
            // Stranded under an older epoch: carry it unchanged and
            // name it, instead of making reset impossible forever.
            // It stays unreadable (flush/pull refuse it by name);
            // every other record re-encrypts normally.
            if (!quarantinedIds.includes(namespace + '/' + record.id)) quarantinedIds.push(namespace + '/' + record.id);
            records[namespace].push({ ...record });
            continue;
          }
          const sealed = await encryptRecordRaw(newMaster, namespace, record.id, plaintext);
          records[namespace].push({
            ...record, ...sealed,
            vv: { ...record.vv, [this.deviceId]: ((record.vv && record.vv[this.deviceId]) || 0) + 1 },
            updatedAt: Date.now(), deviceId: this.deviceId,
          });
        }
      }
      // Remember the reset-carried version vectors in each pending
      // copy: on apply, queued edits merge them in so they DOMINATE
      // the reset copy instead of racing it on updatedAt (a skewed
      // device clock must not lose a queued edit to its own reset).
      for (const { engine, pending } of prepared) {
        pending.serverVv = Object.fromEntries(
          (records[engine.namespace] || []).map(r => [r.id, r.vv]));
        // Durable + readback-verified BEFORE the commit POST: a
        // crash after the server swaps credentials recovers the
        // queue from exactly this copy, vectors included.
        engine.persistPendingResetVerified();
      }
      try {
        const done = await this.request('/api/account/reset', {
          method: 'POST',
          body: {
            email, recoveryProof: proof, deviceName,
            salt: newSalt, wrappedKey, authProof: await authProof(newMaster),
            records,
          },
        });
        await this.adoptSession(done, email, newMaster);
        let queuedReencrypted = 0;
        const queueReceipts = [];
        for (const { engine, pending } of prepared) {
          const receipt = await engine.applyPendingReset(pending, { oldMaster, deviceId: this.deviceId });
          queuedReencrypted += receipt.queuedCount;
          queueReceipts.push(receipt);
        }
        return {
          deviceId: this.deviceId, recordsReencrypted: done.recordsReencrypted,
          queuedReencrypted, queueReceipts, quarantinedIds,
        };
      } catch (error) {
        lastError = error;
        if (!error || error.status !== 409) throw error;
        // Records changed mid-reset; server changed nothing. Retry
        // from a fresh download (session from the first call is
        // still valid because the commit never happened).
      }
    }
    throw lastError || new Error('Password reset could not be completed; nothing was changed.');
    } finally {
      // Deliberately NOT discarding prepared pendingReset copies on
      // failure: a lost response can mean the commit landed. The
      // next unlock decides by keyId — new key applies the copy,
      // old key discards it with the live queue intact.
      this.resetting = false;
    }
  }
}

// --- WebAuthn helpers (fail closed when the platform cannot do it) --------

function passkeyAvailable() {
  return typeof globalThis.PublicKeyCredential !== 'undefined'
    && !!(globalThis.navigator && globalThis.navigator.credentials);
}
function base64UrlToBytes(text) {
  const padded = String(text).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - String(text).length % 4) % 4);
  return base64ToBytes(padded);
}
function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function credentialToJson(credential) {
  const response = credential.response;
  const json = {
    id: credential.id,
    rawId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    type: credential.type,
    response: { clientDataJSON: bytesToBase64Url(new Uint8Array(response.clientDataJSON)) },
  };
  if (response.attestationObject) json.response.attestationObject = bytesToBase64Url(new Uint8Array(response.attestationObject));
  if (response.authenticatorData) json.response.authenticatorData = bytesToBase64Url(new Uint8Array(response.authenticatorData));
  if (response.signature) json.response.signature = bytesToBase64Url(new Uint8Array(response.signature));
  if (response.userHandle) json.response.userHandle = bytesToBase64Url(new Uint8Array(response.userHandle));
  return json;
}
async function createPasskeyCredential(options) {
  if (!passkeyAvailable()) throw new Error('Passkeys are not available on this device or browser.');
  const publicKey = { ...options };
  publicKey.challenge = base64UrlToBytes(options.challenge);
  if (options.user && options.user.id) publicKey.user = { ...options.user, id: base64UrlToBytes(options.user.id) };
  if (Array.isArray(options.excludeCredentials)) {
    publicKey.excludeCredentials = options.excludeCredentials.map(c => ({ ...c, id: base64UrlToBytes(c.id) }));
  }
  const credential = await globalThis.navigator.credentials.create({ publicKey });
  if (!credential) throw new Error('Passkey creation was cancelled.');
  return credentialToJson(credential);
}
async function getPasskeyCredential(options) {
  if (!passkeyAvailable()) throw new Error('Passkeys are not available on this device or browser.');
  const publicKey = { ...options };
  publicKey.challenge = base64UrlToBytes(options.challenge);
  if (Array.isArray(options.allowCredentials)) {
    publicKey.allowCredentials = options.allowCredentials.map(c => ({ ...c, id: base64UrlToBytes(c.id) }));
  }
  // Ask for PRF output if the authenticator offers it; this round stores no
  // PRF wrap, so the result is reported honestly and never treated as a key.
  publicKey.extensions = { ...(options.extensions || {}), prf: {} };
  const credential = await globalThis.navigator.credentials.get({ publicKey });
  if (!credential) throw new Error('Passkey sign-in was cancelled.');
  return credentialToJson(credential);
}

// --- sync engine: offline queue, receipts, tombstones ---------------------

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
}
function defaultStorage() {
  try {
    const storage = globalThis.localStorage;
    const probe = '__account_sync_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch { return memoryStorage(); }
}

function identityTag(server, email) {
  // Partition tag for persisted state (not a secret): two cyrb53
  // hashes of server + account, so one account's records/queue can
  // never be reloaded into another account or server sharing this
  // storage. The email itself never appears in a storage key.
  const text = String(server || '') + '\n' + String(email || '').trim().toLowerCase();
  const hash = seed => {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  };
  return hash(0) + hash(1);
}

class SyncEngine {
  constructor({ client, namespace, storage, now } = {}) {
    if (!NAMESPACES.includes(namespace)) throw new Error('Unknown sync namespace: ' + namespace);
    this.client = client;
    this.namespace = namespace;
    this.storage = storage || defaultStorage();
    this.now = now || (() => Date.now());
    this.identity = null;
    this.prefix = null;
    this.records = [];
    this.queue = []; // record ids waiting to upload
    this.receipts = [];
    this.lastSyncAt = null;
    this.pendingReset = null; // re-encrypted queue copy awaiting a reset commit
    if (client && client.server && client.email) this.bindIdentity(client.server, client.email);
  }
  /**
   * Bind persisted state to one server+account and load only that
   * partition. Until identity is known (before sign-in) the engine
   * holds nothing and refuses work, so a previous account's queue
   * cannot ride into the next sign-in.
   */
  bindIdentity(server, email) {
    const tag = identityTag(server, email);
    if (this.identity === tag) return this;
    this.identity = tag;
    this.corruptReads = [];
    this.prefix = 'account-sync:' + this.namespace + ':' + tag + ':';
    this.records = this.read('records', []);
    this.queue = this.read('queue', []);
    this.receipts = this.read('receipts', []);
    this.lastSyncAt = this.read('lastSyncAt', null);
    this.pendingReset = this.read('pendingReset', null);
    if (this.corruptReads.length) {
      this.addReceipt({
        kind: 'local-state-corrupt', id: '(offline queue)', at: this.now(),
        queuedCount: this.queue.length, refusedIds: [...this.corruptReads],
      });
      this.corruptReads = [];
    }
    return this;
  }
  requireBound() {
    if (!this.prefix) throw new Error('Sign in to your account first.');
  }
  /**
   * Adopt pre-partitioning state (namespace-only keys) only when it
   * cryptographically belongs to this account: every legacy record
   * must decrypt under the proven master key. Anything else is left
   * exactly where it was — never uploaded into the wrong account,
   * never deleted on a guess.
   */
  async adoptLegacyIfProven() {
    this.requireBound();
    if (!this.client.masterKey || !this.client.masterKeyProven) return null;
    const legacyPrefix = 'account-sync:' + this.namespace + ':';
    let legacyRecords = [];
    try {
      const raw = this.storage.getItem(legacyPrefix + 'records');
      legacyRecords = raw ? JSON.parse(raw) : [];
    } catch { return null; }
    if (!Array.isArray(legacyRecords) || !legacyRecords.length) return null;
    for (const record of legacyRecords) {
      try { await decryptRecordRaw(this.client.masterKey, this.namespace, record); }
      catch { return null; } // not provably this account's: leave untouched
    }
    let legacyQueue = [], legacyPending = null;
    try { legacyQueue = JSON.parse(this.storage.getItem(legacyPrefix + 'queue') || '[]'); } catch { legacyQueue = []; }
    try { legacyPending = JSON.parse(this.storage.getItem(legacyPrefix + 'pendingReset') || 'null'); } catch { legacyPending = null; }
    const merged = mergeRecordSets(this.records, legacyRecords, this.now());
    this.records = merged.merged;
    this.queue = [...new Set([...this.queue, ...(Array.isArray(legacyQueue) ? legacyQueue : [])])];
    if (!this.pendingReset && legacyPending) this.pendingReset = legacyPending;
    const receipt = this.addReceipt({
      kind: 'legacy-adopted', id: '(offline queue)', at: this.now(),
      queuedCount: this.queue.length, adoptedIds: legacyRecords.map(r => r.id),
    });
    if (this.persist()) {
      for (const name of ['records', 'queue', 'receipts', 'lastSyncAt', 'pendingReset']) {
        try { this.storage.removeItem(legacyPrefix + name); } catch { /* ignore */ }
      }
    }
    return receipt;
  }
  read(name, fallback) {
    try {
      const raw = this.storage.getItem(this.prefix + name);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      // Corrupt local state falls back, but never silently: bind
      // receipts it by name so the panel can show what was lost.
      if (Array.isArray(this.corruptReads)) this.corruptReads.push(name);
      return fallback;
    }
  }
  write(name, value) {
    if (!this.prefix) return false;
    try { this.storage.setItem(this.prefix + name, JSON.stringify(value)); return true; }
    catch { return false; }
  }
  persist() {
    if (!this.prefix) return false;
    const ok = [
      this.write('records', this.records),
      this.write('queue', this.queue),
      this.write('receipts', this.receipts.slice(-50)),
      this.write('lastSyncAt', this.lastSyncAt),
    ].every(Boolean);
    if (this.pendingReset) return this.write('pendingReset', this.pendingReset) && ok;
    // Removing the prepared reset copy is only safe once the live
    // records/queue it protected are durably stored; a failed write
    // above keeps the copy for recovery instead of losing the queue.
    if (!ok) return false;
    try { this.storage.removeItem(this.prefix + 'pendingReset'); } catch { return false; }
    return true;
  }
  /**
   * Persist the prepared reset copy and read it back byte-for-byte
   * (key epoch, every record's ciphertext+iv, queue, server vectors).
   * Reset must not commit unless this succeeds: after the server
   * swaps credentials, this copy is the only resumable form of the
   * offline queue.
   */
  persistPendingResetVerified() {
    const pending = this.pendingReset;
    if (!pending) throw new Error('No prepared reset copy to persist.');
    const fingerprint = value => JSON.stringify({
      keyId: value.keyId,
      records: (value.records || []).map(r => [r.id, r.ciphertext, r.iv, !!r.tombstone]),
      queue: value.queue || [],
      serverVv: value.serverVv || null,
      unreadableIds: value.unreadableIds || [],
    });
    if (!this.write('pendingReset', pending)) {
      throw new Error('Could not durably save the prepared reset copy on this device, so the password reset was stopped before anything changed on the server. Free some storage and try again.');
    }
    const readback = this.read('pendingReset', null);
    if (!readback || fingerprint(readback) !== fingerprint(pending)) {
      throw new Error('The prepared reset copy could not be verified in local storage, so the password reset was stopped before anything changed on the server.');
    }
    pending.persisted = true;
    return true;
  }
  addReceipt(receipt) {
    this.receipts = this.receipts.concat([receipt]).slice(-50);
    return receipt;
  }
  async currentKeyId() {
    if (!this.client.masterKey) return null;
    if (!this.client.keyId) this.client.keyId = await keyIdFor(this.client.masterKey);
    return this.client.keyId;
  }
  requireNotResetting() {
    if (this.client.resetting) {
      throw new Error('A password reset is running; sync changes wait until it finishes so nothing is encrypted under the wrong key.');
    }
  }

  /**
   * Prepare (do not apply) a copy of every local record re-encrypted
   * under newMaster, persisted as pendingReset. Live records and the
   * queue are untouched, so a crash or failed commit before the
   * server swaps credentials leaves the queue intact under the old
   * key. Records already unreadable under oldMaster are carried
   * unchanged and named in unreadableIds — never dropped silently;
   * flush() will refuse them by epoch.
   */
  async preparePendingReset(oldMaster, newMaster) {
    const newKeyId = await keyIdFor(newMaster);
    const records = [];
    const unreadableIds = [];
    const source = {};
    for (const record of this.records) {
      source[record.id] = record.ciphertext;
      try {
        const plaintext = await decryptRecordRaw(oldMaster, this.namespace, record);
        const sealed = await encryptRecordRaw(newMaster, this.namespace, record.id, plaintext);
        records.push({ ...record, ...sealed, keyId: newKeyId });
      } catch {
        unreadableIds.push(record.id);
        records.push({ ...record });
      }
    }
    if (this.pendingReset && this.pendingReset.keyId !== newKeyId) {
      // Overwriting a copy from an aborted/other reset: live queue
      // is intact, but the discard is receipted, never silent.
      this.addReceipt({
        kind: 'reset-queue-aborted', id: '(offline queue)', at: this.now(),
        queuedCount: (this.pendingReset.queue || []).length,
        queuedIds: [...(this.pendingReset.queue || [])],
      });
    }
    const pending = {
      keyId: newKeyId, records, queue: [...this.queue], source,
      unreadableIds, preparedAt: this.now(),
    };
    const previous = this.pendingReset;
    this.pendingReset = pending;
    try {
      // Abort the reset before any server mutation unless the
      // complete copy is durably stored and read back intact.
      this.persistPendingResetVerified();
    } catch (error) {
      this.pendingReset = previous;
      try {
        if (previous) this.write('pendingReset', previous);
        else this.storage.removeItem(this.prefix + 'pendingReset');
      } catch { /* storage already failing; live queue is intact */ }
      throw error;
    }
    return pending;
  }

  /**
   * Apply a prepared pendingReset after the reset commit succeeded
   * (or on unlock, when its keyId matches the current master key —
   * the crash-after-commit recovery). Queued edits stay queued, get
   * a version-vector bump under the current device so they win over
   * the reset-carried server copy instead of losing to it, and are
   * named in the returned receipt. Local records changed since the
   * snapshot are re-encrypted too when oldMaster is still in memory,
   * otherwise kept as-is for flush() to refuse by epoch.
   */
  async applyPendingReset(pending, { oldMaster, deviceId } = {}) {
    if (!pending || !Array.isArray(pending.records)) return null;
    const currentKeyId = await this.currentKeyId();
    if (currentKeyId !== pending.keyId) {
      throw new Error('Refusing to apply a prepared reset queue copy under a different key epoch.');
    }
    // Verify the copy decrypts under the new key before swapping it
    // in; a corrupt copy must not replace the live records.
    for (const record of pending.records) {
      if ((pending.unreadableIds || []).includes(record.id)) continue;
      await decryptRecordRaw(this.client.masterKey, this.namespace, record);
    }
    const queue = [...new Set([...(pending.queue || []), ...this.queue])];
    const byId = new Map(pending.records.map(r => [r.id, { ...r }]));
    const unreadableIds = [...(pending.unreadableIds || [])];
    for (const record of this.records) {
      const sourceCiphertext = pending.source && pending.source[record.id];
      if (sourceCiphertext === record.ciphertext) continue; // unchanged since snapshot
      // Changed or new since the snapshot: preserve it, never overwrite.
      let kept = { ...record };
      if (oldMaster) {
        try {
          const plaintext = await decryptRecordRaw(oldMaster, this.namespace, record);
          const sealed = await encryptRecordRaw(this.client.masterKey, this.namespace, record.id, plaintext);
          kept = { ...record, ...sealed, keyId: currentKeyId };
        } catch { if (!unreadableIds.includes(record.id)) unreadableIds.push(record.id); }
      } else if (record.keyId !== currentKeyId && !unreadableIds.includes(record.id)) {
        unreadableIds.push(record.id);
      }
      byId.set(record.id, kept);
    }
    const writer = deviceId || this.client.deviceId || 'this-device';
    for (const id of queue) {
      const record = byId.get(id);
      if (!record || unreadableIds.includes(id)) continue;
      const vv = { ...record.vv };
      const serverVv = (pending.serverVv && pending.serverVv[id]) || {};
      for (const [device, counter] of Object.entries(serverVv)) {
        vv[device] = Math.max(vv[device] || 0, counter);
      }
      record.vv = { ...vv, [writer]: (vv[writer] || 0) + 1 };
      record.updatedAt = this.now();
      record.deviceId = writer;
    }
    this.records = [...byId.values()];
    this.queue = queue;
    const receipt = this.addReceipt({
      kind: 'reset-queue', id: '(offline queue)', at: this.now(),
      queuedCount: queue.length, queuedIds: [...queue],
      reencryptedCount: pending.records.length - (pending.unreadableIds || []).length,
      unreadableIds,
    });
    // Only drop the prepared copy once the applied records/queue
    // are durably stored; otherwise keep it so recovery can retry
    // instead of losing queued edits in a crash.
    const appliedPending = this.pendingReset;
    this.pendingReset = null;
    if (!this.persist()) {
      this.pendingReset = appliedPending || pending;
      const error = new Error('The re-encrypted queue could not be saved durably on this device; the prepared reset copy was kept so recovery can retry. Free some storage, then open the library again.');
      error.code = 'persist-failed';
      throw error;
    }
    return receipt;
  }

  /**
   * Resolve a leftover pendingReset on unlock/use. Matching keyId:
   * the reset commit landed, apply the re-encrypted queue. Different
   * keyId: that reset never committed (or another account signed
   * in), discard the copy — the live queue is intact either way and
   * the discard is receipted, not silent.
   */
  async recoverPendingReset({ provenCurrent = false } = {}) {
    if (!this.pendingReset || !this.client.masterKey || this.client.resetting) return null;
    const pending = this.pendingReset;
    const currentKeyId = await this.currentKeyId();
    if (pending.keyId !== currentKeyId) {
      // A mismatched key in memory does NOT prove the reset aborted:
      // a lost commit response leaves the old key in memory while the
      // server already swapped. Only a fresh login/register/unlock
      // against the server's current salt proves this key is current.
      if (!provenCurrent) return null;
      this.pendingReset = null;
      const receipt = this.addReceipt({
        kind: 'reset-queue-aborted', id: '(offline queue)', at: this.now(),
        queuedCount: (pending.queue || []).length, queuedIds: [...(pending.queue || [])],
      });
      this.persist();
      return receipt;
    }
    try {
      return await this.applyPendingReset(pending, {});
    } catch (error) {
      if (error && error.code === 'persist-failed') throw error; // copy kept for retry
      // Corrupt/unreadable copy: name it, drop only the copy, keep
      // live records and queue (flush refuses old-epoch records).
      this.pendingReset = null;
      const receipt = this.addReceipt({
        kind: 'reset-queue-unreadable', id: '(offline queue)', at: this.now(),
        queuedCount: (pending.queue || []).length, queuedIds: [...(pending.queue || [])],
      });
      this.persist();
      return receipt;
    }
  }

  /**
   * Split records into those encrypted under the current key epoch
   * and those that are not. Epoch tag first; untagged legacy records
   * must prove it by decrypting under the current key, so a queued
   * pre-reset edit with no tag is still refused after a reset.
   */
  async partitionByEpoch(records) {
    const currentKeyId = await this.currentKeyId();
    const good = [];
    const refused = [];
    for (const record of records) {
      if (record.keyId && record.keyId !== currentKeyId) { refused.push(record); continue; }
      try {
        await decryptRecordRaw(this.client.masterKey, this.namespace, record);
        good.push(record.keyId ? record : { ...record, keyId: currentKeyId });
      } catch { refused.push(record); }
    }
    return { good, refused };
  }
  epochRefusalReceipt(refused, where) {
    return this.addReceipt({
      kind: 'epoch-refusal', id: '(offline queue)', at: this.now(), where,
      queuedCount: this.queue.length, refusedIds: refused.map(r => r.id),
    });
  }
  requireUnlocked() {
    this.requireBound();
    if (!this.client.token || !this.client.deviceId) throw new Error('Sign in to your account first.');
    if (!this.client.masterKey || !this.client.masterKeyProven) {
      throw new Error('Enter your account password to unlock decryption on this device. Nothing is queued or uploaded until the password is proven against the account.');
    }
  }

  /**
   * Encrypt and queue one record. Works offline; flush() uploads
   * later. A tombstone dominates a re-put: collecting a book that
   * was explicitly deleted on another device must never resurrect
   * it (apply deletes the local copy; this guard covers a skipped
   * or failed apply). Only an explicit revive (the user re-added
   * it here on purpose) may put over a tombstone.
   */
  async put(id, value, { revive = false } = {}) {
    this.requireUnlocked();
    this.requireNotResetting();
    await this.recoverPendingReset();
    const existing = this.records.find(r => r.id === id);
    if (existing && existing.tombstone && !revive) {
      const error = new Error('Record "' + id + '" was deleted on another device, so it was not re-uploaded from this device.');
      error.code = 'tombstoned';
      throw error;
    }
    if (existing && !existing.tombstone) {
      // Unchanged value: do not bump the version vector, or every routine
      // sync would manufacture concurrent-edit conflicts on other devices.
      try {
        const current = await decryptRecord(this.client.masterKey, this.namespace, existing);
        if (JSON.stringify(current) === JSON.stringify(value === undefined ? null : value)) return existing;
      } catch { /* unreadable existing record: fall through and rewrite it */ }
    }
    const sealed = await encryptRecord(this.client.masterKey, this.namespace, id, value);
    const record = {
      id, ...sealed, tombstone: false, keyId: await this.currentKeyId(),
      vv: { ...(existing && existing.vv), [this.client.deviceId]: ((existing && existing.vv[this.client.deviceId]) || 0) + 1 },
      updatedAt: this.now(), deviceId: this.client.deviceId,
    };
    this.records = this.records.filter(r => r.id !== id).concat(record);
    if (!this.queue.includes(id)) this.queue.push(id);
    if (!this.persist()) {
      const error = new Error('Record "' + id + '" could not be saved durably on this device; it stays queued in memory only. Free some storage, then sync again.');
      error.code = 'persist-failed';
      throw error;
    }
    return record;
  }

  /**
   * Queue a tombstone so the deletion propagates to every device.
   * The sealed value may carry identity hints (a book fingerprint)
   * so a device holding the same file under a different local id
   * still applies the deletion.
   */
  async remove(id, value = null) {
    this.requireUnlocked();
    this.requireNotResetting();
    await this.recoverPendingReset();
    const existing = this.records.find(r => r.id === id);
    if (existing && existing.tombstone) return existing;
    const sealed = await encryptRecord(this.client.masterKey, this.namespace, id, value);
    const record = {
      id, ...sealed, tombstone: true, keyId: await this.currentKeyId(),
      vv: { ...(existing && existing.vv), [this.client.deviceId]: ((existing && existing.vv[this.client.deviceId]) || 0) + 1 },
      updatedAt: this.now(), deviceId: this.client.deviceId,
    };
    this.records = this.records.filter(r => r.id !== id).concat(record);
    if (!this.queue.includes(id)) this.queue.push(id);
    if (!this.persist()) {
      const error = new Error('The deletion of "' + id + '" could not be saved durably on this device; it stays queued in memory only. Free some storage, then sync again.');
      error.code = 'persist-failed';
      throw error;
    }
    return record;
  }

  /**
   * Upload queued records; on network failure the queue is kept
   * intact. Records encrypted under an older key epoch (a queued
   * pre-reset edit that no reset re-encrypted — reset done in
   * another app, or a legacy untagged record) are REFUSED by name
   * and stay queued: uploading one would strand it on the server
   * under a key no device holds any more. Current-epoch records in
   * the same queue still flush.
   */
  async flush() {
    this.requireUnlocked();
    this.requireNotResetting();
    // A verifier-only unlock must confirm the server salt is still
    // current before anything uploads (reset-elsewhere guard).
    await this.client.confirmCurrentEpoch();
    await this.recoverPendingReset();
    if (!this.queue.length) return { uploaded: 0, receipts: [], refused: [] };
    const queued = this.records.filter(r => this.queue.includes(r.id));
    const receipts = [];
    const missingIds = this.queue.filter(id => !queued.some(r => r.id === id));
    if (missingIds.length) {
      // Queue ids with no record hold no data to preserve; prune
      // them by name in a receipt instead of wedging flush forever.
      receipts.push(this.addReceipt({
        kind: 'epoch-refusal', id: '(offline queue)', at: this.now(), where: 'flush-missing',
        queuedCount: this.queue.length, refusedIds: missingIds,
      }));
      this.queue = this.queue.filter(id => !missingIds.includes(id));
      if (!this.queue.length) { this.persist(); return { uploaded: 0, receipts, refused: missingIds }; }
    }
    const { good, refused } = await this.partitionByEpoch(queued);
    if (refused.length) receipts.push(this.epochRefusalReceipt(refused, 'flush'));
    if (!good.length) {
      this.persist();
      const error = new Error('Refused to upload ' + refused.length + ' queued change(s) encrypted under the previous password key ('
        + refused.map(r => r.id).join(', ') + '). They stay queued on this device and were not sent, '
        + 'so no record is stranded on the server. Re-enter the change to sync it under the new password.');
      error.code = 'epoch-mismatch';
      error.refused = refused.map(r => r.id);
      throw error;
    }
    const data = await this.client.request('/api/sync/' + this.namespace, {
      method: 'PUT', auth: true, body: { records: good.map(wireRecord) },
    });
    const incoming = await this.partitionByEpoch(Array.isArray(data.records) ? data.records : []);
    if (incoming.refused.length) receipts.push(this.epochRefusalReceipt(incoming.refused, 'flush-response'));
    const merged = mergeRecordSets(this.records, incoming.good, this.now());
    this.records = merged.merged;
    receipts.push(...(Array.isArray(data.receipts) ? data.receipts : []), ...merged.receipts);
    // Concurrent delete-vs-edit: the edited copy won locally with a
    // union vector dominating the tombstone. Push that winner once
    // more in the same flush so the server converges on it too,
    // whatever merge rule the server itself runs.
    const superseded = merged.receipts.filter(r => r.reason === 'concurrent-delete-vs-edit');
    const uploadedVersions = new Map(good.map(r => [r.id, { key: contentKey(r), vv: r.vv }]));
    if (superseded.length) {
      const winners = this.records.filter(r => superseded.some(s => s.id === r.id));
      const again = await this.client.request('/api/sync/' + this.namespace, {
        method: 'PUT', auth: true, body: { records: winners.map(wireRecord) },
      });
      const againIncoming = await this.partitionByEpoch(Array.isArray(again.records) ? again.records : []);
      if (againIncoming.refused.length) receipts.push(this.epochRefusalReceipt(againIncoming.refused, 'flush-response'));
      const remerged = mergeRecordSets(this.records, againIncoming.good, this.now());
      this.records = remerged.merged;
      receipts.push(...(Array.isArray(again.receipts) ? again.receipts : []), ...remerged.receipts);
      for (const winner of winners) uploadedVersions.set(winner.id, { key: contentKey(winner), vv: winner.vv });
    }
    this.receipts = this.receipts.concat(receipts).slice(-50);
    // Acknowledge only what this upload carried: an edit queued
    // while the request was in flight (different content) stays
    // queued. Same content under a dominating vector (the server
    // merged a delete-vs-edit winner) is acknowledged.
    this.queue = this.queue.filter(id => {
      if (!uploadedVersions.has(id)) return true;
      const current = this.records.find(r => r.id === id);
      if (!current) return true;
      const uploaded = uploadedVersions.get(id);
      if (contentKey(current) !== uploaded.key) return true;
      const order = compareVersionVectors(current.vv, uploaded.vv);
      return order !== 0 && order !== 1;
    });
    this.lastSyncAt = this.now();
    this.persist();
    return { uploaded: good.length, receipts, refused: refused.map(r => r.id) };
  }

  /**
   * Download and merge the server copy. Records that do not decrypt
   * under the current key epoch (reset happened elsewhere) are
   * refused by name instead of overwriting local records with
   * ciphertext this device cannot read.
   */
  async pull() {
    this.requireUnlocked();
    this.requireNotResetting();
    await this.client.confirmCurrentEpoch();
    await this.recoverPendingReset();
    const data = await this.client.request('/api/sync/' + this.namespace, { auth: true });
    const incoming = await this.partitionByEpoch(Array.isArray(data.records) ? data.records : []);
    const receipts = [];
    if (incoming.refused.length) receipts.push(this.epochRefusalReceipt(incoming.refused, 'pull'));
    const merged = mergeRecordSets(this.records, incoming.good, this.now());
    this.records = merged.merged;
    receipts.push(...merged.receipts);
    // Edited copy beat a concurrent tombstone here: queue the
    // union-vector winner so the next flush makes it dominate on
    // the server and on the deleting device too.
    const requeued = merged.receipts
      .filter(r => r.reason === 'concurrent-delete-vs-edit').map(r => r.id);
    for (const id of requeued) if (!this.queue.includes(id)) this.queue.push(id);
    this.receipts = this.receipts.concat(receipts).slice(-50);
    this.lastSyncAt = this.now();
    this.persist();
    return { receipts, refused: incoming.refused.map(r => r.id), requeued };
  }

  async sync() {
    const flushed = await this.flush();
    const pulled = await this.pull();
    let uploaded = flushed.uploaded;
    const receipts = [...flushed.receipts, ...pulled.receipts];
    const refused = [...(flushed.refused || []), ...(pulled.refused || [])];
    if (pulled.requeued && pulled.requeued.length) {
      const again = await this.flush();
      uploaded += again.uploaded;
      receipts.push(...again.receipts);
      refused.push(...(again.refused || []));
    }
    return { uploaded, receipts, refused };
  }

  /**
   * Decrypted live records as { id: value }; tombstones omitted.
   * One undecryptable record no longer blocks apply for everything:
   * it is named in this.undecryptableIds (and receipted) while the
   * rest apply normally.
   */
  async decrypted() {
    this.requireUnlocked();
    if (!this.client.resetting) await this.recoverPendingReset();
    const out = {};
    const bad = [];
    for (const record of this.records) {
      if (record.tombstone) continue;
      try {
        out[record.id] = await decryptRecord(this.client.masterKey, this.namespace, record);
      } catch { bad.push(record.id); }
    }
    this.undecryptableIds = bad;
    if (bad.length) {
      this.addReceipt({
        kind: 'undecryptable', id: '(offline queue)', at: this.now(),
        queuedCount: this.queue.length, refusedIds: bad,
      });
      this.persist();
    }
    return out;
  }
  /**
   * Tombstones as [{ id, value }]: explicit deletions apply must
   * honour locally (delete the local copy), with the sealed value
   * carrying identity hints such as a book fingerprint.
   */
  async tombstones() {
    this.requireUnlocked();
    if (!this.client.resetting) await this.recoverPendingReset();
    const out = [];
    for (const record of this.records) {
      if (!record.tombstone) continue;
      let value = null;
      try { value = await decryptRecord(this.client.masterKey, this.namespace, record); }
      catch { /* identity hint unreadable; the id still applies */ }
      out.push({ id: record.id, value });
    }
    return out;
  }

  clearLocal() {
    if (!this.prefix) return;
    this.records = [];
    this.queue = [];
    this.receipts = [];
    this.lastSyncAt = null;
    this.pendingReset = null;
    for (const name of ['records', 'queue', 'receipts', 'lastSyncAt', 'pendingReset']) {
      try { this.storage.removeItem(this.prefix + name); } catch { /* ignore */ }
    }
  }
}

// Local verifier: lets a returning device check the password unlocks the
// master key without a server round-trip or a new device session.
async function makeVerifier(masterKeyBytes) {
  const iv = randomBytes(12);
  const key = await importAesKey(masterKeyBytes);
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode('account/verifier') }, key, encoder.encode(VERIFIER_PLAINTEXT));
  return JSON.stringify({ iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) });
}
async function checkVerifier(masterKeyBytes, verifier) {
  try {
    const blob = JSON.parse(verifier);
    const key = await importAesKey(masterKeyBytes);
    const plaintext = await subtle().decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(blob.iv), additionalData: encoder.encode('account/verifier') },
      key, base64ToBytes(blob.ciphertext));
    return decoder.decode(plaintext) === VERIFIER_PLAINTEXT;
  } catch { return false; }
}


// Account sync panel: sign-in/out, devices, sync status, receipts,
// export/delete. Parameterized per app; the host app supplies collect()
// (local data -> { recordId: value }) and apply(records) (decrypted winners
// -> local data). Text is set with textContent only.

/**
 * One sync round, owner-fenced at every stage: collect from the
 * library open at start, queue its records + explicit deletion
 * intents, exchange, then apply only if that same library is still
 * open. A lock/switch mid-round stops before upload or before
 * apply — never applies one library's data into another.
 */
async function runSyncRound({ engine, collect, apply }) {
  const local = collect ? await collect(engine) : {};
  const recordsToPut = (local && local.records) || local || {};
  const isCurrent = local && typeof local.isCurrent === 'function' ? local.isCurrent : () => true;
  if (!isCurrent()) {
    throw new Error('The library changed while sync was starting, so nothing was uploaded or applied. Open the library you mean to sync and try again.');
  }
  const reviveIds = Array.isArray(local && local.reviveIds) ? local.reviveIds : [];
  const protectedLocalIds = Array.isArray(local && local.protectedLocalIds)
    ? local.protectedLocalIds : [];
  const skipped = [];
  // Stamp every synced item with the signed-in account identity so
  // the receiving side can deny items belonging to another account.
  const accountTag = engine && typeof engine.identity === 'string' && engine.identity
    ? engine.identity : null;
  const stamp = value => accountTag && value && typeof value === 'object' && !Array.isArray(value)
    ? { ...value, accountTag } : value;
  for (const [id, rawValue] of Object.entries(recordsToPut)) {
    const value = stamp(rawValue);
    // Deliberate re-import after a synced deletion revives the
    // canonical record; every other re-put over a tombstone is
    // still refused and named in skipped.
    try { await engine.put(id, value, { revive: reviveIds.includes(id) }); }
    catch (error) { skipped.push(error.message); }
  }
  // Only explicit deletion intents tombstone. A record absent from
  // this device (partial library, file not downloaded) is kept.
  // Intents are ids or { id, value } (value = identity hints such
  // as a book fingerprint, sealed inside the tombstone).
  for (const intent of (local && local.remove) || []) {
    if (intent && typeof intent === 'object') await engine.remove(intent.id, stamp(intent.value || null));
    else await engine.remove(intent);
  }
  if (!isCurrent()) {
    throw new Error('The library changed during sync, so the exchange was stopped before upload/apply. Queued encrypted changes stay queued for the original library.');
  }
  const result = await engine.sync();
  if (local && typeof local.onSynced === 'function') await local.onSynced();
  const decrypted = await engine.decrypted();
  const tombstones = await engine.tombstones();
  if (engine.undecryptableIds && engine.undecryptableIds.length) {
    result.refused = [...(result.refused || []), ...engine.undecryptableIds];
  }
  if (tombstones.length) {
    // Explicit deletions are receipted by name, never silent.
    engine.addReceipt({
      kind: 'remote-deletion', id: '(offline queue)', at: engine.now(),
      queuedCount: engine.queue.length, refusedIds: tombstones.map(t => t.id),
    });
    engine.persist();
  }
  if (!isCurrent()) {
    return { result, skipped, applied: null, appliedSkipped: true, reviveIds, protectedLocalIds };
  }
  const applied = apply ? await apply(decrypted, local && local.owner, tombstones, {
    protectedLocalIds, reviveIds, receipts: result.receipts || [],
    expectedAccountTag: accountTag,
  }) : null;
  return { result, skipped, applied, appliedSkipped: false, reviveIds, protectedLocalIds };
}

function accountSyncPanel(options) {
  const {
    namespace, appLabel, scopeNote, extraNote,
    collect, apply, notify, storage, fetchFn, ownerTag,
  } = options;
  const store = storage || defaultStorage();
  const sessionKey = 'account-sync:session';
  // Verifier is bound to one server+account and only ever written
  // after a server proof; the old unbound verifier key is ignored.
  const verifierKeyFor = (server, email) => 'account-sync:verifier:' + identityTag(server, email);
  let client = null;
  let engine = null;

  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) {
      if (name === 'text') node.textContent = value;
      else if (name === 'class') node.className = value;
      else node.setAttribute(name, value);
    }
    for (const child of children) if (child) node.append(child);
    return node;
  };
  const messageBox = el('p', { role: 'status', class: 'account-sync-message', text: '' });
  const say = message => { messageBox.textContent = message; if (notify) notify(message); };

  const root = el('section', { class: 'account-sync-panel', 'aria-label': 'Account sync' });
  const heading = el('h2', { text: 'Account sync — same account, many devices' });
  const intro = el('p', {
    text: 'Optional and off until you sign in. ' + scopeNote
      + ' Everything is encrypted on this device before it leaves; the server stores ciphertext only and cannot read it.'
      + ' If you lose both your password and your recovery key, the synced data cannot be recovered — by design.'
      + (nativeBridgeAvailable()
        ? ' Enter your own sync server (remote HTTPS or this device). This panel remembers the exact address you enter, including any path, and asks again if that exact address changes; the installed app shell separately approves the server origin (scheme, host and port) in a system dialog and only ever contacts that origin for account-sync requests.'
        : ' In this browser build, use a sync server on this device (http://127.0.0.1:3001) or the same origin serving the app; a remote HTTPS server works in the installed AnF Books app, where this panel remembers the exact address you enter and the app shell separately approves the server origin (scheme, host and port).'),
  });
  const status = el('p', { role: 'status', class: 'account-sync-status', text: 'Not signed in.' });

  const serverInput = el('input', { type: 'url', placeholder: nativeBridgeAvailable() ? 'https://sync.example.com' : 'http://127.0.0.1:3001', 'aria-label': 'Sync server address', autocomplete: 'url' });
  const emailInput = el('input', { type: 'email', placeholder: 'you@example.com', 'aria-label': 'Account email', autocomplete: 'email' });
  const passwordInput = el('input', { type: 'password', placeholder: 'Account password', 'aria-label': 'Account password', autocomplete: 'current-password' });
  const deviceInput = el('input', { type: 'text', placeholder: 'This device name', 'aria-label': 'This device name' });
  deviceInput.value = (globalThis.navigator && /Android/i.test(navigator.userAgent)) ? 'Android phone' : 'This device';

  const recoveryBox = el('div', { class: 'account-sync-recovery', hidden: '' });
  const deviceList = el('ul', { class: 'account-sync-devices' });
  const receiptList = el('ul', { class: 'account-sync-receipts' });
  const signedInBox = el('div', { hidden: '' });
  const signedOutBox = el('div', {});

  function saveSession() {
    if (!client || !client.token) { store.removeItem(sessionKey); return; }
    store.setItem(sessionKey, JSON.stringify({
      server: client.server, email: client.email, token: client.token, deviceId: client.deviceId,
    }));
  }
  async function saveVerifier() {
    if (client && client.masterKey && client.masterKeyProven && client.email) {
      store.setItem(verifierKeyFor(client.server, client.email),
        JSON.stringify({ salt: client.salt, verifier: await makeVerifier(client.masterKey) }));
    }
  }
  function bindEngine() {
    if (engine && client && client.email) engine.bindIdentity(client.server, client.email);
  }
  const consentKey = 'account-sync:consented-origins';
  const bindingKey = 'account-sync:owner-binding';
  function readConsented() {
    try {
      const parsed = JSON.parse(store.getItem(consentKey) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }
  function shellForget(server) {
    // Shell-side consent registry (native dialog + persisted set)
    // is revoked too, so the shell refuses the origin afterwards.
    try {
      const origin = new URL(normalizeServerUrl(server)).origin;
      if (globalThis.ThingsBookDesktop && typeof globalThis.ThingsBookDesktop.accountSyncForget === 'function') {
        void globalThis.ThingsBookDesktop.accountSyncForget(origin);
      }
      if (globalThis.ThingsBookAndroid && typeof globalThis.ThingsBookAndroid.accountSyncForgetOrigin === 'function') {
        globalThis.ThingsBookAndroid.accountSyncForgetOrigin(origin);
      }
    } catch { /* local consent still cleared below */ }
  }
  /** Revoke consent + saved session + verifier for one server. */
  function forgetServer(server, email) {
    try { store.setItem(consentKey, JSON.stringify(forgetOriginConsent(server, readConsented()))); } catch { /* ignore */ }
    shellForget(server);
    try {
      const saved = JSON.parse(store.getItem(sessionKey) || 'null');
      if (saved && saved.server === server) store.removeItem(sessionKey);
    } catch { store.removeItem(sessionKey); }
    if (email) { try { store.removeItem(verifierKeyFor(server, email)); } catch { /* ignore */ } }
  }
  /**
   * Bind this sync account to the library open now. A different
   * library (or account) than the bound pair needs explicit
   * re-confirmation; declining aborts before anything is collected
   * or applied. No library open: binding is checked at sync time.
   */
  function assertOwnerBinding() {
    if (!client || !client.email || typeof ownerTag !== 'function') return;
    const currentOwner = ownerTag();
    if (!currentOwner) return;
    const accountTag = identityTag(client.server, client.email);
    let stored = null;
    try { stored = JSON.parse(store.getItem(bindingKey) || 'null'); } catch { stored = null; }
    const verdict = checkOwnerBinding(stored, accountTag, currentOwner);
    if (verdict === 'ok') return;
    if (verdict === 'mismatch') {
      const approved = typeof globalThis.confirm === 'function' && globalThis.confirm(
        'This library was last synced with a different account, or this account was bound to a different library.\n\n'
        + 'Sync THIS library with ' + client.email + ' at ' + client.server + '? '
        + 'Its metadata will be collected into that account and that account\'s data applied here.');
      if (!approved) {
        throw new Error('Sync was not re-confirmed for this library and account, so nothing was collected, uploaded or applied.');
      }
    }
    try { store.setItem(bindingKey, JSON.stringify({ accountTag, ownerTag: currentOwner })); } catch { /* re-asked next time */ }
  }
  async function afterProvenAuth() {
    assertOwnerBinding();
    bindEngine();
    if (engine) {
      await engine.adoptLegacyIfProven();
      // Only a proof against the server's current salt may discard
      // a pending reset copy; a verifier-only unlock may not.
      await engine.recoverPendingReset({ provenCurrent: !!(client && client.proofCurrent) });
    }
    saveSession();
    await saveVerifier();
  }
  function savedSession() {
    try {
      const saved = JSON.parse(store.getItem(sessionKey) || 'null');
      return saved && saved.token && saved.server ? saved : null;
    } catch { return null; }
  }
  /**
   * Explicit resume of a saved session: route + consent are
   * re-checked BEFORE the token is adopted or the remote origin is
   * contacted. Panel mount never contacts the server by itself.
   */
  function resumeSession() {
    const saved = savedSession();
    if (!saved) throw new Error('No saved session on this device. Sign in first.');
    const plan = planServerRoute(saved.server, { nativeAvailable: nativeBridgeAvailable() });
    if (plan.needsConsent && !readConsented().includes(plan.server)) {
      const updated = ensureOriginConsent(plan.server, {
        consentedOrigins: readConsented(),
        confirmFn: origin => typeof globalThis.confirm === 'function' && globalThis.confirm(
          'Connect AnF Books to your sync server at ' + origin + ' again?\n\n'
          + 'Consent for this exact server address was forgotten or never given on this device. '
          + 'Nothing has been sent there yet.'),
      });
      try { store.setItem(consentKey, JSON.stringify(updated)); } catch { /* asked again next time */ }
    }
    client = new AccountClient({ server: saved.server, fetchFn });
    client.token = saved.token;
    client.deviceId = saved.deviceId;
    client.email = saved.email;
    engine = new SyncEngine({ client, namespace, storage: store });
    serverInput.value = saved.server;
    emailInput.value = saved.email || '';
    assertOwnerBinding();
    return true;
  }

  function render() {
    const signedIn = !!(client && client.token);
    signedOutBox.hidden = signedIn;
    signedInBox.hidden = !signedIn;
    if (!signedIn) {
      const saved = savedSession();
      status.textContent = saved
        ? 'Saved session for ' + (saved.email || 'your account') + ' at ' + saved.server
          + ' is not active. Resume it, sign in, or forget this server below. Nothing contacts the server until you choose.'
        : 'Not signed in. Your data stays only on this device.';
      resumeButton.hidden = !saved;
      forgetButton.hidden = !(saved || readConsented().length);
      return;
    }
    const queued = engine ? engine.queue.length : 0;
    const last = engine && engine.lastSyncAt ? new Date(engine.lastSyncAt).toLocaleString() : 'never on this device';
    status.textContent = 'Signed in as ' + client.email + ' (' + appLabel + '). '
      + (client.masterKey ? 'Decryption unlocked. ' : 'Decryption locked — enter your password below to unlock sync. ')
      + 'Queued changes: ' + queued + '. Last sync: ' + last + '.';
    receiptList.replaceChildren(...(engine ? engine.receipts.slice(-10).reverse() : []).map(receipt => {
      if (receipt.kind === 'reset-queue') {
        return el('li', { text: 'Reset receipt ' + new Date(receipt.at).toLocaleString() + ': '
          + receipt.queuedCount + ' queued change(s) were re-encrypted under the new password and stay queued to upload'
          + (receipt.unreadableIds && receipt.unreadableIds.length
            ? '; ' + receipt.unreadableIds.length + ' already-unreadable record(s) kept unchanged (' + receipt.unreadableIds.join(', ') + ')'
            : '') + '. No queued edit was dropped.' });
      }
      if (receipt.kind === 'epoch-refusal') {
        return el('li', { text: 'Refusal receipt ' + new Date(receipt.at).toLocaleString() + ': '
          + (receipt.refusedIds || []).length + ' record(s) encrypted under the previous password key were not '
          + (receipt.where === 'flush' ? 'uploaded' : 'merged') + ' (' + (receipt.refusedIds || []).join(', ')
          + '), so nothing is stranded on the server. They stay on this device; re-enter the change to sync it.' });
      }
      if (receipt.kind === 'remote-deletion') {
        return el('li', { text: 'Deletion receipt ' + new Date(receipt.at).toLocaleString() + ': '
          + (receipt.refusedIds || []).length + ' explicit deletion(s) from another device were checked here ('
          + (receipt.refusedIds || []).join(', ') + '); a copy you did not deliberately re-add is removed, not re-uploaded.' });
      }
      if (receipt.reason === 'concurrent-delete-vs-edit') {
        return el('li', { text: 'Edit-vs-delete receipt ' + new Date(receipt.at).toLocaleString() + ': record "'
          + receipt.id + '" was edited on one device and deleted on another at the same time; the edited copy was kept '
          + 'and the deletion superseded, in either clock order. Delete it again if you still want it gone.' });
      }
      if (receipt.reason === 'deletion-superseded') {
        return el('li', { text: 'Deletion-superseded receipt ' + new Date(receipt.at).toLocaleString() + ': record "'
          + receipt.id + '" — a kept or deliberately re-added copy superseded its deletion, so the book stays in sync. '
          + 'Delete it again if you still want it gone.' });
      }
      if (receipt.kind === 'undecryptable' || receipt.kind === 'local-state-corrupt') {
        return el('li', { text: 'Receipt ' + new Date(receipt.at).toLocaleString() + ': '
          + (receipt.refusedIds || []).join(', ') + ' could not be read under the current password key / local state; '
          + 'everything else applied normally and nothing was uploaded for those records.' });
      }
      if (receipt.kind) {
        return el('li', { text: 'Queue receipt ' + new Date(receipt.at).toLocaleString() + ': a prepared reset copy of '
          + receipt.queuedCount + ' queued change(s) was ' + (receipt.kind === 'reset-queue-aborted' ? 'discarded because that reset never completed' : 'unreadable and discarded')
          + '; the live queue is intact.' });
      }
      return el('li', {
        text: 'Merge receipt ' + new Date(receipt.at).toLocaleString() + ': record "' + receipt.id + '" — kept '
          + receipt.winnerDevice + ' ' + JSON.stringify(receipt.winnerVv)
          + (receipt.winnerTombstone ? ' (deletion)' : '')
          + ', superseded ' + receipt.loserDevice + ' ' + JSON.stringify(receipt.loserVv)
          + (receipt.loserTombstone ? ' (deletion)' : '') + ' (' + receipt.reason + '). Nothing was dropped silently.',
      });
    }));
    if (engine && !engine.receipts.length) {
      receiptList.replaceChildren(el('li', { text: 'No merge conflicts yet.' }));
    }
  }

  async function refreshDevices() {
    if (!client || !client.token) return;
    try {
      const devices = await client.devices();
      deviceList.replaceChildren(...devices.map(device => {
        const label = (device.name || device.deviceName || 'Device') + ' · ' + device.id
          + (device.id === client.deviceId ? ' (this device)' : '')
          + (device.lastSeenAt ? ' · last seen ' + new Date(device.lastSeenAt).toLocaleString() : '');
        const revoke = el('button', { type: 'button', text: 'Revoke' });
        revoke.addEventListener('click', () => void guard(async () => {
          await client.revokeDevice(device.id);
          say('Device revoked. Its session token is rejected from now on.');
          await refreshDevices();
        }));
        return el('li', {}, el('span', { text: label + ' ' }), revoke);
      }));
      if (!devices.length) deviceList.replaceChildren(el('li', { text: 'No devices returned by the server.' }));
    } catch (error) {
      deviceList.replaceChildren(el('li', { text: 'Device list unavailable: ' + error.message }));
    }
  }

  let operationRunning = false;
  async function guard(fn) {
    if (operationRunning) { say('Another account-sync action is still running; wait for it to finish.'); return; }
    operationRunning = true;
    try { await fn(); } catch (error) { say(error.message || String(error)); }
    finally { operationRunning = false; }
    render();
  }

  function newClient() {
    // Exact user-entered origin, route-planned before any fetch:
    // native shell for remote HTTPS (with explicit consent per
    // origin), direct only for same-origin/loopback in a browser.
    const plan = planServerRoute(serverInput.value, { nativeAvailable: nativeBridgeAvailable() });
    if (plan.needsConsent) {
      // Installed app: the native shell itself prompts (system
      // dialog) and remembers per origin, so consent is enforced
      // shell-side, not only by page script. The panel still
      // records the exact server for forget/revoke.
      const updated = ensureOriginConsent(plan.server, {
        consentedOrigins: readConsented(),
        confirmFn: origin => nativeBridgeAvailable()
          || (typeof globalThis.confirm === 'function' && globalThis.confirm(
            'Connect AnF Books to your sync server at ' + origin + '?\n\n'
            + 'It will send your account email, a password proof (never the password), '
            + 'and your library metadata encrypted on this device. This panel remembers '
            + 'this exact address and asks again if it changes; in the installed app the '
            + 'app shell separately approves the server origin (scheme, host and port).')),
      });
      try { store.setItem(consentKey, JSON.stringify(updated)); } catch { /* consent asked again next time */ }
    }
    client = new AccountClient({ server: plan.server, fetchFn });
    engine = new SyncEngine({ client, namespace, storage: store });
    return client;
  }
  function assertRoute() {
    planServerRoute(client.server, { nativeAvailable: nativeBridgeAvailable() });
  }

  const createButton = el('button', { type: 'button', text: 'Create account' });
  createButton.addEventListener('click', () => void guard(async () => {
    newClient();
    const result = await client.register(emailInput.value.trim(), passwordInput.value, deviceInput.value.trim() || 'This device');
    passwordInput.value = '';
    await afterProvenAuth();
    const savedButton = el('button', { type: 'button', text: 'I saved my recovery key' });
    savedButton.addEventListener('click', () => {
      recoveryBox.replaceChildren();
      recoveryBox.hidden = true;
    });
    recoveryBox.hidden = false;
    recoveryBox.replaceChildren(
      el('p', { text: 'Save this recovery key now — it is shown once. It is the only way back in if you forget your password.' }),
      el('p', { class: 'account-sync-recovery-key', text: result.recoveryKey }),
      savedButton);
    say('Account created and signed in on this device. Save the recovery key above.');
    await refreshDevices();
  }));

  const signInButton = el('button', { type: 'button', text: 'Sign in' });
  signInButton.addEventListener('click', () => void guard(async () => {
    newClient();
    await client.login(emailInput.value.trim(), passwordInput.value, deviceInput.value.trim() || 'This device');
    passwordInput.value = '';
    await afterProvenAuth();
    say('Signed in. Use "Sync now" to exchange encrypted changes with your other devices.');
    await refreshDevices();
  }));

  const passkeyNote = el('p', {
    text: passkeyAvailable()
      ? 'Passkey sign-in is available on this device. A passkey signs you in, but decrypting your data still needs your password or recovery key — the passkey alone cannot decrypt this round.'
      : 'Passkey sign-in is not available on this device or browser. Password sign-in still works; a passkey would only sign you in, decryption would still need your password or recovery key.',
  });
  const passkeyButton = el('button', { type: 'button', text: 'Sign in with passkey' });
  passkeyButton.disabled = !passkeyAvailable();
  passkeyButton.addEventListener('click', () => void guard(async () => {
    newClient();
    await client.passkeyLogin(emailInput.value.trim(), deviceInput.value.trim() || 'This device');
    bindEngine();
    saveSession();
    say('Signed in with passkey. Enter your password below to unlock decryption.');
    await refreshDevices();
  }));

  const resetRecoveryInput = el('input', { type: 'text', placeholder: 'Recovery key (XXXX-XXXX-…)', 'aria-label': 'Recovery key', autocomplete: 'off' });
  const resetPasswordInput = el('input', { type: 'password', placeholder: 'New password', 'aria-label': 'New password', autocomplete: 'new-password' });
  const resetButton = el('button', { type: 'button', text: 'Reset password with recovery key' });
  resetButton.addEventListener('click', () => void guard(async () => {
    newClient();
    // Bind the queue partition to this server+account before the
    // reset prepares its durable copy, so it lands in the right place.
    if (engine) engine.bindIdentity(client.server, emailInput.value.trim());
    say('Resetting: re-encrypting every namespace under the new password…');
    const resetResult = await client.resetPassword(emailInput.value.trim(), resetRecoveryInput.value, resetPasswordInput.value,
      deviceInput.value.trim() || 'This device',
      ns => { status.textContent = 'Re-encrypting "' + ns + '" under the new password…'; },
      engine ? [engine] : []);
    resetRecoveryInput.value = '';
    resetPasswordInput.value = '';
    await afterProvenAuth();
    say('Password reset complete. ' + (resetResult.queuedReencrypted || 0)
      + ' queued change(s) on this device were re-encrypted under the new password and stay queued to upload. '
      + 'On your other devices, sign in with the new password before syncing again; '
      + 'a device still holding the old password is locked out of uploading until it does, and its queued changes stay on that device.'
      + (resetResult.quarantinedIds && resetResult.quarantinedIds.length
        ? ' ' + resetResult.quarantinedIds.length + ' already-unreadable record(s) were carried unchanged and named (' + resetResult.quarantinedIds.join(', ') + '); they stay unreadable.'
        : ''));
    await refreshDevices();
  }));

  const resumeButton = el('button', { type: 'button', text: 'Resume saved session' });
  resumeButton.addEventListener('click', () => void guard(async () => {
    resumeSession();
    say('Session resumed. Enter your password below to unlock decryption.');
    await refreshDevices();
  }));
  const forgetButton = el('button', { type: 'button', text: 'Forget this sync server' });
  forgetButton.addEventListener('click', () => void guard(async () => {
    const saved = savedSession();
    const server = (client && client.server) || (saved && saved.server) || serverInput.value.trim();
    const email = (client && client.email) || (saved && saved.email) || emailInput.value.trim();
    if (!server) throw new Error('Enter the sync server address to forget first.');
    if (client) client.signOutLocal();
    forgetServer(server, email);
    store.removeItem(sessionKey);
    say('Forgotten: consent, saved session and the offline verifier for ' + server
      + ' were cleared on this device, and the app shell will refuse that server origin until you approve it again. '
      + 'Queued encrypted changes stay queued; your account on the server was not touched.');
  }));
  signedOutBox.append(
    el('div', { class: 'account-sync-row' }, resumeButton, forgetButton),
    el('label', { text: 'Sync server ' }, serverInput),
    el('label', { text: 'Email ' }, emailInput),
    el('label', { text: 'Password ' }, passwordInput),
    el('label', { text: 'Device name ' }, deviceInput),
    el('div', { class: 'account-sync-row' }, createButton, signInButton, passkeyButton),
    passkeyNote,
    el('details', {},
      el('summary', { text: 'Forgot your password?' }),
      el('p', { text: 'Use the recovery key you saved when the account was created. Reset re-encrypts all synced data under the new password in one step; if anything fails, nothing changes.' }),
      el('label', { text: 'Recovery key ' }, resetRecoveryInput),
      el('label', { text: 'New password ' }, resetPasswordInput),
      resetButton));

  const unlockInput = el('input', { type: 'password', placeholder: 'Password to unlock decryption', 'aria-label': 'Password to unlock decryption', autocomplete: 'current-password' });
  const unlockButton = el('button', { type: 'button', text: 'Unlock decryption' });
  unlockButton.addEventListener('click', () => void guard(async () => {
    if (!client) throw new Error('Sign in first.');
    assertRoute();
    bindEngine();
    const verifier = store.getItem(verifierKeyFor(client.server, client.email));
    // Fresh device (e.g. passkey sign-in, no local verifier): the
    // derived key must prove itself against the server before it is
    // adopted. A wrong password stays locked and writes nothing.
    const provenBy = await client.unlockWithPassword(unlockInput.value, {
      verifier,
      deviceName: deviceInput.value.trim() || 'This device',
      pendingKeyId: engine && engine.pendingReset ? engine.pendingReset.keyId : null,
    });
    unlockInput.value = '';
    let epochNote = '';
    if (provenBy === 'local-verifier' && !client.proofCurrent) {
      try { await client.confirmCurrentEpoch(); }
      catch (error) {
        if (error && error.code === 'epoch-stale') throw error;
        epochNote = ' The server could not be reached to confirm the password is still current, '
          + 'so changes may queue but will not upload until that check passes.';
      }
    }
    await afterProvenAuth();
    say('Decryption unlocked on this device.' + epochNote);
  }));

  const syncButton = el('button', { type: 'button', text: 'Sync now' });
  syncButton.addEventListener('click', () => void guard(async () => {
    if (!engine || !client) throw new Error('Sign in first.');
    assertRoute();
    assertOwnerBinding();
    bindEngine();
    const { result, skipped, applied, appliedSkipped, reviveIds } = await runSyncRound({ engine, collect, apply });
    if (appliedSkipped) {
      say('Sync uploaded ' + result.uploaded + ' queued change(s), but the library changed before applying, so nothing was applied to the library now open.'
        + (reviveIds && reviveIds.length
          ? ' ' + reviveIds.length + ' deliberately re-added book(s) were revived in sync and kept.' : ''));
      await refreshDevices();
      return;
    }
    say('Sync complete: uploaded ' + result.uploaded + ' queued change(s), '
      + result.receipts.length + ' receipt(s) this round.'
      + (result.refused && result.refused.length
        ? ' Refused ' + result.refused.length + ' record(s) encrypted under the previous password key ('
          + result.refused.join(', ') + '); they stay on this device, nothing was stranded on the server.'
        : '')
      + (applied ? ' ' + applied : '')
      + (skipped.length ? ' Skipped: ' + skipped.join(' ') : ''));
    await refreshDevices();
  }));

  const passkeyAddButton = el('button', { type: 'button', text: 'Add a passkey for this account' });
  passkeyAddButton.disabled = !passkeyAvailable();
  passkeyAddButton.addEventListener('click', () => void guard(async () => {
    await client.passkeyRegister();
    say('Passkey added. It signs you in; decryption still needs your password or recovery key.');
  }));

  const devicesButton = el('button', { type: 'button', text: 'Refresh device list' });
  devicesButton.addEventListener('click', () => void guard(refreshDevices));

  const signOutButton = el('button', { type: 'button', text: 'Sign out on this device' });
  signOutButton.addEventListener('click', () => void guard(async () => {
    const server = client && client.server, email = client && client.email;
    if (client) client.signOutLocal();
    if (server) forgetServer(server, email);
    store.removeItem(sessionKey);
    say('Signed out on this device and consent for that server forgotten. Queued encrypted changes stay queued for the next sign-in, which will ask for consent again.');
  }));

  const signOutEverywhereButton = el('button', { type: 'button', text: 'Sign out everywhere' });
  signOutEverywhereButton.addEventListener('click', () => void guard(async () => {
    const server = client.server, email = client.email;
    await client.signOutEverywhere();
    client.signOutLocal();
    forgetServer(server, email);
    store.removeItem(sessionKey);
    say('Signed out everywhere and consent for that server forgotten on this device. Every device must sign in again.');
  }));

  const exportButton = el('button', { type: 'button', text: 'Export my account data (encrypted)' });
  exportButton.addEventListener('click', () => void guard(async () => {
    const data = await client.exportAccount();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'account-sync-export.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    say('Export downloaded. It contains ciphertext and metadata — readable only with your password or recovery key.');
  }));

  const deleteInput = el('input', { type: 'password', placeholder: 'Password to confirm deletion', 'aria-label': 'Password to confirm account deletion', autocomplete: 'current-password' });
  const deleteButton = el('button', { type: 'button', text: 'Delete my account and all synced data' });
  deleteButton.addEventListener('click', () => void guard(async () => {
    const deletedServer = client.server, deletedEmail = client.email;
    await client.deleteAccount(deleteInput.value);
    deleteInput.value = '';
    if (engine) engine.clearLocal();
    client.signOutLocal();
    forgetServer(deletedServer, deletedEmail);
    store.removeItem(sessionKey);
    say('Account deleted on the server and consent for that server forgotten. Local data in this app was not touched.');
  }));

  signedInBox.append(
    el('label', { text: 'Decryption password ' }, unlockInput, unlockButton),
    el('div', { class: 'account-sync-row' }, syncButton, devicesButton, passkeyAddButton),
    el('h3', { text: 'Devices on this account' }),
    deviceList,
    el('h3', { text: 'Merge receipts' }),
    receiptList,
    el('div', { class: 'account-sync-row' }, signOutButton, signOutEverywhereButton, exportButton),
    el('details', {},
      el('summary', { text: 'Delete account' }),
      el('p', { text: 'This wipes the account and every synced record on the server. It does not delete data stored locally in this app.' }),
      el('label', { text: 'Confirm with password ' }, deleteInput),
      deleteButton));

  root.append(heading, intro, status, messageBox, recoveryBox, signedOutBox, signedInBox);
  if (extraNote) root.append(extraNote(el));

  // Mount never adopts a saved token or contacts the server:
  // resuming is an explicit, consent-re-checked user action.
  render();
  return {
    root,
    refresh: render,
    // Library lock: token + master key leave memory at once. The
    // saved session stays for an explicit resume after unlock.
    lockSync() {
      if (client) client.lockLocal();
      render();
    },
    forgetServer,
  };
}

// Invisible/format characters never survive a synced string field
// into the library, where they can disguise one book as another.
const INVISIBLE_SYNC = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufff8]|\udb40[\udc00-\udfff]/g;
function stripInvisibleSync(value) {
  return typeof value === 'string' ? value.replace(INVISIBLE_SYNC, '') : value;
}
/**
 * Reading-handoff restore: the exact place (location, paragraph,
 * scroll, percent, listening checkpoint) comes from whichever side
 * read most recently (progress.updated), so picking the book up on
 * another device resumes there — and an older synced place never
 * drags this device backwards. Device-local reading preferences
 * (theme, font, voice, layout) stay this device's. A malformed
 * synced progress is sanitised field by field; with no usable
 * place in it, the local place stands.
 */
function sanitiseProgress(progress) {
  if (!progress || typeof progress !== 'object' || Array.isArray(progress)) return null;
  const out = {};
  const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max ? v : undefined;
  const num = (v, max) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined;
  if (int(progress.location, 1000000) !== undefined) out.location = progress.location;
  if (int(progress.paragraph, 1000000) !== undefined) out.paragraph = progress.paragraph;
  if (num(progress.percent, 100) !== undefined) out.percent = progress.percent;
  if (num(progress.scroll, 1e9) !== undefined) out.scroll = progress.scroll;
  if (num(progress.updated, 8.64e15) !== undefined) out.updated = progress.updated;
  if (progress.listening && typeof progress.listening === 'object'
    && !Array.isArray(progress.listening)) out.listening = progress.listening;
  return Object.keys(out).length ? out : null;
}
function mergeProgress(local, remote) {
  const here = sanitiseProgress(local);
  const there = sanitiseProgress(remote);
  if (!there) return here ? { ...(local || {}), ...here } : local;
  if (!here) return { ...(local || {}), ...there };
  const newer = (there.updated || 0) > (here.updated || 0)
    || ((there.updated || 0) === (here.updated || 0)
      && (there.percent || 0) > (here.percent || 0));
  const winner = newer ? there : here;
  // Local preferences ride along; the winner's place replaces them.
  return { ...(local || {}), ...winner };
}

/**
 * Plan applying decrypted books records to this device (pure, so it
 * is testable without the library): remote shelves merge with —
 * never silently replace — local shelves that local books still
 * reference; a synced shelfId pointing at no surviving shelf is
 * reassigned instead of making the book vanish from every group;
 * reading timestamps apply with the rest of the record. Books not
 * on this device are counted, not invented.
 */
function planBooksApply(decrypted, localBooks, localShelves, options = {}) {
  const books = Array.isArray(localBooks) ? localBooks : [];
  const shelvesNow = Array.isArray(localShelves) ? localShelves : [];
  const tombstones = Array.isArray(options.tombstones) ? options.tombstones : [];
  // Local ids deliberately re-imported after a synced deletion:
  // apply must never delete them again in the round that revives
  // them, whatever fingerprint tombstone is still in flight.
  const protectedLocal = new Set(Array.isArray(options.protectedLocalIds)
    ? options.protectedLocalIds : []);
  const knownShelfIds = new Set(Array.isArray(options.knownShelfIds) ? options.knownShelfIds : []);
  // Aliases: local book id -> canonical synced record book id, for
  // independently imported copies matched by fingerprint. The local
  // file keeps its id (chunks are keyed by it); sync speaks the
  // canonical id, so progress/notes transfer and no duplicate
  // record is minted for the same file.
  const aliases = { ...(options.aliases && typeof options.aliases === 'object' ? options.aliases : {}) };
  // Object authorisation: a synced item stamped for a different
  // account is denied here — never patched, shelved or deleted
  // into this library — however it arrived. Unstamped legacy items
  // (synced before stamping) still apply; the stamp is written by
  // runSyncRound from the signed-in account identity.
  const expectedAccountTag = typeof options.expectedAccountTag === 'string'
    && options.expectedAccountTag ? options.expectedAccountTag : null;
  const denied = [];
  const foreign = value => !!(expectedAccountTag && value && typeof value === 'object'
    && typeof value.accountTag === 'string' && value.accountTag
    && value.accountTag !== expectedAccountTag);

  // Explicit deletions apply locally: match by canonical id, by
  // alias, or by the fingerprint sealed in the tombstone (same file
  // imported independently under another local id).
  const deletions = [];
  const deletedLocal = new Set();
  // Deleted-fingerprint markers: fingerprint -> canonical id for
  // every explicit deletion this device has seen. A later import of
  // the same file is then recognised as deliberate and revived
  // instead of being deleted again; a copy that merely never saw
  // the deletion has no marker on its device and still deletes.
  const deletedFingerprints = {};
  const liveFingerprints = new Set();
  const liveByFingerprint = new Map(); // fingerprint -> live canonical ids
  for (const [id, value] of Object.entries(decrypted || {})) {
    if (foreign(value)) { denied.push(id); continue; }
    if (id.startsWith('book:') && value && typeof value.fingerprint === 'string') {
      liveFingerprints.add(value.fingerprint);
      const list = liveByFingerprint.get(value.fingerprint) || [];
      list.push(id.slice('book:'.length));
      liveByFingerprint.set(value.fingerprint, list);
    }
  }
  // Concurrent first import vs a prior deletion: a live record for
  // the same file under a different id supersedes the tombstone
  // (same semantics as concurrent edit-vs-delete). Named here so
  // every device, deleter included, is told; the holder converges
  // it next round (alias + marker revive + duplicate housekeeping).
  const supersededDeletions = [];
  const supersededDuplicateIds = [];
  for (const tombstone of tombstones) {
    if (!tombstone || typeof tombstone.id !== 'string' || !tombstone.id.startsWith('book:')) continue;
    if (foreign(tombstone.value)) { denied.push(tombstone.id); continue; }
    const canonical = tombstone.id.slice('book:'.length);
    const fingerprint = tombstone.value && typeof tombstone.value.fingerprint === 'string'
      ? tombstone.value.fingerprint : null;
    // A live record for the same file (kept/re-added elsewhere)
    // supersedes this tombstone: never delete the local copy while
    // that live record stands. Under a different id it must also
    // converge to one canonical record instead of stranding both:
    // if this device holds the file, alias it to the tombstone id
    // and record the marker so the next snapshot revives that
    // canonical record and tombstones the duplicate as
    // housekeeping. An observer/deleter holding no copy only gets
    // the superseded name — it must not tombstone another
    // device's live record.
    if (fingerprint && liveFingerprints.has(fingerprint)) {
      const liveIds = (liveByFingerprint.get(fingerprint) || [])
        .filter(id => id !== canonical);
      if (liveIds.length) {
        if (!supersededDeletions.includes('book:' + canonical)) {
          supersededDeletions.push('book:' + canonical);
        }
        const holder = books.find(book => book.fingerprint === fingerprint
          && !deletedLocal.has(book.id));
        if (holder) {
          if (holder.id !== canonical) aliases[holder.id] = canonical;
          deletedFingerprints[fingerprint] = canonical;
          for (const id of liveIds) {
            if (!supersededDuplicateIds.includes(id)) supersededDuplicateIds.push(id);
          }
        }
      }
      continue;
    }
    const protectedMatch = books.some(book => protectedLocal.has(book.id)
      && (book.id === canonical || aliases[book.id] === canonical
        || (fingerprint && book.fingerprint === fingerprint)));
    if (fingerprint && !protectedMatch) deletedFingerprints[fingerprint] = canonical;
    for (const book of books) {
      if (deletedLocal.has(book.id) || protectedLocal.has(book.id)) continue;
      // Duplicate-cleanup tombstone: this local copy already syncs
      // under a different canonical id, so tombstoning its old
      // record id is housekeeping, not a deletion of the book.
      if (!fingerprint && book.id === canonical && aliases[book.id] && aliases[book.id] !== canonical) continue;
      if (book.id === canonical || aliases[book.id] === canonical
        || (fingerprint && book.fingerprint === fingerprint)) {
        deletions.push(book.id);
        deletedLocal.add(book.id);
        delete aliases[book.id];
      }
    }
  }
  const surviving = books.filter(book => !deletedLocal.has(book.id));

  // Shelves: remote list wins for shelves it knows; a local shelf
  // absent from remote but present in the last synced set was
  // deleted on another device (drop it, move its books — never
  // resurrect it by keeping + re-collecting); a local shelf never
  // synced is new here and kept. Same-name shelves under different
  // ids (independently created, e.g. two "My collection") dedupe
  // onto the remote id and their books move with them.
  let shelves = null;
  const shelfRemap = new Map(); // local shelf id -> surviving shelf id
  if (foreign(decrypted && decrypted.shelves)) denied.push('shelves');
  const remoteShelves = decrypted && decrypted.shelves && !foreign(decrypted.shelves)
    && Array.isArray(decrypted.shelves.shelves)
    ? decrypted.shelves.shelves.filter(sh => sh && typeof sh.id === 'string' && typeof sh.name === 'string')
      .map(sh => ({ ...sh, name: stripInvisibleSync(sh.name) }))
    : null;
  if (remoteShelves && remoteShelves.length) {
    const remoteIds = new Set(remoteShelves.map(sh => sh.id));
    const remoteByName = new Map(remoteShelves.map(sh => [sh.name.trim().toLowerCase(), sh.id]));
    const keptLocal = [];
    for (const shelf of shelvesNow) {
      if (remoteIds.has(shelf.id)) continue;
      const sameName = remoteByName.get(String(shelf.name || '').trim().toLowerCase());
      if (sameName) { shelfRemap.set(shelf.id, sameName); continue; }
      if (knownShelfIds.has(shelf.id)) continue; // deleted elsewhere
      keptLocal.push(shelf); // new on this device, not yet synced
    }
    shelves = [...remoteShelves, ...keptLocal];
  }
  const shelfIds = new Set((shelves || shelvesNow).map(sh => sh.id));
  const fallbackShelf = (shelves || shelvesNow)[0] && (shelves || shelvesNow)[0].id;
  const resolveShelf = shelfId => {
    if (shelfRemap.has(shelfId)) return shelfRemap.get(shelfId);
    if (shelfIds.has(shelfId)) return shelfId;
    return fallbackShelf;
  };

  // Type-validated patch fields: a synced record never writes a
  // wrong-typed value into the library.
  const stringFields = ['title', 'author', 'status', 'shelfId', 'notes', 'isbn', 'dueDate',
    'series', 'seriesNumber', 'format', 'fingerprint'];
  const numberFields = ['rating', 'year', 'pages', 'size', 'added'];
  const timeFields = ['lastRead', 'finishedAt']; // epoch ms in this app
  const arrayFields = ['bookmarks', 'highlights', 'tags'];
  const patchByLocal = new Map();
  const patchFor = bookId => {
    if (!patchByLocal.has(bookId)) patchByLocal.set(bookId, {});
    return patchByLocal.get(bookId);
  };
  // Books sitting on a deduped/deleted shelf move to its survivor
  // even when no remote book record patches them.
  for (const book of surviving) {
    if (book.shelfId && resolveShelf(book.shelfId) !== book.shelfId && resolveShelf(book.shelfId)) {
      patchFor(book.id).shelfId = resolveShelf(book.shelfId);
    }
  }

  const byId = new Map(surviving.map(book => [book.id, book]));
  const byAlias = new Map();
  for (const book of surviving) if (aliases[book.id]) byAlias.set(aliases[book.id], book);
  const byFingerprint = new Map();
  for (const book of surviving) {
    if (book.fingerprint && !byFingerprint.has(book.fingerprint)) byFingerprint.set(book.fingerprint, book);
  }
  let missing = 0;
  let matchedByFingerprint = 0;
  // Same file under two record ids (independently imported): one
  // deterministic canonical winner (smallest id, same on every
  // device); loser records are named for tombstone cleanup instead
  // of patching over the winner or flipping the alias each round.
  const duplicateRecordIds = [];
  const fingerprintWinner = new Map();
  for (const [id, value] of Object.entries(decrypted || {})) {
    if (!id.startsWith('book:') || !value || typeof value !== 'object' || foreign(value)) continue;
    if (typeof value.fingerprint !== 'string') continue;
    const canonical = id.slice('book:'.length);
    const current = fingerprintWinner.get(value.fingerprint);
    if (!current || canonical < current) fingerprintWinner.set(value.fingerprint, canonical);
  }
  const loserProgress = new Map(); // fingerprint -> best progress/lastRead among losers
  for (const [id, value] of Object.entries(decrypted || {})) {
    if (!id.startsWith('book:') || !value || typeof value !== 'object' || foreign(value)) continue;
    const canonical = id.slice('book:'.length);
    if (typeof value.fingerprint === 'string'
      && fingerprintWinner.get(value.fingerprint) !== canonical) {
      duplicateRecordIds.push(canonical);
      const best = loserProgress.get(value.fingerprint) || {};
      const cand = sanitiseProgress(value.progress);
      if (cand && (best.progress === undefined
        || (cand.updated || 0) > (sanitiseProgress(best.progress)?.updated || 0)
        || ((cand.updated || 0) === (sanitiseProgress(best.progress)?.updated || 0)
          && (cand.percent || 0) > (best.percent || 0)))) {
        best.progress = value.progress; best.percent = cand.percent;
      }
      if (typeof value.lastRead === 'number' && (best.lastRead === undefined || value.lastRead > best.lastRead)) {
        best.lastRead = value.lastRead;
      }
      loserProgress.set(value.fingerprint, best);
      continue;
    }
    let book = byId.get(canonical) || byAlias.get(canonical) || null;
    if (!book && typeof value.fingerprint === 'string' && byFingerprint.has(value.fingerprint)) {
      book = byFingerprint.get(value.fingerprint);
    }
    if (book && typeof value.fingerprint === 'string' && book.fingerprint === value.fingerprint
      && aliases[book.id] !== canonical && book.id !== canonical) {
      aliases[book.id] = canonical;
      matchedByFingerprint++;
    }
    if (!book) { missing++; continue; }
    const patch = patchFor(book.id);
    for (const field of stringFields) {
      if (typeof value[field] === 'string') patch[field] = stripInvisibleSync(value[field]);
      else if (value[field] === null && field === 'dueDate') patch[field] = null;
    }
    for (const field of numberFields) {
      if (typeof value[field] === 'number' && Number.isFinite(value[field])) patch[field] = value[field];
      else if (value[field] === null && field === 'year') patch[field] = null;
    }
    for (const field of arrayFields) if (Array.isArray(value[field])) patch[field] = value[field];
    for (const field of timeFields) {
      if (typeof value[field] === 'number' && Number.isFinite(value[field])) patch[field] = value[field];
      else if (value[field] === null) patch[field] = null;
    }
    // Reading handoff: restore the most recently read place, keep
    // this device's preferences, never regress to an older place.
    if (value.progress && typeof value.progress === 'object' && !Array.isArray(value.progress)) {
      const merged = mergeProgress(book.progress, value.progress);
      if (merged && JSON.stringify(merged) !== JSON.stringify(book.progress || null)) {
        patch.progress = merged;
      }
    }
    // A duplicate record's place is another handoff candidate,
    // judged by the same most-recently-read rule.
    const loser = typeof value.fingerprint === 'string' ? loserProgress.get(value.fingerprint) : null;
    if (loser) {
      if (loser.progress) {
        const merged = mergeProgress(patch.progress || book.progress, loser.progress);
        if (merged && JSON.stringify(merged) !== JSON.stringify(book.progress || null)) {
          patch.progress = merged;
        }
      }
      if (loser.lastRead !== undefined && (patch.lastRead === undefined || loser.lastRead > patch.lastRead)) {
        patch.lastRead = loser.lastRead;
      }
    }
    if (patch.shelfId !== undefined) {
      const resolved = resolveShelf(patch.shelfId);
      if (resolved) patch.shelfId = resolved;
      else delete patch.shelfId;
    }
    // Identity is not a patch: never overwrite a local fingerprint
    // with a different file's, and never patch the alias away.
    if (patch.fingerprint && book.fingerprint && patch.fingerprint !== book.fingerprint) delete patch.fingerprint;
  }
  const patches = [...patchByLocal.entries()]
    .filter(([, patch]) => Object.keys(patch).length)
    .map(([bookId, patch]) => ({ bookId, patch }));
  return {
    shelves, patches, missing, deletions, aliases, matchedByFingerprint,
    duplicateRecordIds: [...new Set([...duplicateRecordIds, ...supersededDuplicateIds])],
    supersededDeletions, deletedFingerprints, denied: [...new Set(denied)],
    knownShelfIds: remoteShelves ? remoteShelves.map(sh => sh.id) : [...knownShelfIds],
  };
}


/**
 * Books source over the host library (app.js ThingsAccountHost):
 * snapshot collects metadata/shelves under canonical record ids
 * (fingerprint-matched aliases), explicit deletion intents carry
 * the fingerprint; a present book whose fingerprint matches a
 * deleted-fingerprint marker (or a pending deletion intent) is a
 * deliberate re-import, so snapshot revives the canonical record
 * and protects the local copy in apply. Apply honours tombstones
 * locally (file + metadata deleted, receipted in the returned
 * summary), records markers for deletions it has seen, patches
 * matched books, dedupes shelves. Owner-fenced throughout.
 */
function makeBooksSource(host) {
  const FIELDS = ['title', 'author', 'status', 'shelfId', 'progress', 'notes', 'bookmarks',
    'highlights', 'tags', 'rating', 'isbn', 'year', 'pages', 'format', 'size', 'added',
    'lastRead', 'finishedAt', 'dueDate', 'series', 'seriesNumber', 'fingerprint'];
  return {
    ownerTag() {
      const key = host.key(), config = host.config();
      if (!key || !config) return null;
      const tag = [...(config.salt || [])].join(',') + '/' + [...((config.check && config.check.iv) || [])].join(',');
      return tag !== '/' ? identityTag('library', tag) : null;
    },
    snapshot() {
      const owner = host.key();
      if (!owner) return null;
      const state = host.state();
      const { deleted, aliases, duplicateRecordIds } = state;
      const markers = state.deletedFingerprints
        && typeof state.deletedFingerprints === 'object' ? state.deletedFingerprints : {};
      const deletedByFingerprint = new Map();
      for (const [canonical, fingerprint] of deleted.entries()) {
        if (typeof fingerprint === 'string') deletedByFingerprint.set(fingerprint, canonical);
      }
      const records = { shelves: { shelves: JSON.parse(JSON.stringify(host.shelves())) } };
      const present = new Set();
      const reviveIds = [];
      const protectedLocalIds = [];
      const reviveFingerprints = [];
      for (const book of host.books()) {
        // Deliberate re-import: this device already saw the synced
        // deletion (marker) or deleted it here itself (intent), and
        // the file is present again. Revive the canonical record —
        // never mint a stranded new record, never delete the file.
        const reviveCanonical = typeof book.fingerprint === 'string'
          ? (markers[book.fingerprint] || deletedByFingerprint.get(book.fingerprint) || null)
          : null;
        const canonical = reviveCanonical || aliases[book.id] || book.id;
        if (reviveCanonical) {
          aliases[book.id] = canonical;
          if (!reviveIds.includes('book:' + canonical)) reviveIds.push('book:' + canonical);
          protectedLocalIds.push(book.id);
          if (!reviveFingerprints.includes(book.fingerprint)) {
            reviveFingerprints.push(book.fingerprint);
          }
        }
        present.add(canonical);
        const record = {};
        for (const field of FIELDS) if (book[field] !== undefined) record[field] = book[field];
        records['book:' + canonical] = JSON.parse(JSON.stringify(record));
      }
      const removeIds = [...deleted.keys()].filter(id => !present.has(id));
      // Duplicate record ids for fingerprint-matched books are
      // tombstoned (no fingerprint in the tombstone: housekeeping,
      // not a book deletion) so one canonical record remains.
      const duplicateIds = (duplicateRecordIds || []).filter(id => !present.has(id));
      return {
        records, owner, isCurrent: () => host.key() === owner,
        reviveIds, protectedLocalIds,
        remove: [
          ...removeIds.map(id => ({
            id: 'book:' + id,
            value: deleted.get(id) ? { fingerprint: deleted.get(id) } : null,
          })),
          ...duplicateIds.map(id => ({ id: 'book:' + id, value: null })),
        ],
        onSynced: async () => {
          if (host.key() !== owner) return;
          for (const id of removeIds) deleted.delete(id);
          // Revive landed: the deletion intent and marker are
          // consumed, so a later deletion elsewhere is a fresh
          // sequential deletion again, not a standing revive.
          for (const id of reviveIds) deleted.delete(id.slice('book:'.length));
          const nextMarkers = { ...markers };
          for (const fingerprint of reviveFingerprints) delete nextMarkers[fingerprint];
          const fresh = host.state();
          host.setState({
            aliases, knownShelfIds: fresh.knownShelfIds,
            duplicateRecordIds: (fresh.duplicateRecordIds || [])
              .filter(id => !duplicateIds.includes(id)),
            deletedFingerprints: nextMarkers,
          });
          await host.persistState(owner).catch(() => host.toast(
            'Deletion intents could not be saved; they will be sent again next sync.'));
        },
      };
    },
    async apply(decrypted, owner, tombstones, context = {}) {
      const vaultKey = owner || host.key();
      if (!host.key() || host.key() !== vaultKey) return 'Library changed, so nothing was applied locally.';
      const state = host.state();
      const protectedLocalIds = Array.isArray(context.protectedLocalIds)
        ? context.protectedLocalIds : [];
      const plan = planBooksApply(decrypted, host.books(), host.shelves(), {
        tombstones: tombstones || [], knownShelfIds: state.knownShelfIds,
        aliases: state.aliases, protectedLocalIds,
        expectedAccountTag: context.expectedAccountTag || null,
      });
      let titles = [];
      if (plan.deletions.length) {
        titles = host.books().filter(b => plan.deletions.includes(b.id)).map(b => b.title);
        await host.deleteBooks(plan.deletions);
        if (host.key() !== vaultKey) return 'Library changed during apply; nothing applied to the library now open.';
        host.setBooks(host.books().filter(b => !plan.deletions.includes(b.id)));
      }
      if (plan.shelves) await host.saveShelves(plan.shelves, vaultKey);
      let updated = 0;
      for (const { bookId, patch } of plan.patches) {
        if (host.key() !== vaultKey) return 'Library changed during apply; stopped after ' + updated + ' book(s).';
        await host.updateBook(bookId, patch);
        updated++;
      }
      const markers = {
        ...(state.deletedFingerprints && typeof state.deletedFingerprints === 'object'
          ? state.deletedFingerprints : {}),
        ...plan.deletedFingerprints,
      };
      // A protected re-import consumes its marker here too, so the
      // revive is one deliberate act, not a standing exemption.
      for (const book of host.books()) {
        if (protectedLocalIds.includes(book.id) && book.fingerprint) {
          delete markers[book.fingerprint];
        }
      }
      // Markers are capped (newest kept) so they cannot grow
      // without bound; they stay sealed with this library's sync
      // state. Partitioning them by sync account is a named
      // leftover: a stale marker can only revive this user's own
      // fingerprint under its old canonical id.
      const markerEntries = Object.entries(markers);
      host.setState({
        aliases: plan.aliases, knownShelfIds: plan.knownShelfIds,
        duplicateRecordIds: [...new Set([...(state.duplicateRecordIds || []), ...plan.duplicateRecordIds])],
        deletedFingerprints: markerEntries.length > 1000
          ? Object.fromEntries(markerEntries.slice(-1000)) : markers,
      });
      await host.persistState(vaultKey).catch(() => host.toast(
        'Synced book matching could not be saved; it will re-match by fingerprint next sync.'));
      if (plan.deletions.length || plan.shelves) host.render();
      const revivedTitles = host.books()
        .filter(b => protectedLocalIds.includes(b.id)).map(b => b.title);
      const receipts = Array.isArray(context.receipts) ? context.receipts : [];
      // The same superseded deletion can receipt twice in one round
      // (server merge + local merge of its response): count it once.
      const onceById = list => [...new Map(list.map(r => [r.id, r])).values()];
      const editVsDelete = onceById(receipts.filter(r => r.reason === 'concurrent-delete-vs-edit'));
      const superseded = onceById(receipts.filter(r => r.reason === 'deletion-superseded'));
      const supersededNamed = (plan.supersededDeletions || [])
        .filter(id => !superseded.some(r => r.id === id));
      return 'Applied synced metadata for ' + updated + ' book(s) on this device.'
        + (plan.denied && plan.denied.length
          ? ' Refused ' + plan.denied.length + ' synced item(s) stamped for a different account; nothing from them was applied here.'
          : '')
        + (titles.length ? ' Removed ' + titles.length + ' book(s) deleted on another device ('
          + titles.join(', ') + '), file included; not re-uploaded from here.' : '')
        + (revivedTitles.length ? ' Kept ' + revivedTitles.length
          + ' book(s) you deliberately re-added after a synced deletion ('
          + revivedTitles.join(', ') + '); the deletion was revived in sync and the file was kept.' : '')
        + (editVsDelete.length ? ' An edited copy was kept over a concurrent deletion for '
          + editVsDelete.length + ' record(s) (' + editVsDelete.map(r => r.id).join(', ')
          + '); the deletion did not apply — delete it again if you still want it gone.' : '')
        + (superseded.length ? ' A deletion was superseded by a kept or re-added copy for '
          + superseded.length + ' record(s) (' + superseded.map(r => r.id).join(', ')
          + '); delete it again if you still want it gone.' : '')
        + (supersededNamed.length ? ' A deletion was superseded by a copy kept on another device for '
          + supersededNamed.length + ' record(s) (' + supersededNamed.join(', ')
          + '); the kept copy wins and is being converged in sync — delete the book again if you still want it gone.' : '')
        + (plan.matchedByFingerprint ? ' Matched ' + plan.matchedByFingerprint
          + ' independently imported copy/copies by fingerprint; progress and notes now sync.' : '')
        + (plan.missing ? ' ' + plan.missing + ' synced book(s) are not on this device'
          + ' — metadata kept in sync, file not synced.' : '');
    },
  };
}

// --- AnF Books mounting ---------------------------------------------------
// Library metadata, progress, notes and bookmarks sync; book files do not
// (see the disabled opt-in note in the panel). The host app exposes
// window.ThingsAccountHost only while the library is unlocked.
const ThingsAccountSync = { PBKDF2_ITERATIONS, NAMESPACES, MAX_RECORD_BYTES, bytesToBase64, base64ToBytes, bytesToHex, randomBytes, deriveMasterKey, authProof, recoveryProof, keyIdFor, encryptRecord, decryptRecord, formatRecoveryKey, parseRecoveryKey, wrapMasterKey, unwrapMasterKey, compareVersionVectors, mergeRecords, mergeRecordSets, sameContent, contentKey, normalizeServerUrl, assertServerAllowedInBuild, planServerRoute, ensureOriginConsent, forgetOriginConsent, checkOwnerBinding, nativeBridgeAvailable, nativeFetchFor, runSyncRound, ThingsAccountSyncNative, identityTag, AccountClient, passkeyAvailable, defaultStorage, SyncEngine, makeVerifier, checkVerifier, planBooksApply, makeBooksSource, accountSyncPanel, mergeProgress, sanitiseProgress, stripInvisibleSync };
if (typeof module !== 'undefined') module.exports = ThingsAccountSync;
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.ThingsAccountSync = ThingsAccountSync;
  const mount = () => {
    const main = document.querySelector('#app main') || document.querySelector('main');
    if (!main || document.querySelector('.account-sync-panel')) return;
    const panel = accountSyncPanel({
      namespace: 'books',
      appLabel: 'AnF Books',
      scopeNote: 'Syncs library metadata, reading progress, notes, bookmarks and highlights for each book, plus your shelves.',
      collect: async () => {
        const source = window.ThingsAccountHost && makeBooksSource(window.ThingsAccountHost);
        const snapshot = source && source.snapshot();
        if (!snapshot) throw new Error('Open your library first, then sync.');
        // Absence is not deletion: only the snapshot's explicit
        // deletion intents (books the user removed in this library)
        // tombstone. Remote-only books survive a partial device.
        return snapshot;
      },
      ownerTag: () => {
        const host = window.ThingsAccountHost;
        return host ? makeBooksSource(host).ownerTag() : null;
      },
      apply: async (records, owner, tombstones, context) => {
        const host = window.ThingsAccountHost;
        if (!host) return 'Library is locked, so nothing was applied locally.';
        return makeBooksSource(host).apply(records, owner, tombstones, context);
      },
      extraNote: el => {
        const box = el('div', { class: 'account-sync-files' });
        const toggle = el('input', { type: 'checkbox', disabled: '', 'aria-label': 'Sync book files (not available yet)' });
        box.append(
          el('h3', { text: 'Book files' }),
          el('label', {}, toggle, el('span', {
            text: ' Sync book files per book (opt-in, 25 MB cap per book) — not available this round.',
          })),
          el('p', {
            text: 'Why disabled: file sync needs chunked, resumable encrypted upload so a large book cannot '
              + 'stall or corrupt a sync, and that is not built yet. Nothing is faked: metadata, progress, '
              + 'notes and bookmarks above sync completely; the book files themselves stay on each device '
              + 'until this lands. A book whose metadata arrives without its file is listed as not on this device.',
          }));
        return box;
      },
    });
    // Library lock clears the sync token + master key from memory.
    ThingsAccountSync.lockPanel = () => panel.lockSync();
    const footer = main.querySelector('footer');
    if (footer) main.insertBefore(panel.root, footer); else main.append(panel.root);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
}
})();
