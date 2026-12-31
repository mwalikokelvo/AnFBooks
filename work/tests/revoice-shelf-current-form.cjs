'use strict';
const assert = require('node:assert/strict');
const path = require.resolve('../../outputs/ThingsBook/vendor/link-audiobook.js');

class Element {
  constructor(tag, className = '', text = '') {
    Object.assign(this, { tag, className, textContent: text, value: '', children: [], attrs: {} });
    this.classList = { toggle() {} };
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = [...children]; }
  setAttribute(name, value) { this.attrs[name] = String(value); }
}
const walk = n => [n, ...n.children.flatMap(walk)];
async function mount() {
  const host = new Element('section');
  let hold = null;
  const saves = [];
  global.el = (...args) => new Element(...args);
  global.document = { getElementById: id => id === 'link-audiobook' ? host : null,
    createTextNode: text => new Element('#text', '', text) };
  global.window = { ThingsLinkJobsStore: {
    load: async () => [], save: jobs => {
      saves.push(jobs); return new Promise((resolve, reject) => { hold = { resolve, reject }; });
    }
  } };
  const oldFetch = global.fetch;
  global.fetch = () => { throw new Error('Unexpected network call'); };
  delete require.cache[path];
  require(path);
  const api = window.ThingsLinkAudiobook;
  await api.refresh();
  const find = predicate => walk(host).find(predicate);
  const link = () => find(n => n.attrs['aria-label'] === 'Paste a book link');
  const title = () => find(n => n.attrs['aria-label'] === 'Book title, optional');
  const verdict = () => find(n => n.className === 'link-verdict');
  const status = () => find(n => n.attrs.role === 'status');
  const button = label => find(n => n.tag === 'button' && n.textContent === label);
  const draft = (name, url = 'https://example.org/' + name.toLowerCase()) => {
    link().value = url; link().oninput?.(); title().value = name; title().oninput?.();
    button('Check this link').onclick();
  };
  return { api, saves, draft, link, title, verdict, status,
    add: () => button('Add to re-voice shelf').onclick(),
    settle: failure => failure ? hold.reject(new Error('fictional save refusal')) : hold.resolve(),
    close() { global.fetch = oldFetch; delete global.document; delete global.window; delete global.el; delete require.cache[path]; }
  };
}
let failed = 0;
async function test(name, fn) {
  const x = await mount();
  try { await fn(x); console.log('PASS:', name); }
  catch (error) { failed++; console.error('FAIL:', name, error.message); }
  finally { x.close(); }
}
(async () => {
  for (const failure of [false, true]) await test('edited new draft survives pending Add ' + (failure ? 'failure' : 'success'), async x => {
    x.draft('First'); const pending = x.add(); x.draft('Second');
    const children = x.verdict().children; x.status().textContent = 'New form status';
    x.settle(failure); await pending;
    assert.equal(x.title().value, 'Second'); assert.equal(x.link().value, 'https://example.org/second');
    assert.equal(x.verdict().children, children); assert.equal(x.status().textContent, 'New form status');
    assert.equal(x.saves.length, 1);
    assert.equal(x.api._test().jobs.length, failure ? 0 : 1);
  });
  for (const failure of [false, true]) await test('ordinary current Add ' + (failure ? 'failure' : 'success'), async x => {
    x.draft('Current'); const pending = x.add(); x.settle(failure); await pending;
    assert.equal(x.title().value, failure ? 'Current' : '');
    assert.equal(x.link().value, failure ? 'https://example.org/current' : '');
    assert.match(x.status().textContent, failure ? /Could not save/ : /Current is on your re-voice shelf/);
    assert.equal(x.api._test().jobs.length, failure ? 0 : 1);
  });
  for (const reset of [false, true]) for (const failure of [false, true]) await test((reset ? 'reset then refresh' : 'refresh') + ' makes receipt stale: ' + (failure ? 'failure' : 'success'), async x => {
    x.draft('First'); const pending = x.add();
    if (reset) x.api.reset();
    await x.api.refresh(); x.draft('Next');
    x.status().textContent = 'Current visit';
    const children = x.verdict().children;
    x.settle(failure); await pending;
    assert.equal(x.title().value, 'Next'); assert.equal(x.link().value, 'https://example.org/next');
    assert.equal(x.status().textContent, 'Current visit'); assert.equal(x.verdict().children, children);
  });
  await test('edit then restore same values is still a newer draft', async x => {
    x.draft('First'); const pending = x.add();
    x.draft('Second'); x.draft('First'); x.status().textContent = 'Edited draft';
    x.settle(false); await pending;
    assert.equal(x.title().value, 'First'); assert.equal(x.status().textContent, 'Edited draft');
  });
  process.exitCode = failed ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
