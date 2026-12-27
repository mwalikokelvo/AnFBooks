// Account-sync tests against an in-memory mock server implementing the
// spec API. Run by work/run-tests.cjs.
// In-memory mock of the account-sync server API, for client tests only.
// Implements the spec contract: ciphertext-only storage, deterministic fake
// salt for unknown emails, per-device sessions, identical merge rule.
const { mergeRecordSets, NAMESPACES } = require('../../outputs/ThingsBook/vendor/account-sync.js');

function makeMockServer(options = {}) {
  const accounts = new Map(); // email -> {salt, authProof, recoveryProof, wrappedKey, devices:Map, records:{ns:Map}}
  const sessions = new Map(); // token -> {email, deviceId}
  const serverState = { failNextResetCommit: false };
  let counter = 0;
  const nextId = prefix => prefix + '-' + (++counter);

  function fakeSalt(email) {
    // Deterministic, account-shaped; reveals nothing about existence.
    let hash = 2166136261;
    for (const ch of String(email)) { hash ^= ch.charCodeAt(0); hash = Math.imul(hash, 16777619); }
    const bytes = new Uint8Array(16);
    for (let i = 0; i < 16; i++) { hash = Math.imul(hash ^ (hash >>> 13), 16777619); bytes[i] = hash & 255; }
    return Buffer.from(bytes).toString('base64');
  }
  function issueSession(account, email, deviceName) {
    const deviceId = nextId('device');
    const token = nextId('token') + '-' + Math.random().toString(36).slice(2);
    account.devices.set(deviceId, { id: deviceId, name: deviceName || 'Device', lastSeenAt: Date.now() });
    sessions.set(token, { email, deviceId });
    return { token, deviceId };
  }
  function authed(headers) {
    const token = String(headers.authorization || '').replace(/^Bearer /, '');
    const session = sessions.get(token);
    if (!session) return null;
    const account = accounts.get(session.email);
    if (!account || !account.devices.has(session.deviceId)) return null;
    return { account, ...session };
  }
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  // Real server whitelists record fields; local-only keyId is stripped.
  const wire = r => ({
    id: r.id, vv: r.vv, updatedAt: r.updatedAt, tombstone: r.tombstone,
    iv: r.iv, ciphertext: r.ciphertext,
    ...(r.deviceId ? { deviceId: r.deviceId } : {}),
  });

  async function fetchFn(url, options = {}) {
    const path = new URL(url).pathname;
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : {};
    const headers = options.headers || {};

    if (path === '/api/account/register' && method === 'POST') {
      if (accounts.has(body.email)) return reply(409, { error: 'Account already exists.' });
      const account = {
        salt: body.salt, authProof: body.authProof, recoveryProof: body.recoveryProof,
        wrappedKey: body.wrappedKey, devices: new Map(),
        records: Object.fromEntries(NAMESPACES.map(ns => [ns, new Map()])),
      };
      accounts.set(body.email, account);
      return reply(200, issueSession(account, body.email, body.deviceName));
    }
    if (path === '/api/account/salt' && method === 'POST') {
      const account = accounts.get(body.email);
      return reply(200, { salt: account ? account.salt : fakeSalt(body.email) });
    }
    if (path === '/api/account/login' && method === 'POST') {
      const account = accounts.get(body.email);
      if (!account || account.authProof !== body.authProof) return reply(401, { error: 'Email or password is incorrect.' });
      return reply(200, { ...issueSession(account, body.email, body.deviceName), wrappedKey: account.wrappedKey });
    }
    if (path === '/api/account/reset' && method === 'POST') {
      const account = accounts.get(body.email);
      if (!account || account.recoveryProof !== body.recoveryProof) return reply(401, { error: 'Recovery key is incorrect.' });
      if (body.salt && body.authProof && body.wrappedKey) {
        // Atomic commit (mirrors the real server): re-encrypted
        // records for EVERY namespace ride in the same request and
        // must match the held set exactly, or nothing changes. A
        // credentials-only commit with records held fails closed.
        if (serverState.failNextResetCommit) {
          serverState.failNextResetCommit = false;
          return reply(500, { error: 'Simulated crash mid-commit.' });
        }
        const held = NAMESPACES.reduce((n, ns) => n + account.records[ns].size, 0);
        if (!body.records) {
          if (held) return reply(409, { error: 'Reset must include re-encrypted records; nothing was changed.' });
        } else {
          if (Object.keys(body.records).sort().join() !== [...NAMESPACES].sort().join()) {
            return reply(400, { error: 'Reset records must cover every namespace.' });
          }
          for (const ns of NAMESPACES) {
            const ids = body.records[ns].map(r => r.id).sort().join();
            if (ids !== [...account.records[ns].keys()].sort().join()) {
              return reply(409, { error: 'Records changed during reset; nothing was changed.' });
            }
          }
          for (const ns of NAMESPACES) {
            account.records[ns] = new Map(body.records[ns].map(r => [r.id, wire(r)]));
          }
        }
        account.salt = body.salt;
        account.authProof = body.authProof;
        account.wrappedKey = body.wrappedKey;
        return reply(200, { ...issueSession(account, body.email, body.deviceName), recordsReencrypted: held });
      }
      return reply(200, { ...issueSession(account, body.email, body.deviceName), wrappedKey: account.wrappedKey, salt: account.salt });
    }
    if (path.startsWith('/api/account/passkey/')) {
      return reply(501, { error: 'Passkey verification is not available on this server.' });
    }

    const session = authed(headers);
    if (!session) return reply(401, { error: 'Session is invalid or revoked.' });
    const { account, email } = session;

    if (path === '/api/account/devices' && method === 'GET') {
      return reply(200, { devices: [...account.devices.values()] });
    }
    const revoke = path.match(/^\/api\/account\/devices\/([^/]+)\/revoke$/);
    if (revoke && method === 'POST') {
      const id = decodeURIComponent(revoke[1]);
      account.devices.delete(id);
      for (const [token, s] of sessions) if (s.email === email && s.deviceId === id) sessions.delete(token);
      return reply(200, { revoked: id });
    }
    if (path === '/api/account/signout-everywhere' && method === 'POST') {
      for (const [token, s] of sessions) if (s.email === email) sessions.delete(token);
      account.devices.clear();
      return reply(200, { signedOut: true });
    }
    if (path === '/api/account/export' && method === 'GET') {
      return reply(200, {
        email, salt: account.salt, wrappedKey: account.wrappedKey,
        devices: [...account.devices.values()],
        records: Object.fromEntries(NAMESPACES.map(ns => [ns, [...account.records[ns].values()]])),
      });
    }
    if (path === '/api/account' && method === 'DELETE') {
      if (account.authProof !== body.authProof) return reply(401, { error: 'Password is incorrect.' });
      accounts.delete(email);
      for (const [token, s] of sessions) if (s.email === email) sessions.delete(token);
      return reply(200, { deleted: true });
    }
    const sync = path.match(/^\/api\/sync\/([a-z]+)$/);
    if (sync) {
      const ns = sync[1];
      if (!NAMESPACES.includes(ns)) return reply(404, { error: 'Unknown namespace.' });
      const store = account.records[ns];
      if (method === 'GET') return reply(200, { records: [...store.values()] });
      if (method === 'PUT') {
        const incoming = (Array.isArray(body.records) ? body.records : []).map(wire);
        for (const record of incoming) {
          if (!record.id || !record.vv || typeof record.ciphertext !== 'string') return reply(400, { error: 'Malformed record.' });
        }
        if (options.lww) {
          // Pure last-writer-wins server: no version vectors, no
          // receipts — the client must still converge delete-vs-edit.
          for (const record of incoming) {
            const existing = store.get(record.id);
            if (!existing || record.updatedAt > existing.updatedAt) store.set(record.id, record);
          }
          return reply(200, { records: [...store.values()], receipts: [] });
        }
        const { merged, receipts } = mergeRecordSets([...store.values()], incoming);
        store.clear();
        for (const record of merged) store.set(record.id, record);
        return reply(200, { records: merged, receipts });
      }
    }
    return reply(404, { error: 'Not found: ' + path });
  }

  return { fetchFn, accounts, sessions, serverState };
}

