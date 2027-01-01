'use strict';
/* Free Shelf: legit-only catalogue, honest costs, banned-piracy gate,
   shell allowlists pinned to the catalogue, dead-link verdicts,
   local-only bookmarks, lazy-load eager-JS budget. */
const assert = require('assert');
const fs = require('fs');
const F = require('../../outputs/ThingsBook/vendor/free-shelf.js');
const { FREE_SHELF_URLS, isExternalLink } = require('../thingsbook-desktop/external-links.cjs');
const catalog = require('../thingsbook-desktop/catalog.cjs');

(async () => {
  // Catalogue size, weighting and self-validation.
  assert(F.CATALOGUE.length >= 250 && F.CATALOGUE.length <= 400,
    'expanded catalogue in 250-400 target: ' + F.CATALOGUE.length);
  const byCat = {};
  F.CATALOGUE.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + 1; });
  for (const c of F.CATEGORIES) assert(byCat[c[0]] >= 2, 'category present: ' + c[0]);
  const weighted = byCat.books + byCat.audiobooks + byCat.learning + byCat.spanish;
  assert(weighted / F.CATALOGUE.length >= 0.55,
    'books/audio/learning/spanish weighted: ' + weighted + '/' + F.CATALOGUE.length);
  assert.deepStrictEqual(F.validateCatalogue(F.CATALOGUE), [], 'catalogue validates clean');
  for (const e of F.CATALOGUE) {
    assert.strictEqual(e.checked, '2026-12-30', e.id + ' checked date');
    assert(e.url.startsWith('https://'), e.id + ' https');
    if (e.download) assert(['PD', 'CC', 'open-source'].includes(e.licence),
      e.id + ' download only where licence allows');
  }

  // Banned-piracy gate: no entry on a banned host, subdomains included,
  // and validation itself refuses a poisoned entry (correction -> check).
  for (const e of F.CATALOGUE) assert(!F.isBannedHost(F.hostOf(e.url)), e.id + ' not banned');
  assert(F.isBannedHost('fmhy.net') && F.isBannedHost('www.fmhy.net'));
  assert(F.isBannedHost('annas-archive.org') && F.isBannedHost('sci-hub.se'));
  assert(!F.isBannedHost('gutenberg.org') && !F.isBannedHost('notfmhy.net.example.com'));
  const poisoned = F.CATALOGUE.concat([{ id: 'poison', name: 'Poison', url: 'https://fmhy.net/',
    category: 'books', licence: 'PD', cost: 'free', account: false, download: true,
    blurb: 'must fail', checked: '2026-12-30', file: null }]);
  assert(F.validateCatalogue(poisoned).some(m => /banned host/.test(m)),
    'validateCatalogue refuses banned host');
  const fakeDownload = F.CATALOGUE.concat([{ id: 'fake-dl', name: 'Fake', url: 'https://example.com/',
    category: 'movies-tv', licence: 'ad-supported', cost: 'ads', account: false, download: true,
    blurb: 'must fail', checked: '2026-12-30', file: null }]);
  assert(F.validateCatalogue(fakeDownload).some(m => /licence does not allow/.test(m)),
    'validateCatalogue refuses download claim on ad-supported licence');
  // Honest unknowns: verify licence must carry check cost and never a
  // download claim; check cost is only for verify/free-tier entries.
  const verifyRows = F.CATALOGUE.filter(e => e.licence === 'verify');
  assert(verifyRows.length > 0, 'unverified entries labelled verify, not dressed as known');
  for (const e of verifyRows) {
    assert.strictEqual(e.cost, 'check', e.id + ' verify licence carries check cost');
    assert.strictEqual(e.download, false, e.id + ' verify licence claims no download');
    assert(/not verified|check terms/i.test(e.blurb), e.id + ' blurb says check at source');
  }
  for (const e of F.CATALOGUE.filter(e => e.cost === 'check'))
    assert(['verify', 'free-tier'].includes(e.licence), e.id + ' check cost only verify/free-tier');
  const fakeVerify = F.CATALOGUE.concat([{ id: 'fake-verify', name: 'Fake', url: 'https://example.com/',
    category: 'books', licence: 'verify', cost: 'free', account: false, download: true,
    blurb: 'must fail', checked: '2026-12-30', file: null }]);
  assert(F.validateCatalogue(fakeVerify).some(m => /check cost|does not allow/.test(m)),
    'validateCatalogue refuses verify licence dressed as free/downloadable');

  // Pinned in-app download files: PD-labelled and inside the existing
  // catalog proxy allowlist, so the download really runs in-app.
  const pinned = F.CATALOGUE.filter(e => e.file);
  assert(pinned.length >= 2, 'pinned PD files exist');
  for (const e of pinned) {
    assert(/public domain/i.test(e.file.licence), e.id + ' file licence labelled PD');
    assert(catalog.allowed(e.file.url), e.id + ' file URL inside catalog proxy allowlist');
  }

  // Search / filters / sort.
  assert(F.filterCatalogue(F.CATALOGUE, { query: 'gutenberg' }).some(e => e.id === 'gutenberg'));
  assert(F.filterCatalogue(F.CATALOGUE, { query: 'zzzz-nothing' }).length === 0);
  assert(F.filterCatalogue(F.CATALOGUE, { category: 'spanish' }).every(e => e.category === 'spanish'));
  assert(F.filterCatalogue(F.CATALOGUE, { licence: 'PD' }).every(e => e.licence === 'PD'));
  assert(F.filterCatalogue(F.CATALOGUE, { cost: 'ads' }).every(e => e.cost === 'ads'));
  assert(F.filterCatalogue(F.CATALOGUE, { downloadable: true }).every(e => e.download));
  assert(F.filterCatalogue(F.CATALOGUE, { noAccount: true }).every(e => !e.account));
  const byName = F.filterCatalogue(F.CATALOGUE, { sort: 'name' });
  assert.deepStrictEqual(byName.map(e => e.name), byName.map(e => e.name).slice().sort((a, b) => a.localeCompare(b)));
  const byCost = F.filterCatalogue(F.CATALOGUE, { sort: 'cost' });
  assert.strictEqual(byCost[0].cost, 'free', 'cost sort puts free first');

  // Pagination: 50 a page, clamped, covers the catalogue exactly once.
  assert.strictEqual(F.PAGE_SIZE, 50, 'page size is 50');
  const first = F.paginate(F.CATALOGUE, 1);
  assert.strictEqual(first.rows.length, 50);
  assert.strictEqual(first.pages, Math.ceil(F.CATALOGUE.length / 50));
  const seen = [];
  for (let pg = 1; pg <= first.pages; pg++) seen.push(...F.paginate(F.CATALOGUE, pg).rows.map(e => e.id));
  assert.strictEqual(new Set(seen).size, F.CATALOGUE.length, 'pages cover catalogue exactly once');
  assert.strictEqual(F.paginate(F.CATALOGUE, 9999).page, first.pages, 'page clamped high');
  assert.strictEqual(F.paginate(F.CATALOGUE, 0).page, 1, 'page clamped low');
  assert.strictEqual(F.paginate([], 3).rows.length, 0);

  // Link-check concurrency cap: never more than CHECK_CONCURRENCY in
  // flight, every row checked exactly once (page-scoped in the UI).
  let inFlight = 0, peak = 0, checkedCount = 0;
  await F.runChecks(first.rows, async () => {
    inFlight++; peak = Math.max(peak, inFlight);
    await new Promise(r => setTimeout(r, 2));
    inFlight--; checkedCount++;
  }, F.CHECK_CONCURRENCY);
  assert.strictEqual(checkedCount, 50, 'runChecks checks the page rows exactly once');
  assert(peak <= F.CHECK_CONCURRENCY && peak > 1, 'concurrency capped at ' + F.CHECK_CONCURRENCY + ', peak ' + peak);

  // Stale flag: >45 days after checked.
  const entry = F.CATALOGUE[0];
  assert.strictEqual(F.isStale(entry, '2027-01-15T00:00:00Z'), false, 'fresh within 45d');
  assert.strictEqual(F.isStale(entry, '2027-03-01T00:00:00Z'), true, 'stale after 45d');

  // Dead-link classification: never fake green.
  assert.strictEqual(F.classifyCheck(200, { result: 'reachable', httpStatus: 200 }).result, 'reachable');
  assert.strictEqual(F.classifyCheck(200, { result: 'reachable', httpStatus: 403 }).result, 'unknown',
    'reachable claim with 403 is not believed');
  assert.strictEqual(F.classifyCheck(200, { result: 'unreachable', httpStatus: 404 }).result, 'unreachable');
  assert.strictEqual(F.classifyCheck(404, null).result, 'unknown', 'absent checker route is unknown');
  assert.strictEqual(F.classifyCheck(0, null).result, 'unknown', 'network/CORS failure is unknown');

  // Shell allowlists pinned exactly to the catalogue (desktop + Android).
  const catalogueUrls = F.CATALOGUE.map(e => e.url).sort();
  assert.deepStrictEqual(FREE_SHELF_URLS.slice().sort(), catalogueUrls,
    'desktop FREE_SHELF_URLS equals catalogue URLs');
  const java = fs.readFileSync('outputs/ThingsBook/android/java/com/thingsbook/library/BookCatalog.java', 'utf8');
  const block = java.split('// free-shelf-urls:start')[1].split('// free-shelf-urls:end')[0];
  const javaUrls = [...block.matchAll(/"(https:\/\/[^"]+)"/g)].map(m => m[1]).sort();
  assert.deepStrictEqual(javaUrls, catalogueUrls, 'Android FREE_SHELF_URLS equals catalogue URLs');
  // Generated, not hand-edited: the generator --check must be clean.
  require('child_process').execFileSync(process.execPath,
    ['work/generate-free-shelf-allowlists.cjs', '--check'], { stdio: 'pipe' });
  for (const url of catalogueUrls) assert(isExternalLink(url), 'exact catalogue URL opens: ' + url);
  assert(!isExternalLink('https://www.gutenberg.org/evil'), 'suffix on catalogue host blocked');
  assert(!isExternalLink('https://www.gutenberg.org.evil.example/'), 'lookalike host blocked');
  assert(!isExternalLink('https://fmhy.net/'), 'banned index never opens');

  // Desktop checker route with a fake fetcher (no network).
  const req = url => new Request('thingsbook://library/free-shelf-check?url=' + encodeURIComponent(url));
  const respond = (status, headers) => new Response(null, { status, headers: headers || {} });
  let check = await (await catalog.handleCheck(req(catalogueUrls[0]),
    async () => respond(200), async () => [{ address: '93.184.216.34' }])).json();
  assert.deepStrictEqual(check, { result: 'reachable', httpStatus: 200 });
  check = await (await catalog.handleCheck(req(catalogueUrls[0]),
    async () => respond(404), async () => [{ address: '93.184.216.34' }])).json();
  assert.strictEqual(check.result, 'unreachable', '404 is unreachable');
  check = await (await catalog.handleCheck(req(catalogueUrls[0]),
    async () => respond(403), async () => [{ address: '93.184.216.34' }])).json();
  assert.strictEqual(check.result, 'unknown', '403 bot wall is unknown, not green, not dead');
  check = await (await catalog.handleCheck(req('https://example.com/'),
    async () => respond(200), async () => [{ address: '93.184.216.34' }])).json();
  assert.strictEqual(check.result, 'unknown', 'non-catalogue URL is never checked');
  let calls = 0;
  check = await (await catalog.handleCheck(req(catalogueUrls[0]),
    async () => { calls++; return calls === 1 ? respond(405) : respond(206); },
    async () => [{ address: '93.184.216.34' }])).json();
  assert.strictEqual(check.result, 'reachable', 'HEAD refused -> ranged GET fallback');
  check = await (await catalog.handleCheck(req(catalogueUrls[0]),
    async () => respond(302, { location: 'https://127.0.0.1/admin' }),
    async () => [{ address: '127.0.0.1' }])).json();
  assert.strictEqual(check.result, 'unknown', 'redirect to private address refused');
  check = await (await catalog.handleCheck(req(catalogueUrls[0]),
    async () => { throw new Error('offline'); }, async () => [{ address: '93.184.216.34' }])).json();
  assert.strictEqual(check.result, 'unreachable', 'network failure is unreachable');

  // Bookmarks: local-only shape, validation, import/export merge, delete path.
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.deepStrictEqual(F.loadBookmarks(storage), []);
  const mine = F.cleanBookmark({ name: 'Mine', url: 'https://example.org/page', note: 'n' });
  assert(mine && mine.name === 'Mine');
  assert.strictEqual(F.cleanBookmark({ name: 'x', url: 'javascript:alert(1)' }), null);
  assert.strictEqual(F.cleanBookmark({ name: 'x', url: 'http://example.org/' }), null, 'https only');
  assert.strictEqual(F.cleanBookmark({ name: 'x', url: 'https://user:pass@example.org/' }), null);
  F.saveBookmarks(storage, [mine]);
  assert.deepStrictEqual(F.loadBookmarks(storage).map(b => b.url), ['https://example.org/page']);
  const exported = F.exportBookmarks(F.loadBookmarks(storage));
  assert(JSON.parse(exported).format === 'anfbooks-free-shelf-bookmarks');
  const merged = F.importBookmarks(exported, F.loadBookmarks(storage));
  assert.strictEqual(merged.added, 0, 're-import dedupes');
  assert.strictEqual(merged.skipped, 1);
  const fresh = F.importBookmarks(JSON.stringify({ format: 'anfbooks-free-shelf-bookmarks',
    bookmarks: [{ name: 'A', url: 'https://a.example/' }, { name: 'bad', url: 'ftp://x' }] }), []);
  assert.strictEqual(fresh.added, 1); assert.strictEqual(fresh.skipped, 1);
  assert(F.importBookmarks('not json', []).error, 'non-JSON import refused');
  assert(F.importBookmarks('{"format":"other","bookmarks":[]}', []).error, 'foreign JSON refused');
  F.saveBookmarks(storage, F.loadBookmarks(storage).filter(b => b.url !== mine.url));
  assert.deepStrictEqual(F.loadBookmarks(storage), [], 'delete removes the bookmark');

  // Lazy-load eager-JS budget: catalogue code is not in the eager script
  // list; app.js loads it on first open only (survival-library pattern).
  const index = fs.readFileSync('outputs/ThingsBook/index.html', 'utf8');
  assert(!index.includes('<script src="vendor/free-shelf.js"'), 'free-shelf.js not eager-loaded');
  assert(index.includes('id="free-shelf"') && index.includes('id="free-shelf-dialog"'),
    'sidebar button and dialog wired');
  const app = fs.readFileSync('outputs/ThingsBook/app.js', 'utf8');
  assert(app.includes("sc.src='vendor/free-shelf.js'"), 'app.js lazy-loads free-shelf.js');
  assert(app.includes("$('free-shelf').onclick"), 'button wired to opener');
  const moduleSource = fs.readFileSync('outputs/ThingsBook/vendor/free-shelf.js', 'utf8');
  for (const label of ['Open official site (leaves app)', 'Download in app',
    'Your links, not shipped, not vetted', 'Stale — re-check due',
    'Unknown — link checker unavailable here', 'Check links on this page',
    'verify at source', 'check at source', 'Next page', 'SEARCH_DEBOUNCE_MS'])
    assert(moduleSource.includes(label), 'honest label present: ' + label);

  // Dec 31 voice-services truth: limits/licence walls, never dressed free.
  const byId = Object.fromEntries(F.CATALOGUE.map(e => [e.id, e]));
  assert(/2,300\+ voices/.test(byId.speechma.blurb) && /2,000 chars/.test(byId.speechma.blurb)
    && /captcha/.test(byId.speechma.blurb) && /API paid/.test(byId.speechma.blurb)
    && byId.speechma.account === false && byId.speechma.cost === 'ads', 'Speechma truth');
  assert(/NOT unlimited free/.test(byId.lovevoice.blurb) && /1,000-char guest/.test(byId.lovevoice.blurb)
    && /commercial use is paid/.test(byId.lovevoice.blurb), 'Lovevoice truth');
  assert(/personal listening only/.test(byId.naturalreader.blurb)
    && /cloning paid/.test(byId.naturalreader.blurb)
    && /separate paid/.test(byId.naturalreader.blurb), 'NaturalReader truth');
  for (const id of ['speechma', 'lovevoice', 'naturalreader'])
    assert.strictEqual(byId[id].download, false, id + ' claims no in-app download');

  console.log('free-shelf: entries=' + F.CATALOGUE.length +
    ' weighted=' + weighted + ' pinnedFiles=' + pinned.length +
    ' categories=' + Object.keys(byCat).length + ' OK');
})().catch(err => { console.error(err); process.exit(1); });