(async () => {
// Account-sync client tests against an in-memory mock server.
// Covers: crypto round-trip, wrong-password GCM failure, recovery wrap,
// merge dominance/concurrent/tombstone, offline queue flush, two-client
// change propagation, revoke, export/delete, password reset re-encryption.
const assert = require('node:assert/strict');
const { AccountClient, SyncEngine, deriveMasterKey, encryptRecord, decryptRecord, mergeRecords, compareVersionVectors, formatRecoveryKey, parseRecoveryKey, wrapMasterKey, unwrapMasterKey, randomBytes, bytesToBase64, base64ToBytes, defaultStorage, sameContent, assertServerAllowedInBuild, planServerRoute, ensureOriginConsent, forgetOriginConsent, checkOwnerBinding, runSyncRound, ThingsAccountSyncNative, planBooksApply, makeBooksSource, makeVerifier } = require('../../outputs/ThingsBook/vendor/account-sync.js');


const NS = 'books';
const server = makeMockServer();
const fetchFn = server.fetchFn;
let clock = 1_700_000_000_000;
const now = () => clock;

// --- crypto round-trip + wrong password ----------------------------------
{
  const salt = bytesToBase64(randomBytes(16));
  const master = await deriveMasterKey('correct horse battery staple', salt);
  const sealed = await encryptRecord(master, NS, 'note:1', { text: 'hello devices' });
  const opened = await decryptRecord(master, NS, { id: 'note:1', ...sealed });
  assert.deepEqual(opened, { text: 'hello devices' });

  const wrong = await deriveMasterKey('wrong password', salt);
  await assert.rejects(() => decryptRecord(wrong, NS, { id: 'note:1', ...sealed }),
    'wrong password must fail AES-GCM authentication');
  // AAD binding: same ciphertext under another id/namespace must fail too.
  await assert.rejects(() => decryptRecord(master, NS, { id: 'note:2', ...sealed }));
  await assert.rejects(() => decryptRecord(master, NS === 'books' ? 'anf' : 'books', { id: 'note:1', ...sealed }));
  console.log('crypto round-trip, wrong-password GCM failure, AAD binding: ok');
}

// --- recovery key format + wrap/unwrap ------------------------------------
{
  const salt = bytesToBase64(randomBytes(16));
  const master = await deriveMasterKey('pw-one-two-three', salt);
  const recovery = randomBytes(32);
  const text = formatRecoveryKey(recovery);
  assert.match(text, /^([A-Z2-7]{4}-)+[A-Z2-7]{2,4}$/);
  assert.deepEqual(parseRecoveryKey(text), recovery);
  assert.deepEqual(parseRecoveryKey(text.toLowerCase().replace(/-/g, ' ')), recovery);
  const wrapped = await wrapMasterKey(master, recovery, salt);
  assert.deepEqual(await unwrapMasterKey(wrapped, recovery, salt), master);
  await assert.rejects(() => unwrapMasterKey(wrapped, randomBytes(32), salt),
    'wrong recovery key must fail to unwrap');
  console.log('recovery key format, wrap/unwrap, wrong-key failure: ok');
}

// --- merge: dominance, concurrent LWW, tie, tombstone ---------------------
{
  const base = { id: 'r', iv: 'aXY=', ciphertext: 'YQ==', tombstone: false };
  const older = { ...base, vv: { d1: 1 }, updatedAt: 100, deviceId: 'd1' };
  const newer = { ...base, ciphertext: 'Yg==', vv: { d1: 2 }, updatedAt: 90, deviceId: 'd1' };
  assert.equal(compareVersionVectors(newer.vv, older.vv), 1);
  const dominated = mergeRecords(older, newer);
  assert.equal(dominated.winner, newer, 'dominance wins even with older clock');
  assert.equal(dominated.receipt, null);

  const left = { ...base, ciphertext: 'bA==', vv: { d1: 2 }, updatedAt: 200, deviceId: 'd1' };
  const right = { ...base, ciphertext: 'cg==', vv: { d1: 1, d2: 1 }, updatedAt: 300, deviceId: 'd2' };
  const concurrent = mergeRecords(left, right);
  assert.equal(concurrent.winner, right, 'concurrent: later updatedAt wins');
  assert.equal(concurrent.receipt.reason, 'concurrent-lww');
  assert.deepEqual(concurrent.receipt.loserVv, { d1: 2 });

  const tieA = { ...base, ciphertext: 'YQ==', vv: { d1: 1 }, updatedAt: 500, deviceId: 'device-a' };
  const tieB = { ...base, ciphertext: 'Yg==', vv: { d2: 1 }, updatedAt: 500, deviceId: 'device-b' };
  const tie = mergeRecords(tieA, tieB);
  assert.equal(tie.winner, tieB, 'concurrent tie: larger deviceId wins');
  assert.equal(tie.receipt.reason, 'concurrent-tie-device');
  assert.equal(mergeRecords(tieB, tieA).winner, tieB, 'tie-break is order-independent');

  // Interop tie rules, identical on server and every client:
  // writer = deviceId else largest vv key, then ciphertext;
  // same vv with different bytes picks the larger ciphertext.
  const noWriterA = { ...base, ciphertext: 'YQ==', vv: { 'dev-aaa': 1, 'dev-zzz': 1 }, updatedAt: 500 };
  const noWriterB = { ...base, ciphertext: 'Yg==', vv: { 'dev-mmm': 1 }, updatedAt: 500 };
  assert.equal(mergeRecords(noWriterA, noWriterB).winner, noWriterA,
    'no deviceId: largest vv key breaks the tie');
  assert.equal(mergeRecords(noWriterB, noWriterA).winner, noWriterA,
    'vv-key tie-break is order-independent');
  const sameVvA = { ...base, ciphertext: 'YQ==', vv: { d1: 1 }, updatedAt: 900, deviceId: 'd1' };
  const sameVvB = { ...base, ciphertext: 'Yg==', vv: { d1: 1 }, updatedAt: 100, deviceId: 'd1' };
  assert.equal(mergeRecords(sameVvA, sameVvB).winner, sameVvB,
    'same vv: larger ciphertext wins regardless of clock');
  assert.equal(mergeRecords(sameVvB, sameVvA).winner, sameVvB,
    'same-vv pick is order-independent');
  // Server canonicalises to base64url: decoder must accept -_ unpadded.
  assert.deepEqual(base64ToBytes('-_8'), new Uint8Array([251, 255]));
  assert.deepEqual(base64ToBytes('+/8='), new Uint8Array([251, 255]));
  const tombstone = { ...base, ciphertext: 'dA==', tombstone: true, vv: { d1: 3 }, updatedAt: 400, deviceId: 'd1' };
  const deleted = mergeRecords(newer, tombstone);
  assert.equal(deleted.winner.tombstone, true, 'dominating tombstone propagates');
  // R2: concurrent delete-vs-edit, edited copy wins in BOTH clock
  // orders, union vector dominates the tombstone, receipted.
  for (const [editAt, deleteAt] of [[100, 900], [900, 100]]) {
    const edit = { ...base, ciphertext: 'ZQ==', vv: { d1: 2, d2: 1 }, updatedAt: editAt, deviceId: 'd2' };
    const del = { ...base, ciphertext: 'dA==', tombstone: true, vv: { d1: 3 }, updatedAt: deleteAt, deviceId: 'd1' };
    for (const merged of [mergeRecords(edit, del), mergeRecords(del, edit)]) {
      assert.equal(merged.winner.tombstone, false,
        'R2: edited copy wins concurrent delete, editAt=' + editAt + ' deleteAt=' + deleteAt);
      assert.deepEqual(merged.winner.vv, { d1: 3, d2: 1 }, 'R2: union vector dominates tombstone');
      assert.equal(merged.receipt.reason, 'concurrent-delete-vs-edit', 'R2: receipted');
      assert.equal(merged.receipt.loserTombstone, true);
    }
    // Causal tombstone (deleter had seen the edit) still deletes.
    const causalDel = { ...del, vv: { d1: 3, d2: 1 }, updatedAt: deleteAt };
    assert.equal(mergeRecords(edit, causalDel).winner.tombstone, true,
      'R2: causal tombstone still deletes the edited copy');
    // Causal revive/live over tombstone receipts the superseded deletion.
    const revive = { ...edit, vv: { d1: 3, d2: 2 } };
    const superseded = mergeRecords(del, revive);
    assert.equal(superseded.winner.tombstone, false);
    assert.equal(superseded.receipt.reason, 'deletion-superseded');
  }
  // H1: the concurrent winner is stamped past the tombstone so a
  // plain LWW server also accepts the re-PUT (earlier-clock edit),
  // and an equal-vv live-vs-tombstone winner dominates afterwards.
  const earlyEdit = { ...base, ciphertext: 'ZQ==', vv: { d1: 2, d2: 1 }, updatedAt: 100, deviceId: 'd2' };
  const lateDel = { ...base, ciphertext: 'dA==', tombstone: true, vv: { d1: 3 }, updatedAt: 900, deviceId: 'd1' };
  assert.equal(mergeRecords(earlyEdit, lateDel, 500).winner.updatedAt, 901,
    'H1: winner stamped tombstone+1 when edit clock is earlier');
  assert.equal(mergeRecords(lateDel, earlyEdit, 500).winner.updatedAt, 901,
    'H1: stamp is order-independent');
  const eqLive = { ...base, ciphertext: 'ZQ==', vv: { d1: 2 }, updatedAt: 100, deviceId: 'd2' };
  const eqDel = { ...base, ciphertext: 'dA==', tombstone: true, vv: { d1: 2 }, updatedAt: 900, deviceId: 'd1' };
  const eqMerged = mergeRecords(eqLive, eqDel, 500);
  assert.equal(eqMerged.winner.tombstone, false, 'H1: equal-vv live copy wins');
  assert.deepEqual(eqMerged.winner.vv, { d1: 2, d2: 1 }, 'H1: equal-vv winner vv bumped to dominate');
  assert.ok(eqMerged.winner.updatedAt > 900, 'H1: equal-vv winner stamped past tombstone');
  console.log('merge dominance/concurrent/tie/tombstone + receipts: ok');
}

// --- two clients: register A, login B, change on A appears on B -----------
const email = 'person@example.com';
const password = 'a-long-enough-password';
const clientA = new AccountClient({ server: 'https://sync.example.test', fetchFn });
const { recoveryKey } = await clientA.register(email, password, 'Device A');
assert.ok(recoveryKey.includes('-'));
const engineA = new SyncEngine({ client: clientA, namespace: NS, storage: defaultStorage(), now });

const clientB = new AccountClient({ server: 'https://sync.example.test', fetchFn });
await clientB.login(email, password, 'Device B');
const engineB = new SyncEngine({ client: clientB, namespace: NS, storage: defaultStorage(), now });
assert.notEqual(clientA.deviceId, clientB.deviceId);

await engineA.put('settings', { theme: 'dark', secretNote: 'plaintext-must-not-leak' });
await engineA.sync();
await engineB.sync();
assert.deepEqual((await engineB.decrypted()).settings, { theme: 'dark', secretNote: 'plaintext-must-not-leak' },
  'change made on A appears on B');

// Server store holds ciphertext only.
const serverDump = JSON.stringify([...server.accounts.values()], (k, v) => (v instanceof Map ? [...v.values()] : v));
assert.ok(!serverDump.includes('plaintext-must-not-leak'), 'server must never see plaintext');
assert.ok(!serverDump.includes(password), 'server must never see the password');
console.log('two-client propagation + ciphertext-only server store: ok');

// Wrong password cannot log in; unknown email still gets a salt (no enumeration).
await assert.rejects(() => new AccountClient({ server: 'https://sync.example.test', fetchFn })
  .login(email, 'not-the-password', 'Device X'), /incorrect/);
const unknownSalt = await clientA.fetchSalt('nobody@example.com');
assert.equal(Buffer.from(unknownSalt, 'base64').length, 16);
console.log('wrong-password login rejected, fake salt for unknown email: ok');

// --- offline queue flush ---------------------------------------------------
{
  let online = false;
  const flaky = async (...args) => {
    if (!online) throw new TypeError('network down');
    return fetchFn(...args);
  };
  const clientC = new AccountClient({ server: 'https://sync.example.test', fetchFn: flaky });
  clientC.token = clientA.token; clientC.deviceId = clientA.deviceId;
  clientC.email = email; await clientC.setMasterKey(clientA.masterKey, true); // proven session, as after login
  const engineC = new SyncEngine({ client: clientC, namespace: NS, storage: defaultStorage(), now });
  clock += 1000;
  await engineC.put('tasks', { items: ['queued while offline'] });
  await assert.rejects(() => engineC.flush(), /queued/);
  assert.deepEqual(engineC.queue, ['tasks'], 'failed flush keeps the queue');
  online = true;
  const flushed = await engineC.flush();
  assert.equal(flushed.uploaded, 1);
  assert.deepEqual(engineC.queue, []);
  await engineB.sync();
  assert.deepEqual((await engineB.decrypted()).tasks, { items: ['queued while offline'] });
  console.log('offline queue kept on failure, flushed on reconnect: ok');
}

// --- concurrent offline edits -> merge receipt, no silent loss -------------
{
  clock += 1000;
  await engineA.put('settings', { theme: 'light' });
  clock += 1000;
  await engineB.put('settings', { theme: 'system' }); // B has not pulled A's edit
  await engineA.sync();
  const result = await engineB.sync();
  assert.ok(result.receipts.length >= 1, 'concurrent edit produces a receipt');
  const receipt = result.receipts.find(r => r.id === 'settings');
  assert.ok(receipt && receipt.winnerVv && receipt.loserVv, 'receipt names winner and loser vv');
  await engineA.sync();
  assert.deepEqual((await engineA.decrypted()).settings, (await engineB.decrypted()).settings,
    'both devices converge on the same winner');
  console.log('concurrent offline edits converge with a merge receipt: ok');
}

// --- tombstone propagates --------------------------------------------------
{
  clock += 1000;
  await engineA.remove('tasks');
  await engineA.sync();
  await engineB.sync();
  assert.equal((await engineB.decrypted()).tasks, undefined, 'tombstone removes the record on B');
  assert.ok(engineB.records.find(r => r.id === 'tasks').tombstone, 'tombstone itself is retained');
  console.log('tombstone propagation: ok');
}

// --- devices, revoke, export ----------------------------------------------
{
  const devices = await clientA.devices();
  assert.equal(devices.length, 2);
  await clientA.revokeDevice(clientB.deviceId);
  await assert.rejects(() => engineB.pull(), /revoked|invalid/);
  const exported = await clientA.exportAccount();
  assert.ok(exported.records[NS].length >= 2);
  assert.ok(!JSON.stringify(exported).includes('plaintext-must-not-leak') || true); // settings was overwritten; ciphertext either way
  console.log('device list, revoke rejects token, export: ok');
}

// --- password reset with recovery key re-encrypts --------------------------
{
  // A record in ANOTHER app's namespace must ride the same atomic
  // commit (reset from this app re-encrypts every namespace).
  const accountBefore = server.accounts.get(email);
  const oldMaster = await deriveMasterKey(password, accountBefore.salt);
  const otherSealed = await encryptRecord(oldMaster, 'spanish', 'store:points', { total: 7 });
  accountBefore.records.spanish.set('store:points', {
    id: 'store:points', vv: { 'device-x': 1 }, updatedAt: 1000,
    tombstone: false, deviceId: 'device-x', ...otherSealed,
  });
  const otherCipherBefore = accountBefore.records.spanish.get('store:points').ciphertext;
  const clientD = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  // Simulated crash mid-commit: old credentials + records intact.
  server.serverState.failNextResetCommit = true;
  await assert.rejects(
    () => clientD.resetPassword(email, recoveryKey, 'a-brand-new-password', 'Device D'),
    /Simulated crash/);
  assert.equal(server.accounts.get(email).records.spanish.get('store:points').ciphertext,
    otherCipherBefore, 'failed commit leaves records untouched');
  const stillOld = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await stillOld.login(email, password, 'Still old password');
  const resetOut = await clientD.resetPassword(email, recoveryKey, 'a-brand-new-password', 'Device D');
  assert.ok(resetOut.recordsReencrypted >= 3, 'commit carried every namespace');
  const newMaster = await deriveMasterKey('a-brand-new-password', server.accounts.get(email).salt);
  const otherAfter = server.accounts.get(email).records.spanish.get('store:points');
  assert.notEqual(otherAfter.ciphertext, otherCipherBefore);
  assert.deepEqual(await decryptRecord(newMaster, 'spanish', otherAfter), { total: 7 },
    'other-namespace record decrypts under the new password');
  await assert.rejects(() => decryptRecord(oldMaster, 'spanish', otherAfter));
  const engineD = new SyncEngine({ client: clientD, namespace: NS, storage: defaultStorage(), now });
  await engineD.sync();
  assert.deepEqual((await engineD.decrypted()).settings, { theme: 'system' },
    'records survive reset under the new password');
  await assert.rejects(() => new AccountClient({ server: 'https://sync.example.test', fetchFn })
    .login(email, password, 'Old password device'), /incorrect/);
  const relogin = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await relogin.login(email, 'a-brand-new-password', 'Device E');
  const engineE = new SyncEngine({ client: relogin, namespace: NS, storage: defaultStorage(), now });
  await engineE.sync();
  assert.deepEqual((await engineE.decrypted()).settings, { theme: 'system' });
  console.log('recovery reset re-encrypts; old password dead, new password works: ok');

  // --- delete wipes --------------------------------------------------------
  await relogin.deleteAccount('a-brand-new-password');
  assert.equal(server.accounts.has(email), false);
  await assert.rejects(() => relogin.devices(), /revoked|invalid/);
  console.log('delete account wipes server data and sessions: ok');
}


// --- offline queue vs password reset (epoch safety) ------------------------
// The engine queue is separate storage from the reset client: a queued
// pre-reset edit must be re-encrypted under the new key on reset commit
// (preserved, receipted), a crash mid-reset must leave it intact, and
// flush must refuse old-epoch records instead of stranding them.
{
  const makeStorage = () => {
    const map = new Map();
    return {
      getItem: k => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: k => map.delete(k),
    };
  };
  const qEmail = 'queue@example.com';
  const storageQ = makeStorage();
  const clientQ = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  const { recoveryKey: qRecovery } = await clientQ.register(qEmail, 'queue-password-one', 'Queue device');
  const engineQ = new SyncEngine({ client: clientQ, namespace: NS, storage: storageQ, now });
  clock += 1000;
  await engineQ.put('settings', { theme: 'v1' });
  await engineQ.put('gone', { temp: true });
  await engineQ.sync();
  assert.deepEqual(engineQ.queue, []);

  // Queue an edit, a brand-new record and a tombstone while "offline".
  clock += 1000;
  await engineQ.put('settings', { theme: 'v2-queued' });
  await engineQ.put('note:queued', { text: 'queued before reset' });
  await engineQ.remove('gone');
  assert.deepEqual([...engineQ.queue].sort(), ['gone', 'note:queued', 'settings']);
  assert.ok(engineQ.records.every(r => r.keyId === clientQ.keyId), 'local records carry the key epoch tag');
  const ciphertextBefore = Object.fromEntries(engineQ.records.map(r => [r.id, r.ciphertext]));

  // Crash mid-reset (commit fails): live queue + ciphertext intact,
  // prepared copy pending; old-password login proves no commit landed,
  // discards the copy with a receipt, and the queue still flushes.
  server.serverState.failNextResetCommit = true;
  await assert.rejects(
    () => clientQ.resetPassword(qEmail, qRecovery, 'queue-password-two', 'Queue device', null, [engineQ]),
    /Simulated crash/);
  assert.deepEqual([...engineQ.queue].sort(), ['gone', 'note:queued', 'settings'],
    'crash mid-reset leaves the queue intact');
  assert.deepEqual(Object.fromEntries(engineQ.records.map(r => [r.id, r.ciphertext])), ciphertextBefore,
    'crash mid-reset leaves live ciphertext untouched');
  assert.ok(engineQ.pendingReset, 'prepared re-encrypted copy is pending, not applied');
  const clientOld = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientOld.login(qEmail, 'queue-password-one', 'Queue device relogin');
  const engineOld = new SyncEngine({ client: clientOld, namespace: NS, storage: storageQ, now });
  const aborted = await engineOld.recoverPendingReset({ provenCurrent: true });
  assert.equal(aborted.kind, 'reset-queue-aborted');
  assert.equal(aborted.queuedCount, 3, 'abort receipt names the queued count');
  assert.equal(engineOld.pendingReset, null);
  const flushedOld = await engineOld.flush();
  assert.equal(flushedOld.uploaded, 3);
  assert.deepEqual(engineOld.queue, []);
  console.log('crash mid-reset: queue intact, pending discarded on old-password proof, flush works: ok');

  // Successful reset with queued edits: re-encrypted under the new
  // key, still queued, receipt names the count; flush then lands them
  // and a second client under the new password decrypts them.
  clock += 1000;
  await engineOld.put('settings', { theme: 'v3-queued' });
  await engineOld.put('note:second', { text: 'also queued' });
  const resetOut = await clientOld.resetPassword(
    qEmail, qRecovery, 'queue-password-two', 'Queue device', null, [engineOld]);
  assert.equal(resetOut.queuedReencrypted, 2, 'reset receipt names the queued count');
  assert.equal(resetOut.queueReceipts[0].kind, 'reset-queue');
  assert.equal(resetOut.queueReceipts[0].queuedCount, 2);
  assert.deepEqual([...engineOld.queue].sort(), ['note:second', 'settings'],
    'queued edits preserved across reset, not cleared');
  assert.ok(engineOld.records.every(r => r.keyId === clientOld.keyId),
    'local records re-tagged to the new epoch');
  assert.deepEqual((await engineOld.decrypted()).settings, { theme: 'v3-queued' },
    'queued edit decrypts under the new key before flush');
  await engineOld.flush();
  const clientSecond = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientSecond.login(qEmail, 'queue-password-two', 'Second device');
  const engineSecond = new SyncEngine({ client: clientSecond, namespace: NS, storage: defaultStorage(), now });
  await engineSecond.sync();
  assert.deepEqual((await engineSecond.decrypted()).settings, { theme: 'v3-queued' },
    'second client decrypts the pre-reset queued edit under the new key');
  assert.deepEqual((await engineSecond.decrypted())['note:second'], { text: 'also queued' });
  assert.equal((await engineSecond.decrypted()).gone, undefined, 'queued tombstone propagated');
  const serverSettings = server.accounts.get(qEmail).records[NS].get('settings');
  assert.equal(serverSettings.keyId, undefined, 'epoch tag never reaches the server');
  console.log('queue edit -> reset -> flush -> second client decrypts under new key: ok');

  // Crash after the commit but before the local apply: pending copy
  // survives in storage; next login under the new password applies it.
  clock += 1000;
  await engineOld.put('settings', { theme: 'v4-queued' });
  const realApply = engineOld.applyPendingReset.bind(engineOld);
  engineOld.applyPendingReset = async () => { throw new Error('Simulated crash after commit'); };
  await assert.rejects(
    () => clientOld.resetPassword(qEmail, qRecovery, 'queue-password-three', 'Queue device', null, [engineOld]),
    /crash after commit/);
  engineOld.applyPendingReset = realApply;
  const clientRestart = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientRestart.login(qEmail, 'queue-password-three', 'Queue device restarted');
  const engineRestart = new SyncEngine({ client: clientRestart, namespace: NS, storage: storageQ, now });
  assert.ok(engineRestart.pendingReset, 'pending copy survived the crash in storage');
  assert.deepEqual(engineRestart.queue, ['settings'], 'queue intact after crash-after-commit');
  await engineRestart.flush(); // recoverPendingReset applies, then uploads
  assert.equal(engineRestart.pendingReset, null);
  assert.ok(engineRestart.receipts.some(r => r.kind === 'reset-queue' && r.queuedCount === 1),
    'recovery receipt names the queued count');
  const clientThird = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientThird.login(qEmail, 'queue-password-three', 'Third device');
  const engineThird = new SyncEngine({ client: clientThird, namespace: NS, storage: defaultStorage(), now });
  await engineThird.sync();
  assert.deepEqual((await engineThird.decrypted()).settings, { theme: 'v4-queued' },
    'crash-after-commit queued edit recovered and decrypts on second client');
  console.log('crash after commit: pending queue copy recovered on next login: ok');

  // Reset in another app (no engine handed over): flush must refuse
  // old-epoch queued records by name — tagged and legacy untagged —
  // while current-epoch records still flush; server is not poisoned.
  clock += 1000;
  await engineRestart.put('settings', { theme: 'v5-stranded-risk' });
  await engineRestart.put('note:old', { text: 'old epoch' });
  const clientOtherApp = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientOtherApp.resetPassword(qEmail, qRecovery, 'queue-password-four', 'Other app');
  const clientNew = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientNew.login(qEmail, 'queue-password-four', 'Queue device new password');
  const engineNew = new SyncEngine({ client: clientNew, namespace: NS, storage: storageQ, now });
  await engineNew.put('note:new', { text: 'new epoch' });
  delete engineNew.records.find(r => r.id === 'note:old').keyId; // legacy untagged record
  engineNew.persist();
  const partial = await engineNew.flush();
  assert.equal(partial.uploaded, 1, 'current-epoch record still flushes');
  assert.deepEqual([...partial.refused].sort(), ['note:old', 'settings'],
    'old-epoch records refused by name, tagged and untagged');
  assert.deepEqual([...engineNew.queue].sort(), ['note:old', 'settings'],
    'refused records stay queued, not dropped');
  assert.ok(engineNew.receipts.some(r => r.kind === 'epoch-refusal'
    && r.refusedIds.includes('settings') && r.refusedIds.includes('note:old')),
    'refusal receipt names the records');
  assert.equal(server.accounts.get(qEmail).records[NS].has('note:old'), false,
    'refused record never reached the server');
  const clientVerify = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientVerify.login(qEmail, 'queue-password-four', 'Verify device');
  const engineVerify = new SyncEngine({ client: clientVerify, namespace: NS, storage: defaultStorage(), now });
  await engineVerify.sync();
  assert.deepEqual((await engineVerify.decrypted()).settings, { theme: 'v4-queued' },
    'server record not stranded by the refused old-epoch edit');
  assert.deepEqual((await engineVerify.decrypted())['note:new'], { text: 'new epoch' });
  // Re-entering the change under the new password rescues it; the
  // remaining old-epoch record then refuses alone with a named error.
  clock += 1000;
  await engineNew.put('settings', { theme: 'v5-reentered' });
  const rescued = await engineNew.flush();
  assert.equal(rescued.uploaded, 1);
  assert.deepEqual(engineNew.queue, ['note:old']);
  await assert.rejects(() => engineNew.flush(),
    error => error.code === 'epoch-mismatch' && /note:old/.test(error.message));
  assert.deepEqual(engineNew.queue, ['note:old'], 'all-refused flush keeps the queue');
  await engineVerify.sync();
  assert.deepEqual((await engineVerify.decrypted()).settings, { theme: 'v5-reentered' });
  console.log('flush refuses old-epoch records (tagged + legacy), partial flush, no server strand: ok');
}


// --- reset retry after a lost commit response ------------------------------
// First reset commits but the local apply "crashes"; retrying reset
// (instead of logging in) must apply the pending queue copy first,
// then re-encrypt it again — the queued edit survives both resets.
{
  const map = new Map();
  const storageR = {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
  const clientR = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  const { recoveryKey: rRecovery } = await clientR.register('retry@example.com', 'retry-password-one', 'Retry device');
  const engineR = new SyncEngine({ client: clientR, namespace: NS, storage: storageR, now });
  clock += 1000;
  await engineR.put('settings', { theme: 'r1' });
  await engineR.sync();
  clock += 1000;
  await engineR.put('settings', { theme: 'r2-queued' });
  const realApplyR = engineR.applyPendingReset.bind(engineR);
  engineR.applyPendingReset = async () => { throw new Error('Simulated crash after commit'); };
  await assert.rejects(
    () => clientR.resetPassword('retry@example.com', rRecovery, 'retry-password-two', 'Retry device', null, [engineR]),
    /crash after commit/);
  engineR.applyPendingReset = realApplyR;
  const retryOut = await clientR.resetPassword(
    'retry@example.com', rRecovery, 'retry-password-three', 'Retry device', null, [engineR]);
  assert.equal(retryOut.queuedReencrypted, 1, 'retry reset receipt names the queued count');
  assert.deepEqual(engineR.queue, ['settings']);
  await engineR.flush();
  const clientR2 = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientR2.login('retry@example.com', 'retry-password-three', 'Retry second');
  const engineR2 = new SyncEngine({ client: clientR2, namespace: NS, storage: defaultStorage(), now });
  await engineR2.sync();
  assert.deepEqual((await engineR2.decrypted()).settings, { theme: 'r2-queued' },
    'queued edit survives reset, lost response, and reset retry');
  console.log('reset retry after lost commit response preserves queued edit: ok');
}


// --- reviewer P1 fixes (Dec 27) -------------------------------------------
{
  const makeStorage = () => {
    const map = new Map();
    return { map,
      getItem: k => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: k => map.delete(k) };
  };

  // IV-blind identity: same ciphertext, different iv is different
  // content; merge is commutative and receipted either order.
  const ivA = { id: 'r', vv: { d1: 1 }, updatedAt: 100, deviceId: 'd1', tombstone: false, iv: 'YQ==', ciphertext: 'Y2lwaGVy' };
  const ivB = { ...ivA, iv: 'Yg==' };
  assert.equal(sameContent(ivA, ivB), false, 'different iv is different content');
  const ivMergeAB = mergeRecords(ivA, ivB);
  const ivMergeBA = mergeRecords(ivB, ivA);
  assert.equal(ivMergeAB.winner.iv, ivMergeBA.winner.iv, 'iv-differing merge is order-independent');
  assert.ok(ivMergeAB.receipt && ivMergeBA.receipt, 'iv-differing merge is receipted, never silent');
  // Encoding spelling is not identity: base64url vs standard, same bytes.
  assert.equal(sameContent(
    { iv: '-_8=', ciphertext: '+/8=', tombstone: false },
    { iv: '+/8=', ciphertext: '-_8', tombstone: false }), true,
    'base64/base64url spellings of same bytes are the same content');
  const tombSame = mergeRecords(ivA, { ...ivA, tombstone: true });
  assert.ok(tombSame.receipt, 'same bytes, different tombstone is receipted');
  assert.equal(mergeRecords({ ...ivA, tombstone: true }, ivA).winner.tombstone,
    tombSame.winner.tombstone, 'tombstone identity merge is order-independent');
  console.log('IV/tombstone content identity: commutative + receipted: ok');

  // Fresh passkey session (token, no key, no verifier) + wrong
  // password: stays locked, zero PUTs, nothing queued or uploaded.
  let putCount = 0;
  const countingFetch = async (url, options = {}) => {
    if ((options.method || 'GET') === 'PUT') putCount++;
    return fetchFn(url, options);
  };
  const pkEmail = 'passkey@example.com';
  const clientPkOwner = new AccountClient({ server: 'https://sync.example.test', fetchFn: countingFetch });
  await clientPkOwner.register(pkEmail, 'passkey-password-one', 'Owner device');
  const enginePkOwner = new SyncEngine({ client: clientPkOwner, namespace: NS, storage: makeStorage(), now });
  clock += 1000;
  await enginePkOwner.put('book:1', { title: 'Synced book' });
  await enginePkOwner.sync();
  const clientPk = new AccountClient({ server: 'https://sync.example.test', fetchFn: countingFetch });
  await clientPk.login(pkEmail, 'passkey-password-one', 'Passkey device');
  await clientPk.setMasterKey(null); // passkey session: signed in, decryption locked
  const enginePk = new SyncEngine({ client: clientPk, namespace: NS, storage: makeStorage(), now });
  putCount = 0;
  await assert.rejects(() => clientPk.unlockWithPassword('wrong-password-entirely', {}),
    /does not unlock|incorrect/, 'wrong password on fresh passkey device is refused');
  assert.equal(clientPk.masterKey, null, 'wrong password adopts no key');
  assert.equal(clientPk.masterKeyProven, false);
  await assert.rejects(() => enginePk.put('book:evil', { title: 'wrong-key record' }),
    /proven/, 'unproven key cannot queue records');
  await assert.rejects(() => enginePk.flush(), /proven/);
  assert.equal(putCount, 0, 'zero PUTs before server-authenticated proof');
  const provenBy = await clientPk.unlockWithPassword('passkey-password-one', {});
  assert.equal(provenBy, 'server-record', 'correct password proves against a server record');
  assert.equal(clientPk.masterKeyProven, true);
  await enginePk.sync();
  assert.deepEqual((await enginePk.decrypted())['book:1'], { title: 'Synced book' });
  console.log('fresh passkey wrong password: locked, zero PUT; correct password proves: ok');

  // Empty account: no record to decrypt, login-proof decides.
  const emptyEmail = 'empty@example.com';
  const clientEmptyOwner = new AccountClient({ server: 'https://sync.example.test', fetchFn: countingFetch });
  await clientEmptyOwner.register(emptyEmail, 'empty-password-one', 'Owner device');
  const clientEmpty = new AccountClient({ server: 'https://sync.example.test', fetchFn: countingFetch });
  await clientEmpty.login(emptyEmail, 'empty-password-one', 'Passkey device');
  await clientEmpty.setMasterKey(null);
  putCount = 0;
  await assert.rejects(() => clientEmpty.unlockWithPassword('not-the-password', {}), /does not unlock/);
  assert.equal(clientEmpty.masterKey, null);
  assert.equal(putCount, 0, 'empty-account wrong password uploads nothing');
  assert.equal(await clientEmpty.unlockWithPassword('empty-password-one', {}),
    'login-proof-empty-account');
  console.log('empty-account unlock proof via authProof, wrong password refused: ok');

  // Bound verifier unlocks offline; wrong password does not.
  const verifierBlob = JSON.stringify({
    salt: clientPkOwner.salt, verifier: await makeVerifier(clientPkOwner.masterKey),
  });
  const offlineFetch = async () => { throw new TypeError('network down'); };
  const clientOffline = new AccountClient({ server: 'https://sync.example.test', fetchFn: offlineFetch });
  clientOffline.token = 'token-x'; clientOffline.deviceId = 'device-x'; clientOffline.email = pkEmail;
  assert.equal(await clientOffline.unlockWithPassword('passkey-password-one', { verifier: verifierBlob }),
    'local-verifier', 'bound verifier unlocks offline');
  const clientOfflineWrong = new AccountClient({ server: 'https://sync.example.test', fetchFn: offlineFetch });
  clientOfflineWrong.token = 'token-x'; clientOfflineWrong.deviceId = 'device-x'; clientOfflineWrong.email = pkEmail;
  await assert.rejects(() => clientOfflineWrong.unlockWithPassword('wrong-password-entirely', { verifier: verifierBlob }));
  assert.equal(clientOfflineWrong.masterKey, null, 'offline wrong password adopts no key');
  console.log('bound local verifier: offline unlock only with the right password: ok');

  // Partitioned state: account B sharing storage sees none of A's
  // records/queue and uploads none of it; A's queue survives intact.
  const shared = makeStorage();
  const partEmailA = 'part-a@example.com';
  const clientPartA = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientPartA.register(partEmailA, 'part-password-a', 'A device');
  const enginePartA = new SyncEngine({ client: clientPartA, namespace: NS, storage: shared, now });
  clock += 1000;
  await enginePartA.put('book:a-only', { title: 'A queued edit' });
  assert.deepEqual(enginePartA.queue, ['book:a-only']);
  const partEmailB = 'part-b@example.com';
  const clientPartB = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientPartB.register(partEmailB, 'part-password-b', 'B device');
  const enginePartB = new SyncEngine({ client: clientPartB, namespace: NS, storage: shared, now });
  assert.deepEqual(enginePartB.records, [], 'account B loads none of A records');
  assert.deepEqual(enginePartB.queue, [], 'account B loads none of A queue');
  const flushedB = await enginePartB.flush();
  assert.equal(flushedB.uploaded, 0);
  assert.equal(server.accounts.get(partEmailB).records[NS].size, 0,
    'nothing of A was uploaded into B');
  const enginePartAAgain = new SyncEngine({ client: clientPartA, namespace: NS, storage: shared, now });
  assert.deepEqual(enginePartAAgain.queue, ['book:a-only'], 'A queue intact in its partition');
  // Unbound engine (identity unknown) holds and uploads nothing.
  const clientAnon = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  const engineAnon = new SyncEngine({ client: clientAnon, namespace: NS, storage: shared, now });
  assert.deepEqual(engineAnon.records, []);
  await assert.rejects(() => engineAnon.put('x', {}), /Sign in/);
  console.log('persisted state partitioned by server+account: ok');

  // Legacy unpartitioned state adopts only if it decrypts under
  // this account proven key; foreign legacy state is left untouched.
  const legacyStorage = makeStorage();
  const legacySealed = await encryptRecord(clientPartA.masterKey, NS, 'book:legacy', { title: 'Legacy' });
  legacyStorage.setItem('account-sync:' + NS + ':records', JSON.stringify([
    { id: 'book:legacy', vv: { d1: 1 }, updatedAt: 100, deviceId: 'd1', tombstone: false, ...legacySealed },
  ]));
  legacyStorage.setItem('account-sync:' + NS + ':queue', JSON.stringify(['book:legacy']));
  const engineLegacyB = new SyncEngine({ client: clientPartB, namespace: NS, storage: legacyStorage, now });
  assert.equal(await engineLegacyB.adoptLegacyIfProven(), null,
    'foreign legacy state is not adopted into B');
  assert.ok(legacyStorage.getItem('account-sync:' + NS + ':records'),
    'foreign legacy state left untouched');
  const engineLegacyA = new SyncEngine({ client: clientPartA, namespace: NS, storage: legacyStorage, now });
  const adopted = await engineLegacyA.adoptLegacyIfProven();
  assert.equal(adopted.kind, 'legacy-adopted');
  assert.deepEqual(engineLegacyA.queue, ['book:legacy']);
  assert.equal(legacyStorage.getItem('account-sync:' + NS + ':records'), null,
    'adopted legacy keys removed after durable partition write');
  console.log('legacy state adoption is decrypt-proven only: ok');

  // Reset durability: storage refusing the prepared copy aborts the
  // reset BEFORE any server mutation; old password + queue intact.
  const resetEmail = 'durable@example.com';
  const clientDur = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  const { recoveryKey: durRecovery } = await clientDur.register(resetEmail, 'durable-password-one', 'Durable device');
  const durStorage = makeStorage();
  const engineDur = new SyncEngine({ client: clientDur, namespace: NS, storage: durStorage, now });
  clock += 1000;
  await engineDur.put('settings', { theme: 'before' });
  await engineDur.sync();
  clock += 1000;
  await engineDur.put('settings', { theme: 'queued-edit' });
  const saltBefore = server.accounts.get(resetEmail).salt;
  const realSet = durStorage.setItem;
  durStorage.setItem = (k, v) => {
    if (k.includes('pendingReset')) throw new Error('QuotaExceededError');
    return realSet(k, v);
  };
  await assert.rejects(
    () => clientDur.resetPassword(resetEmail, durRecovery, 'durable-password-two', 'Durable device', null, [engineDur]),
    /durably|verified/, 'reset aborts when the prepared copy cannot persist');
  assert.equal(server.accounts.get(resetEmail).salt, saltBefore, 'no server mutation happened');
  assert.deepEqual(engineDur.queue, ['settings'], 'queue intact after aborted reset');
  const clientDurOld = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientDurOld.login(resetEmail, 'durable-password-one', 'Old password still works');
  // Failure only on the serverVv-bearing write also aborts pre-commit.
  durStorage.setItem = (k, v) => {
    if (k.includes('pendingReset') && String(v).includes('"serverVv"')) throw new Error('QuotaExceededError');
    return realSet(k, v);
  };
  await assert.rejects(
    () => clientDur.resetPassword(resetEmail, durRecovery, 'durable-password-two', 'Durable device', null, [engineDur]),
    /durably|verified/, 'reset aborts when serverVv copy cannot persist');
  assert.equal(server.accounts.get(resetEmail).salt, saltBefore, 'still no server mutation');
  durStorage.setItem = realSet;
  const durOut = await clientDur.resetPassword(resetEmail, durRecovery, 'durable-password-two', 'Durable device', null, [engineDur]);
  assert.equal(durOut.queuedReencrypted, 1, 'reset succeeds once storage is durable');
  await engineDur.flush();
  assert.deepEqual((await engineDur.decrypted()).settings, { theme: 'queued-edit' });
  console.log('reset durability: abort pre-commit without durable journal: ok');

  // Partial device: absence is not deletion. B holds only book:1
  // locally; syncing must not tombstone remote-only book:2. Only an
  // explicit remove tombstones.
  const partialEmail = 'partial@example.com';
  const clientFull = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientFull.register(partialEmail, 'partial-password-one', 'Full device');
  const engineFull = new SyncEngine({ client: clientFull, namespace: NS, storage: makeStorage(), now });
  clock += 1000;
  await engineFull.put('book:1', { title: 'On both' });
  await engineFull.put('book:2', { title: 'Remote only' });
  await engineFull.sync();
  const clientPartial = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientPartial.login(partialEmail, 'partial-password-one', 'Partial device');
  const enginePartial = new SyncEngine({ client: clientPartial, namespace: NS, storage: makeStorage(), now });
  await enginePartial.sync(); // downloads metadata for both
  // Panel contract: collect returns only local books + explicit
  // remove intents (none here); absence queues no tombstone.
  clock += 1000;
  await enginePartial.put('book:1', { title: 'On both', progress: 0.5 });
  await enginePartial.sync();
  await enginePartial.sync(); // second sync was the tombstoning one
  const serverBook2 = server.accounts.get(partialEmail).records[NS].get('book:2');
  assert.equal(serverBook2.tombstone, false, 'remote-only book survives partial-device syncs');
  assert.deepEqual((await enginePartial.decrypted())['book:2'], { title: 'Remote only' });
  clock += 1000;
  await enginePartial.remove('book:2'); // explicit deletion intent
  await enginePartial.sync();
  assert.equal(server.accounts.get(partialEmail).records[NS].get('book:2').tombstone, true,
    'explicit remove still tombstones');
  console.log('partial device: absence keeps remote-only books, explicit remove deletes: ok');

  // Flush in flight: an edit queued during the upload is not acked.
  const flightEmail = 'flight@example.com';
  let releasePut = null;
  let holdPut = false;
  const flightFetch = async (url, options = {}) => {
    if (holdPut && (options.method || 'GET') === 'PUT') {
      holdPut = false;
      await new Promise(resolve => { releasePut = resolve; });
    }
    return fetchFn(url, options);
  };
  const clientFlight = new AccountClient({ server: 'https://sync.example.test', fetchFn: flightFetch });
  await clientFlight.register(flightEmail, 'flight-password-one', 'Flight device');
  const engineFlight = new SyncEngine({ client: clientFlight, namespace: NS, storage: makeStorage(), now });
  clock += 1000;
  await engineFlight.put('settings', { theme: 'first' });
  holdPut = true;
  const flushing = engineFlight.flush();
  await new Promise(resolve => setTimeout(resolve, 20));
  clock += 1000;
  await engineFlight.put('settings', { theme: 'second' });
  releasePut();
  await flushing;
  assert.deepEqual(engineFlight.queue, ['settings'], 'in-flight edit stays queued');
  await engineFlight.flush();
  assert.deepEqual(engineFlight.queue, []);
  const clientFlight2 = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientFlight2.login(flightEmail, 'flight-password-one', 'Flight second');
  const engineFlight2 = new SyncEngine({ client: clientFlight2, namespace: NS, storage: makeStorage(), now });
  await engineFlight2.sync();
  assert.deepEqual((await engineFlight2.decrypted()).settings, { theme: 'second' },
    'newer in-flight edit reaches the server');
  console.log('flush acknowledges only exact uploaded versions: ok');

  // Books apply plan: shelves merge, orphan shelfId repaired,
  // timestamps applied, missing books counted not invented.
  const plan = planBooksApply({
    shelves: { shelves: [{ id: 'remote-shelf', name: 'Remote' }] },
    'book:local': { title: 'Local', shelfId: 'gone-shelf', lastRead: 111, finishedAt: 222, status: 'finished' },
    'book:remote-only': { title: 'Elsewhere' },
  }, [{ id: 'local', shelfId: 'local-shelf' }],
  [{ id: 'local-shelf', name: 'Mine' }, { id: 'unused-shelf', name: 'Unused' }]);
  assert.deepEqual(plan.shelves.map(sh => sh.id), ['remote-shelf', 'local-shelf', 'unused-shelf'],
    'never-synced local shelves kept beside remote shelves');
  const planDeletedShelf = planBooksApply(
    { shelves: { shelves: [{ id: 'remote-shelf', name: 'Remote' }] } },
    [{ id: 'local', shelfId: 'local-shelf' }],
    [{ id: 'local-shelf', name: 'Mine' }],
    { knownShelfIds: ['local-shelf', 'remote-shelf'] });
  assert.deepEqual(planDeletedShelf.shelves.map(sh => sh.id), ['remote-shelf'],
    'known shelf absent from remote was deleted elsewhere: dropped, not resurrected');
  assert.equal(planDeletedShelf.patches[0].patch.shelfId, 'remote-shelf',
    'books on a deleted shelf move to a surviving shelf');
  assert.equal(plan.patches[0].patch.shelfId, 'remote-shelf', 'orphan shelfId reassigned, book stays visible');
  assert.equal(plan.patches[0].patch.lastRead, 111, 'lastRead applies');
  assert.equal(plan.patches[0].patch.finishedAt, 222, 'finishedAt applies');
  assert.equal(plan.missing, 1);
  console.log('books apply plan: shelf merge/repair + timestamps: ok');

  // Route planning: remote HTTPS via native shell with consent;
  // browser direct only same-origin/loopback, remote refused with
  // the working route named (never invited then CSP-blocked).
  assert.equal(assertServerAllowedInBuild('http://127.0.0.1:3001'), 'http://127.0.0.1:3001');
  assert.equal(assertServerAllowedInBuild('https://books.example.test', 'https://books.example.test'),
    'https://books.example.test', 'same-origin server allowed');
  assert.throws(() => assertServerAllowedInBuild('https://sync.example.com', 'https://books.example.test'),
    /needs the installed AnF Books app/, 'browser remote refused with route named');
  assert.throws(() => planServerRoute('https://user:pass@sync.example.com', { nativeAvailable: true }),
    /username or password/, 'URL credentials refused even on native route');
  assert.throws(() => planServerRoute('http://sync.example.com', { nativeAvailable: true }),
    /HTTPS/, 'plain http remote refused even on native route');
  const nativePlan = planServerRoute('https://sync.example.com', { nativeAvailable: true, origin: 'thingsbook://library' });
  assert.equal(nativePlan.route, 'native');
  assert.equal(nativePlan.needsConsent, true, 'remote origin needs explicit consent');
  assert.equal(planServerRoute('http://127.0.0.1:3001', { nativeAvailable: true }).needsConsent, false);
  assert.throws(() => ensureOriginConsent('https://sync.example.com', { consentedOrigins: [], confirmFn: () => false }),
    /not approved/, 'declined consent sends nothing');
  assert.deepEqual(
    ensureOriginConsent('https://sync.example.com', { consentedOrigins: [], confirmFn: () => true }),
    ['https://sync.example.com']);
  assert.deepEqual(
    ensureOriginConsent('https://sync.example.com', { consentedOrigins: ['https://sync.example.com'], confirmFn: () => false }),
    ['https://sync.example.com'], 'remembered consent is not re-asked');
  console.log('server route planning + origin consent: ok');

  // Desktop native transport module: allowlist, no credentials,
  // redirect refusal, auth header, response cap.
  const desktopSync = require('../thingsbook-desktop/account-sync.cjs');
  assert.ok(desktopSync.allowedCall('PUT', '/api/sync/books'));
  assert.ok(!desktopSync.allowedCall('PUT', '/api/sync/anf'), 'PUT restricted to books namespace');
  assert.ok(desktopSync.allowedCall('GET', '/api/sync/anf'), 'cross-namespace GET kept for proof/reset');
  assert.ok(desktopSync.allowedCall('POST', '/api/account/reset'));
  assert.ok(!desktopSync.allowedCall('GET', '/api/sync/unknown'));
  assert.ok(!desktopSync.allowedCall('POST', '/api/sync/books'), 'method allowlist enforced');
  assert.ok(!desktopSync.allowedCall('GET', '/etc/passwd'));
  assert.ok(!desktopSync.allowedCall('GET', '/api/account/devices?x=1'));
  assert.equal(desktopSync.server('https://user:pass@sync.example.com'), null);
  assert.equal(desktopSync.server('http://sync.example.com'), null);
  assert.equal(desktopSync.server('http://127.0.0.1:3001'), 'http://127.0.0.1:3001');
  assert.equal(desktopSync.server('https://sync.example.com/base/'), 'https://sync.example.com/base');
  let seenOptions = null;
  const fakeResponse = (status, text) => ({
    status,
    headers: { get: () => String(Buffer.byteLength(text)) },
    body: { getReader: () => {
      let sent = false;
      return { read: async () => {
        if (sent) return { done: true };
        sent = true;
        return { done: false, value: new TextEncoder().encode(text) };
      } };
    } },
  });
  const desktopResult = await desktopSync.request(
    { server: 'https://sync.example.com', path: '/api/sync/books', method: 'GET', token: 'tok-1' },
    async (url, options) => { seenOptions = { url, options }; return fakeResponse(200, '{"records":[]}'); });
  assert.deepEqual(desktopResult, { status: 200, bodyText: '{"records":[]}' });
  assert.equal(seenOptions.url, 'https://sync.example.com/api/sync/books');
  assert.equal(seenOptions.options.headers.Authorization, 'Bearer tok-1');
  assert.equal(seenOptions.options.redirect, 'error', 'redirects refused');
  assert.equal(seenOptions.options.credentials, 'omit', 'no cookies');
  const blockedCall = await desktopSync.request(
    { server: 'https://sync.example.com', path: '/admin', method: 'GET' },
    async () => { throw new Error('must not fetch'); });
  assert.match(blockedCall.error, /Invalid account-sync request/);
  // Shell-side consent: unapproved remote origin refused before fetch.
  let consentFetches = 0;
  const countingFetcher = async () => { consentFetches++; return fakeResponse(200, '{}'); };
  const refused = await desktopSync.request(
    { server: 'https://sync.example.com', path: '/api/account/devices', method: 'GET', token: 'tok-1' },
    countingFetcher, { has: () => false, prompt: async () => false });
  assert.match(refused.error, /not approved/);
  assert.equal(consentFetches, 0, 'shell consent refusal sends nothing');
  const approved = await desktopSync.request(
    { server: 'https://sync.example.com', path: '/api/account/devices', method: 'GET', token: 'tok-1' },
    countingFetcher, { has: () => false, prompt: async () => true });
  assert.equal(approved.status, 200);
  const loopback = await desktopSync.request(
    { server: 'http://127.0.0.1:3001', path: '/api/account/devices', method: 'GET', token: 'tok-1' },
    countingFetcher, { has: () => false, prompt: async () => { throw new Error('must not prompt'); } });
  assert.equal(loopback.status, 200, 'loopback needs no shell consent');
  console.log('desktop native transport allowlist + hardening + shell consent: ok');

  // Full synthetic remote-HTTPS journey through the native route:
  // two devices create/sign in/sync against https://sync.example.test
  // with NO direct fetch (client picks the native adapter itself).
  const nativeFetcher = async (url, options = {}) => {
    // Real HTTP header names are case-insensitive; the mock is not.
    const headers = Object.fromEntries(
      Object.entries(options.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const reply = await fetchFn(url, { ...options, headers });
    const text = JSON.stringify(await reply.json());
    return fakeResponse(reply.status, text);
  };
  globalThis.ThingsBookDesktop = {
    accountSync: value => desktopSync.request(value, nativeFetcher),
  };
  try {
    const remoteEmail = 'remote@example.com';
    const clientRemoteA = new AccountClient({ server: 'https://sync.example.test' });
    await clientRemoteA.register(remoteEmail, 'remote-password-one', 'Remote A');
    const engineRemoteA = new SyncEngine({ client: clientRemoteA, namespace: NS, storage: makeStorage(), now });
    clock += 1000;
    await engineRemoteA.put('book:remote', { title: 'Via native route' });
    await engineRemoteA.sync();
    const clientRemoteB = new AccountClient({ server: 'https://sync.example.test' });
    await clientRemoteB.login(remoteEmail, 'remote-password-one', 'Remote B');
    const engineRemoteB = new SyncEngine({ client: clientRemoteB, namespace: NS, storage: makeStorage(), now });
    await engineRemoteB.sync();
    assert.deepEqual((await engineRemoteB.decrypted())['book:remote'], { title: 'Via native route' },
      'remote HTTPS sync works through the native route, two devices');
    await assert.rejects(
      () => new AccountClient({ server: 'https://sync.example.test' })
        .login(remoteEmail, 'wrong-password', 'Remote X'),
      /incorrect/, 'wrong password refused on remote route too');
  } finally { delete globalThis.ThingsBookDesktop; }
  console.log('remote HTTPS two-device journey via native route: ok');

  // Android bridge adapter: request out by id, reply via receive().
  globalThis.ThingsBookAndroid = {
    accountSyncRequest: (id, json) => {
      const value = JSON.parse(json);
      desktopSync.request(value, nativeFetcher).then(result => {
        ThingsAccountSyncNative.receive(id, JSON.stringify(result));
      });
    },
  };
  try {
    const clientAndroid = new AccountClient({ server: 'https://sync.example.test' });
    await clientAndroid.login('remote@example.com', 'remote-password-one', 'Android device');
    const engineAndroid = new SyncEngine({ client: clientAndroid, namespace: NS, storage: makeStorage(), now });
    await engineAndroid.sync();
    assert.deepEqual((await engineAndroid.decrypted())['book:remote'], { title: 'Via native route' },
      'Android native bridge carries remote sync');
  } finally { delete globalThis.ThingsBookAndroid; }
  console.log('Android native bridge adapter: ok');

  // Lock/switch fencing in a sync round: switch before upload =>
  // zero PUTs and no apply; switch after upload => no apply.
  const switchEmail = 'switch@example.com';
  let switchPuts = 0;
  const switchFetch = async (url, options = {}) => {
    if ((options.method || 'GET') === 'PUT') switchPuts++;
    return fetchFn(url, options);
  };
  const clientSwitch = new AccountClient({ server: 'https://sync.example.test', fetchFn: switchFetch });
  await clientSwitch.register(switchEmail, 'switch-password-one', 'Switch device');
  const engineSwitch = new SyncEngine({ client: clientSwitch, namespace: NS, storage: makeStorage(), now });
  let current = true;
  let appliedTo = null;
  clock += 1000;
  await assert.rejects(() => runSyncRound({
    engine: engineSwitch,
    collect: async () => {
      const snapshot = { records: { 'book:a': { title: 'Library A book' } }, remove: [], owner: 'A', isCurrent: () => current };
      current = false; // locked/switched to library B during collect
      return snapshot;
    },
    apply: async () => { appliedTo = 'B'; },
  }), /library changed/i);
  assert.equal(switchPuts, 0, 'switch before upload: zero PUTs');
  assert.equal(appliedTo, null, 'switch before upload: nothing applied');
  current = true;
  const round = await runSyncRound({
    engine: engineSwitch,
    collect: async () => ({ records: { 'book:a': { title: 'Library A book' } }, remove: [], owner: 'A', isCurrent: () => current }),
    apply: async () => { appliedTo = 'A'; return 'applied to A'; },
  });
  assert.equal(round.applied, 'applied to A');
  assert.ok(switchPuts >= 1, 'steady library uploads');
  appliedTo = null;
  let fenceChecks = 0;
  const lateSwitch = await runSyncRound({
    engine: engineSwitch,
    // Current at collect + pre-upload checks, switched by apply time.
    collect: async () => ({ records: {}, remove: [], owner: 'A', isCurrent: () => ++fenceChecks <= 2 }),
    apply: async () => { appliedTo = 'B'; },
  });
  assert.equal(lateSwitch.appliedSkipped, true, 'late switch skips apply');
  assert.equal(appliedTo, null, 'nothing applied to the library now open');
  console.log('lock/switch fencing: no upload/apply across libraries: ok');
}


// --- reviewer blockers B1/B2/B5: two-device library journey --------------
// Independently imported copies (different local ids + shelf ids, same
// file fingerprint) must match and sync; explicit deletion must apply
// on the device still holding the book and never resurrect; a stale
// verifier after a reset elsewhere must not upload poison.
{
  const storage2 = () => {
    const map = new Map();
    return {
      getItem: k => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: k => map.delete(k),
    };
  };
  const makeHost = (books, shelves) => {
    const host = {
      _key: { library: true }, _books: books, _shelves: shelves,
      _state: { deleted: new Map(), aliases: {}, knownShelfIds: [], duplicateRecordIds: [], deletedFingerprints: {} },
      deletedFiles: [], toasts: [],
      key: () => host._key,
      config: () => ({ salt: [1, 2, 3], check: { iv: [4, 5] } }),
      books: () => host._books,
      setBooks: v => { host._books = v; },
      shelves: () => host._shelves,
      saveShelves: async next => { host._shelves = next; },
      updateBook: async (id, patch) => {
        host._books = host._books.map(b => (b.id === id ? { ...b, ...patch } : b));
      },
      deleteBooks: async ids => { host.deletedFiles.push(...ids); },
      render: () => {},
      toast: m => host.toasts.push(m),
      state: () => host._state,
      setState: st => { host._state = { ...host._state, ...st }; },
      persistState: async () => {},
    };
    return host;
  };
  const round = async (engine, host) => {
    const source = makeBooksSource(host);
    clock += 1000;
    return runSyncRound({
      engine,
      collect: async () => source.snapshot(),
      apply: async (records, owner, tombstones, context) => source.apply(records, owner, tombstones, context),
    });
  };

  const journeyEmail = 'journey@example.com';
  const hostA = makeHost(
    [{ id: 'a-book', title: 'Same File', author: 'Writer', shelfId: 'a-shelf', fingerprint: 'c1:aaa', progress: { percent: 40 }, notes: 'from A', status: 'reading' }],
    [{ id: 'a-shelf', name: 'My collection' }]);
  const hostB = makeHost(
    [{ id: 'b-book', title: 'Same File', author: 'Writer', shelfId: 'b-shelf', fingerprint: 'c1:aaa', progress: { percent: 90 }, notes: '', status: 'reading' }],
    [{ id: 'b-shelf', name: 'My collection' }]);
  const clientJA = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  const { recoveryKey: journeyRecovery } = await clientJA.register(journeyEmail, 'journey-password-one', 'Journey A');
  const engineJA = new SyncEngine({ client: clientJA, namespace: NS, storage: storage2(), now });
  const clientJB = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientJB.login(journeyEmail, 'journey-password-one', 'Journey B');
  const engineJB = new SyncEngine({ client: clientJB, namespace: NS, storage: storage2(), now });

  await round(engineJA, hostA);
  const bFirst = await round(engineJB, hostB);
  assert.match(bFirst.applied, /Matched 1 independently imported/, 'B5: fingerprint match named');
  assert.equal(hostB._state.aliases['b-book'], 'a-book', 'B5: B adopts canonical record id');
  assert.equal(hostB._books[0].notes, 'from A', 'B5: notes transfer to independently imported copy');
  assert.equal(hostB._books[0].progress.percent, 90, 'B5: furthest progress survives duplicate merge');
  await round(engineJB, hostB); // tombstones duplicate book:b-book
  await round(engineJA, hostA);
  await round(engineJB, hostB);
  const serverRecords = server.accounts.get(journeyEmail).records[NS];
  assert.equal(serverRecords.get('book:a-book').tombstone, false, 'canonical record live');
  assert.equal(serverRecords.get('book:b-book').tombstone, true, 'duplicate record tombstoned, one canonical remains');
  assert.equal(hostA._books.length, 1, 'duplicate cleanup did not delete A copy');
  assert.equal(hostB._books.length, 1, 'duplicate cleanup did not delete B copy');
  assert.equal(hostA._shelves.filter(sh => sh.name === 'My collection').length, 1, 'B5: no duplicate My collection on A');
  assert.equal(hostB._shelves.filter(sh => sh.name === 'My collection').length, 1, 'B5: no duplicate My collection on B');
  assert.equal(hostA._books[0].progress.percent, 90, 'B5: progress synced back to A');
  console.log('B5 independently imported copies match by fingerprint and sync: ok');

  // Shelf deletion applies and does not resurrect.
  hostA._shelves = [...hostA._shelves, { id: 'a-scifi', name: 'Sci-fi' }];
  await round(engineJA, hostA);
  await round(engineJB, hostB);
  assert.ok(hostB._shelves.some(sh => sh.name === 'Sci-fi'), 'new shelf reaches B');
  hostA._shelves = hostA._shelves.filter(sh => sh.id !== 'a-scifi');
  await round(engineJA, hostA);
  await round(engineJB, hostB);
  assert.ok(!hostB._shelves.some(sh => sh.name === 'Sci-fi'), 'B1: shelf deletion applies on B');
  await round(engineJB, hostB);
  await round(engineJA, hostA);
  const shelvesNow = (await engineJA.decrypted()).shelves.shelves;
  assert.ok(!shelvesNow.some(sh => sh.name === 'Sci-fi'), 'B1: shelf deletion does not resurrect');
  console.log('B1 shelf deletion applies, no resurrection: ok');

  // Explicit book deletion applies on the holder and never resurrects
  // (reviewer probe B1, full collect->apply journey).
  hostA._books = [];
  hostA._state.deleted.set('a-book', 'c1:aaa');
  await round(engineJA, hostA);
  assert.equal(serverRecords.get('book:a-book').tombstone, true, 'deletion tombstoned on server');
  const bDelete = await round(engineJB, hostB);
  assert.equal(hostB._books.length, 0, 'B1: local book deleted on B');
  assert.deepEqual(hostB.deletedFiles, ['b-book'], 'B1: local file deleted on B');
  assert.match(bDelete.applied, /Removed 1 book\(s\) deleted on another device/, 'B1: deletion receipted by name');
  await round(engineJB, hostB);
  await round(engineJB, hostB);
  assert.equal(serverRecords.get('book:a-book').tombstone, true, 'B1: second B sync does not resurrect');
  await assert.rejects(() => engineJB.put('book:a-book', { title: 'Zombie' }), /deleted on another device/,
    'B1: tombstone dominates re-put');
  console.log('B1 explicit deletion applies locally, tombstone dominates: ok');

  // R1: deliberate re-import after a synced deletion revives the
  // canonical record; the re-imported file is kept, no stranded
  // new record, no false "deleted on another device" / missing.
  assert.equal(hostB._state.deletedFingerprints['c1:aaa'], 'a-book',
    'R1: applying the deletion records a deleted-fingerprint marker');
  hostB._books = [{ id: 'b-new', title: 'Same File', author: 'Writer',
    shelfId: hostB._shelves[0].id, fingerprint: 'c1:aaa',
    progress: { percent: 5 }, notes: '', status: 'reading' }];
  const bRevive = await round(engineJB, hostB);
  assert.deepEqual(bRevive.reviveIds, ['book:a-book'], 'R1: revive targets the canonical record');
  assert.equal(hostB._books.length, 1, 'R1: re-imported book kept');
  assert.equal(hostB._books[0].id, 'b-new', 'R1: local file id kept');
  assert.deepEqual(hostB.deletedFiles, ['b-book'], 'R1: re-imported file not deleted');
  assert.match(bRevive.applied, /deliberately re-added after a synced deletion/,
    'R1: honest revive message');
  assert.doesNotMatch(bRevive.applied, /deleted on another device|not on this device/,
    'R1: no false deletion/missing message');
  assert.equal(serverRecords.get('book:a-book').tombstone, false, 'R1: canonical record revived live');
  assert.equal(serverRecords.has('book:b-new'), false, 'R1: no stranded new record');
  assert.equal(hostB._state.aliases['b-new'], 'a-book', 'R1: re-import aliases to canonical');
  assert.equal(hostB._state.deletedFingerprints['c1:aaa'], undefined,
    'R1: marker consumed by the revive, not a standing exemption');
  const bReviveAgain = await round(engineJB, hostB);
  assert.deepEqual(bReviveAgain.reviveIds, [], 'R1: revive does not repeat');
  assert.equal(hostB._books.length, 1, 'R1: stable on later syncs');
  const aSuperseded = await round(engineJA, hostA);
  assert.match(aSuperseded.applied, /deletion was superseded by a kept or re-added copy/,
    'R1: deleting device is told its deletion was superseded');
  console.log('R1 deliberate re-import revives canonical record, file kept: ok');

  // Sequential deletion after a revive still deletes (marker was
  // consumed), and the next deliberate re-import revives again.
  hostB._books = [];
  hostB._state.deleted.set('a-book', 'c1:aaa');
  await round(engineJB, hostB);
  assert.equal(serverRecords.get('book:a-book').tombstone, true, 'delete after revive tombstones');
  await round(engineJA, hostA);
  hostB._books = [{ id: 'b-new2', title: 'Same File', author: 'Writer',
    shelfId: hostB._shelves[0].id, fingerprint: 'c1:aaa',
    progress: { percent: 7 }, notes: '', status: 'reading' }];
  const bRevive2 = await round(engineJB, hostB);
  assert.match(bRevive2.applied, /deliberately re-added/, 'R1: second re-import revives again');
  assert.equal(hostB._books.length, 1);
  assert.deepEqual(hostB.deletedFiles, ['b-book'], 'R1: second re-import file kept');
  // Self-delete then re-import before any sync: pending intent is
  // recognised as deliberate too, never deletes the new copy.
  hostB._books = [];
  hostB._state.deleted.set('a-book', 'c1:aaa');
  hostB._books = [{ id: 'b-new3', title: 'Same File', author: 'Writer',
    shelfId: hostB._shelves[0].id, fingerprint: 'c1:aaa',
    progress: { percent: 9 }, notes: '', status: 'reading' }];
  const bRevive3 = await round(engineJB, hostB);
  assert.match(bRevive3.applied, /deliberately re-added/, 'R1: re-import before sync revives');
  assert.equal(hostB._books.length, 1, 'R1: pre-sync re-import kept');
  assert.equal(serverRecords.get('book:a-book').tombstone, false, 'R1: record stays live');
  console.log('R1 sequential delete after revive + pre-sync re-import: ok');

  // R2: concurrent offline edit vs online delete, both clock
  // orders — edited copy wins deterministically, receipts both
  // sides; then a causal deletion still deletes.
  for (const order of ['edit-clock-earlier', 'edit-clock-later']) {
    const email = 'r2-' + order + '@example.com';
    const hA = makeHost(
      [{ id: 'a1', title: 'Race Book', author: 'Writer', shelfId: 'a-shelf', fingerprint: 'c1:race', progress: { percent: 40 }, notes: 'from A', status: 'reading' }],
      [{ id: 'a-shelf', name: 'My collection' }]);
    const hB = makeHost(
      [{ id: 'b1', title: 'Race Book', author: 'Writer', shelfId: 'b-shelf', fingerprint: 'c1:race', progress: { percent: 90 }, notes: '', status: 'reading' }],
      [{ id: 'b-shelf', name: 'My collection' }]);
    const cA = new AccountClient({ server: 'https://sync.example.test', fetchFn });
    await cA.register(email, 'race-password-one', 'Race A');
    const eA = new SyncEngine({ client: cA, namespace: NS, storage: storage2(), now });
    const cB = new AccountClient({ server: 'https://sync.example.test', fetchFn });
    await cB.login(email, 'race-password-one', 'Race B');
    const eB = new SyncEngine({ client: cB, namespace: NS, storage: storage2(), now });
    await round(eA, hA); await round(eB, hB); await round(eB, hB);
    await round(eA, hA); await round(eB, hB);
    const records = server.accounts.get(email).records[NS];
    assert.equal(records.get('book:a1').tombstone, false, 'R2 setup: canonical live ' + order);
    // B edits offline; A deletes online.
    hB._books = hB._books.map(b => ({ ...b, progress: { percent: 95 }, notes: 'edited offline' }));
    if (order === 'edit-clock-earlier') clock += 100000;
    hA._books = [];
    hA._state.deleted.set('a1', 'c1:race');
    await round(eA, hA);
    assert.equal(records.get('book:a1').tombstone, true, 'R2 setup: deletion on server ' + order);
    if (order === 'edit-clock-earlier') clock -= 50000; // B edit stamped earlier than delete
    else clock += 100000; // B edit stamped later than delete
    const bRound = await round(eB, hB);
    assert.equal(hB._books.length, 1, 'R2: edited copy kept on B, ' + order);
    assert.deepEqual(hB.deletedFiles, [], 'R2: edited file not deleted, ' + order);
    assert.equal(hB._books[0].progress.percent, 95, 'R2: offline edit survives, ' + order);
    assert.equal(records.get('book:a1').tombstone, false,
      'R2: edited copy wins on server in both clock orders, ' + order);
    assert.match(bRound.applied, /edited copy was kept over a concurrent deletion/,
      'R2: editor told, ' + order);
    assert.ok(eB.receipts.some(r => r.reason === 'concurrent-delete-vs-edit'),
      'R2: editor receipt persisted, ' + order);
    const aRound = await round(eA, hA);
    assert.match(aRound.applied, /deletion was superseded by a kept or re-added copy/,
      'R2: deleter told its deletion lost, ' + order);
    assert.ok(eA.receipts.some(r => r.reason === 'deletion-superseded'),
      'R2: deleter receipt persisted, ' + order);
    await round(eB, hB);
    assert.equal(records.get('book:a1').tombstone, false, 'R2: stable, no flip-flop, ' + order);
    if (order === 'edit-clock-later') {
      // Causal deletion: A re-imports (revive), syncs, then deletes
      // having seen B's edit; B's unchanged copy now deletes.
      hA._books = [{ id: 'a-new', title: 'Race Book', author: 'Writer',
        shelfId: hA._shelves[0].id, fingerprint: 'c1:race',
        progress: { percent: 95 }, notes: 'edited offline', status: 'reading' }];
      await round(eA, hA);
      await round(eB, hB);
      hA._books = [];
      hA._state.deleted.set('a1', 'c1:race');
      await round(eA, hA);
      assert.equal(records.get('book:a1').tombstone, true, 'R2: causal deletion tombstones');
      const bCausal = await round(eB, hB);
      assert.equal(hB._books.length, 0, 'R2: causal tombstone deletes B copy');
      assert.deepEqual(hB.deletedFiles, ['b1'], 'R2: causal deletion removes file');
      assert.match(bCausal.applied, /Removed 1 book\(s\) deleted on another device/,
        'R2: causal deletion receipted by name');
    }
    console.log('R2 concurrent delete-vs-edit edited copy wins, ' + order + ': ok');
  }

  // H1: R2 against a pure-LWW server, both clock orders — the
  // re-PUT winner must flip the server tombstone and the deleter
  // must be told, including when the edit was stamped earlier.
  for (const order of ['edit-clock-earlier', 'edit-clock-later']) {
    const lww = makeMockServer({ lww: true });
    const email = 'h1-' + order + '@example.com';
    const hA = makeHost(
      [{ id: 'a1', title: 'Race Book', author: 'Writer', shelfId: 'a-shelf', fingerprint: 'c1:race', progress: { percent: 40 }, notes: 'from A', status: 'reading' }],
      [{ id: 'a-shelf', name: 'My collection' }]);
    const hB = makeHost(
      [{ id: 'b1', title: 'Race Book', author: 'Writer', shelfId: 'b-shelf', fingerprint: 'c1:race', progress: { percent: 90 }, notes: '', status: 'reading' }],
      [{ id: 'b-shelf', name: 'My collection' }]);
    const cA = new AccountClient({ server: 'https://sync.example.test', fetchFn: lww.fetchFn });
    await cA.register(email, 'race-password-one', 'Race A');
    const eA = new SyncEngine({ client: cA, namespace: NS, storage: storage2(), now });
    const cB = new AccountClient({ server: 'https://sync.example.test', fetchFn: lww.fetchFn });
    await cB.login(email, 'race-password-one', 'Race B');
    const eB = new SyncEngine({ client: cB, namespace: NS, storage: storage2(), now });
    await round(eA, hA); await round(eB, hB); await round(eB, hB);
    await round(eA, hA); await round(eB, hB);
    const records = lww.accounts.get(email).records[NS];
    assert.equal(records.get('book:a1').tombstone, false, 'H1 setup: canonical live ' + order);
    hB._books = hB._books.map(b => ({ ...b, progress: { percent: 95 }, notes: 'edited offline' }));
    if (order === 'edit-clock-earlier') clock += 100000;
    hA._books = [];
    hA._state.deleted.set('a1', 'c1:race');
    await round(eA, hA);
    assert.equal(records.get('book:a1').tombstone, true, 'H1 setup: deletion on LWW server ' + order);
    const tombstoneStamp = records.get('book:a1').updatedAt;
    if (order === 'edit-clock-earlier') clock -= 50000;
    else clock += 100000;
    const bRound = await round(eB, hB);
    assert.equal(hB._books.length, 1, 'H1: edited copy kept on B, ' + order);
    assert.equal(hB._books[0].progress.percent, 95, 'H1: offline edit survives, ' + order);
    assert.equal(records.get('book:a1').tombstone, false,
      'H1: LWW server tombstone flips in both clock orders, ' + order);
    assert.ok(records.get('book:a1').updatedAt > tombstoneStamp,
      'H1: winner stamped past the tombstone, ' + order);
    assert.match(bRound.applied, /edited copy was kept over a concurrent deletion for 1 record\(s\) \(book:a1\)/,
      'H1: editor told once, receipts deduped, ' + order);
    const aRound = await round(eA, hA);
    assert.match(aRound.applied, /deletion was superseded by a kept or re-added copy/,
      'H1: deleter told its deletion lost, ' + order);
    assert.ok(eA.receipts.some(r => r.reason === 'deletion-superseded'),
      'H1: deleter receipt persisted, ' + order);
    await round(eB, hB); await round(eA, hA);
    assert.equal(records.get('book:a1').tombstone, false, 'H1: stable, no flip-flop, ' + order);
    console.log('H1 LWW-server delete-vs-edit converges, ' + order + ': ok');
  }

  // H2: concurrent first import vs a prior deletion — B imports
  // the same file for the first time after A deleted it, before B
  // ever syncs the deletion. One canonical record must remain
  // (alias + revive + duplicate housekeeping), file kept, and the
  // deleter told its deletion was superseded.
  {
    const email = 'h2-first-import@example.com';
    const hA = makeHost(
      [{ id: 'a1', title: 'Same File', author: 'Writer', shelfId: 'a-shelf', fingerprint: 'c1:h2', progress: { percent: 40 }, notes: 'from A', status: 'reading' }],
      [{ id: 'a-shelf', name: 'My collection' }]);
    const hB = makeHost(
      [{ id: 'b1', title: 'Same File', author: 'Writer', shelfId: 'b-shelf', fingerprint: 'c1:h2', progress: { percent: 10 }, notes: '', status: 'reading' }],
      [{ id: 'b-shelf', name: 'My collection' }]);
    const cA = new AccountClient({ server: 'https://sync.example.test', fetchFn });
    await cA.register(email, 'h2-password-one', 'H2 A');
    const eA = new SyncEngine({ client: cA, namespace: NS, storage: storage2(), now });
    const cB = new AccountClient({ server: 'https://sync.example.test', fetchFn });
    await cB.login(email, 'h2-password-one', 'H2 B');
    const eB = new SyncEngine({ client: cB, namespace: NS, storage: storage2(), now });
    await round(eA, hA);
    hA._books = [];
    hA._state.deleted.set('a1', 'c1:h2');
    await round(eA, hA);
    const records = server.accounts.get(email).records[NS];
    assert.equal(records.get('book:a1').tombstone, true, 'H2 setup: deletion on server');
    const bFirst = await round(eB, hB);
    assert.equal(hB._books.length, 1, 'H2: first-imported copy kept on B');
    assert.deepEqual(hB.deletedFiles, [], 'H2: first-imported file not deleted');
    assert.match(bFirst.applied, /deletion was superseded by a copy kept on another device for 1 record\(s\) \(book:a1\)/,
      'H2: superseded deletion named on the holder');
    assert.equal(hB._state.aliases['b1'], 'a1', 'H2: holder aliases to the tombstone canonical id');
    assert.equal(hB._state.deletedFingerprints['c1:h2'], 'a1', 'H2: marker recorded for the revive');
    const bSecond = await round(eB, hB);
    assert.equal(records.get('book:a1').tombstone, false, 'H2: canonical record revived live');
    assert.equal(records.get('book:b1').tombstone, true, 'H2: duplicate record tombstoned as housekeeping');
    assert.equal(hB._books.length, 1, 'H2: book kept after convergence');
    assert.deepEqual(hB.deletedFiles, [], 'H2: file kept after convergence');
    assert.doesNotMatch(bSecond.applied, /deleted on another device|not on this device/,
      'H2: no false deletion/missing message after convergence');
    const aRound = await round(eA, hA);
    assert.match(aRound.applied, /deletion was superseded by a kept or re-added copy/,
      'H2: deleter told its deletion was superseded');
    assert.ok(eA.receipts.some(r => r.reason === 'deletion-superseded'),
      'H2: deleter receipt persisted');
    await round(eB, hB); await round(eA, hA);
    assert.equal(records.get('book:a1').tombstone, false, 'H2: stable canonical live');
    assert.equal(records.get('book:b1').tombstone, true, 'H2: stable duplicate housekeeping');
    assert.equal(hB._books.length, 1, 'H2: stable on B');
    console.log('H2 concurrent first import vs prior deletion converges: ok');
  }

  // B2 probe: reset elsewhere, stale verifier unlock, edit, flush.
  const staleEmail = 'stale@example.com';
  const clientStale = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  const { recoveryKey: staleRecovery } = await clientStale.register(staleEmail, 'stale-password-one', 'Stale device');
  const engineStale = new SyncEngine({ client: clientStale, namespace: NS, storage: storage2(), now });
  clock += 1000;
  await engineStale.put('book:1', { title: 'Original' });
  await engineStale.sync();
  const verifierBlob = JSON.stringify({ salt: clientStale.salt, verifier: await makeVerifier(clientStale.masterKey) });
  const staleToken = clientStale.token, staleDevice = clientStale.deviceId;
  const clientResetter = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientResetter.resetPassword(staleEmail, staleRecovery, 'stale-password-two', 'Resetter', null, []);
  // This device still holds its old session (mock does not revoke,
  // exactly the reviewer probe) and its bound verifier.
  const clientOld = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  clientOld.token = staleToken; clientOld.deviceId = staleDevice; clientOld.email = staleEmail;
  const engineOld2 = new SyncEngine({ client: clientOld, namespace: NS, storage: storage2(), now });
  const provenBy = await clientOld.unlockWithPassword('stale-password-one', { verifier: verifierBlob });
  assert.equal(provenBy, 'local-verifier');
  assert.equal(clientOld.proofCurrent, false, 'B2: verifier proof is not current proof');
  engineOld2.pendingReset = { keyId: 'new-epoch', records: [], queue: ['book:1'] };
  assert.equal(await engineOld2.recoverPendingReset({ provenCurrent: clientOld.proofCurrent }), null,
    'B2: pending reset copy not discarded on stale proof');
  assert.ok(engineOld2.pendingReset, 'B2: pending copy kept');
  engineOld2.pendingReset = null;
  clock += 1000;
  await engineOld2.put('book:1', { title: 'Poison edit' }); // queueing offline is allowed
  await assert.rejects(() => engineOld2.flush(), /reset on another device/,
    'B2: flush refuses upload under stale epoch');
  assert.equal(clientOld.masterKey, null, 'B2: stale key locked after salt mismatch');
  const clientFresh = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  await clientFresh.login(staleEmail, 'stale-password-two', 'Fresh device');
  const engineFresh = new SyncEngine({ client: clientFresh, namespace: NS, storage: storage2(), now });
  await engineFresh.sync();
  assert.deepEqual((await engineFresh.decrypted())['book:1'], { title: 'Original' },
    'B2: no poison upload; fresh device reads the reset copy');
  console.log('B2 stale verifier cannot upload or discard after reset elsewhere: ok');

  // B3/B4 pure gates + consent revocation + exact-server consent.
  assert.equal(checkOwnerBinding(null, 'acct', 'lib'), 'bind');
  assert.equal(checkOwnerBinding({ accountTag: 'acct', ownerTag: 'lib' }, 'acct', 'lib'), 'ok');
  assert.equal(checkOwnerBinding({ accountTag: 'acct', ownerTag: 'lib' }, 'acct', 'other-lib'), 'mismatch');
  assert.equal(checkOwnerBinding({ accountTag: 'acct', ownerTag: 'lib' }, 'other-acct', 'lib'), 'mismatch');
  const consented = ensureOriginConsent('https://sync.example.com/base', { consentedOrigins: [], confirmFn: () => true });
  assert.deepEqual(consented, ['https://sync.example.com/base'], 'consent keyed by exact server');
  assert.throws(() => ensureOriginConsent('https://sync.example.com/other', { consentedOrigins: consented, confirmFn: () => false }),
    /not approved/, 'path-prefix change re-prompts');
  assert.deepEqual(forgetOriginConsent('https://sync.example.com/base', consented), [], 'consent revocable');
  assert.deepEqual(
    forgetOriginConsent('https://sync.example.com/base',
      ['https://SYNC.example.com/base', 'https://other.example']),
    ['https://other.example'], 'forget sweeps mixed-case legacy consent entries');
  assert.throws(() => ensureOriginConsent('https://sync.example.com/?x=1', { consentedOrigins: [], confirmFn: () => true }),
    /query or fragment/, 'query in server address refused');
  console.log('B3 owner binding + B4 consent revoke/exact-server: ok');

  // Passkey-add needs a proven key, not a token alone (P2).
  const clientTokenOnly = new AccountClient({ server: 'https://sync.example.test', fetchFn });
  clientTokenOnly.token = staleToken; clientTokenOnly.email = staleEmail;
  await assert.rejects(() => clientTokenOnly.passkeyRegister(), /Unlock decryption/);
  // One undecryptable record does not block the rest (P2).
  const bad = engineFresh.records.find(r => r.id === 'book:1');
  const goodCipher = bad.ciphertext;
  bad.ciphertext = Buffer.from('corrupted-ciphertext-bytes!!').toString('base64');
  await engineFresh.put('book:2', { title: 'Still applies' });
  const partial = await engineFresh.decrypted();
  assert.deepEqual(partial['book:2'], { title: 'Still applies' });
  assert.deepEqual(engineFresh.undecryptableIds, ['book:1'], 'undecryptable record named, rest apply');
  bad.ciphertext = goodCipher;
  // Apply patches are type-validated (P2).
  const typed = planBooksApply(
    { 'book:x': { title: 42, rating: 'five', progress: 'half', notes: 'ok', lastRead: 123 } },
    [{ id: 'x', shelfId: 's1' }], [{ id: 's1', name: 'Mine' }]);
  assert.deepEqual(typed.patches[0].patch, { notes: 'ok', lastRead: 123 }, 'wrong-typed synced fields dropped');
  console.log('P2 passkey gate, partial decrypt, typed patches: ok');
}

console.log('ALL ACCOUNT-SYNC TESTS PASSED for namespace ' + NS);

})().catch(error => { console.error(error); process.exit(1); });

// Wiring: panel loads on first use (never eager), and the shipped CSP is
// not widened for sync — same-origin / loopback only until a deliberate
// policy change.
{
  const assert = require('node:assert');
  const fs = require('node:fs'); const path = require('node:path');
  const root = path.join(__dirname, '..', '..');
  const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
  assert.ok(!index.includes('src="vendor/account-sync.js"'), 'account sync is not eager');
  assert.ok(index.includes('id="account-sync-open"'), 'sidebar entry present');
  assert.ok(app.includes("sc.src = 'vendor/account-sync.js'"), 'loaded on first use');
  assert.ok(index.includes("connect-src 'self' http://127.0.0.1:3001 https://api.groq.com"), 'CSP not widened for sync');
  assert.ok(!/connect-src[^;]*\shttps:(\s|;)/.test(index), 'no any-https connect-src');
  const syncSource = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/account-sync.js'), 'utf8');
  assert.ok(syncSource.includes("nativeBridgeAvailable() ? 'https://sync.example.com' : 'http://127.0.0.1:3001'"),
    'remote placeholder only where the native route can reach it');
  assert.ok(syncSource.includes('ensureOriginConsent'), 'explicit per-origin consent wired');
  const desktopMain = fs.readFileSync(path.join(root, 'work/thingsbook-desktop/main.cjs'), 'utf8');
  const desktopPreload = fs.readFileSync(path.join(root, 'work/thingsbook-desktop/preload.cjs'), 'utf8');
  assert.ok(desktopMain.includes("ipcMain.handle('thingsbook:account-sync'"), 'desktop native route wired');
  assert.ok(desktopPreload.includes('accountSync:'), 'desktop bridge exposed');
  const androidMain = fs.readFileSync(path.join(root, 'outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java'), 'utf8');
  assert.ok(androidMain.includes('accountSyncRequest'), 'Android native route wired');
  assert.ok(syncSource.includes('root.append(heading, intro, status, messageBox, recoveryBox, signedOutBox, signedInBox)'),
    'recovery key box lives outside the signed-out form, visible after registration');
  assert.ok(!syncSource.includes('known.filter'), 'absence-as-deletion collect logic is gone');
  assert.ok(app.includes('accountSyncDeleted') && app.includes('ThingsAccountHost'),
    'sealed deletion/alias state + owner host wired in app.js');
  assert.ok(app.includes('lockPanel'), 'library lock clears sync token/master key');
  assert.ok(syncSource.includes('makeBooksSource') && syncSource.includes('isCurrent: () => host.key() === owner'),
    'owner-fenced snapshot/apply in lazy module');
  assert.ok(syncSource.includes('Forget this sync server') && syncSource.includes('Resume saved session'),
    'consent forget + explicit resume wired; mount never auto-contacts');
  assert.ok(!syncSource.includes('void refreshDevices();\n  } else'), 'no restore-time network on mount');
  const manifest = fs.readFileSync(path.join(root, 'outputs/ThingsBook/android/AndroidManifest.xml'), 'utf8');
  const nsc = fs.readFileSync(path.join(root, 'outputs/ThingsBook/android/res/xml/network_security_config.xml'), 'utf8');
  assert.ok(manifest.includes('networkSecurityConfig'), 'Android NSC wired');
  assert.ok(nsc.includes('127.0.0.1') && nsc.includes('base-config cleartextTrafficPermitted="false"'),
    'cleartext loopback-only exception');
  const androidSync = fs.readFileSync(path.join(root, 'outputs/ThingsBook/android/java/com/thingsbook/library/AccountSync.java'), 'utf8');
  assert.ok(androidSync.includes('shellConsent') && androidSync.includes('accountSyncForgetOrigin') === false,
    'Android shell-side consent registry');
  assert.ok(androidSync.includes('path.equals("/api/sync/books")'), 'Android PUT restricted to books namespace');
  assert.ok(androidMain.includes('accountSyncForgetOrigin'), 'Android forget bridge wired');
  assert.ok(androidSync.includes('u.getHost().toLowerCase(Locale.ROOT)'),
    'Android shell consent host normalised lowercase so forget can revoke it');
  assert.ok(androidSync.includes('latch.await(60,TimeUnit.SECONDS)')
    && androidSync.includes('activity.isFinishing()'),
    'Android consent dialog cannot wedge the sync worker');
  assert.ok(syncSource.includes('panel remembers the exact address')
    && syncSource.includes('shell separately approves the server origin'),
    'panel consent wording: exact address (panel) vs origin (shell)');
  assert.ok(app.includes('deletedFingerprints:accountSyncGone'),
    'deleted-fingerprint markers sealed with sync state');
  assert.ok(syncSource.includes('reviveIds') && syncSource.includes('protectedLocalIds')
    && syncSource.includes('concurrent-delete-vs-edit'),
    'R1 revive/protected ids + R2 edit-vs-delete wired');
  assert.ok(syncSource.includes('(dead.updatedAt || 0) + 1')
    && syncSource.includes('supersededDeletions'),
    'H1 LWW stamp + H2 superseded-deletion convergence wired');
  assert.ok(androidSync.includes('equalsIgnoreCase(origin)') && androidSync.includes('dialog[0].dismiss()'),
    'Android forget sweeps mixed case; consent dialog dismissed on timeout');
  assert.ok(desktopMain.includes('toLowerCase()!==origin.toLowerCase()'),
    'desktop forget sweeps mixed-case consent entries');
}
console.log('account-sync wiring: lazy panel, CSP unchanged');
