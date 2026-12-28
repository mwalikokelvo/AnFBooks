'use strict';
const assert = require('node:assert/strict');
const L = require('../../outputs/ThingsBook/vendor/link-player.js');
(async () => {
    class FakeEl {
      constructor(tag) {
        this.tag = tag; this.children = []; this.parent = null; this.id = '';
        this.className = ''; this.textContent = ''; this.value = '';
        this.checked = false; this.hidden = false; this.open = false;
        this.dataset = {}; this.attrs = {}; this.listeners = {}; this.onclick = null;
        const classes = new Set();
        this.classList = {
          toggle: (c, force) => { const on = force === undefined ? !classes.has(c) : !!force;
            if (on) classes.add(c); else classes.delete(c); return on; },
          remove: c => classes.delete(c), contains: c => classes.has(c) };
      }
      append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
      after(node) { const i = this.parent.children.indexOf(this);
        node.parent = this.parent; this.parent.children.splice(i + 1, 0, node); }
      before(node) { const i = this.parent.children.indexOf(this);
        node.parent = this.parent; this.parent.children.splice(i, 0, node); }
      replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
      setAttribute(k, v) { this.attrs[k] = String(v); }
      getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
      removeAttribute(k) { delete this.attrs[k]; if (k === 'href') this.href = undefined; }
      addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
      dispatch(k) { for (const fn of this.listeners[k] || []) fn({ target: this, currentTarget: this }); }
      querySelector(sel) { return walk(this).find(n => sel.startsWith('.')
        ? (n.className || '').split(' ').includes(sel.slice(1)) : n.id === sel.slice(1)) || null; }
      showModal() { this.open = true; }
      close() { if (this.open) { this.open = false; this.dispatch('close'); } }
      focus() {}
      scrollIntoView() {}
      reset() { for (const n of walk(this)) { if ('value' in n) n.value = ''; n.checked = false; } }
    }
    const walk = root => [root, ...root.children.flatMap(c => walk(c))];
    const body = new FakeEl('body');
    const toolbar = new FakeEl('div'); toolbar.className = 'library-toolbar';
    const addBook = new FakeEl('button'); addBook.id = 'add-book';
    body.append(addBook, toolbar);
    const audios = [];
    class FakeAudio {
      constructor() { this.paused = true; this.currentTime = 0; this.duration = 0;
        this.readyState = 0; this.listeners = {}; this.attrs = {}; audios.push(this); }
      addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
      dispatch(k) { for (const fn of this.listeners[k] || []) fn({ target: this }); }
      pause() { this.paused = true; } // pause event is async in browsers: not fired here
      play() { this.paused = false; return Promise.resolve(); }
      load() {}
      removeAttribute(k) { delete this.attrs[k]; if (k === 'src') this.src = undefined; }
      getAttribute(k) { return k === 'src' ? (this.src || null) : null; }
    }
    let owner = {};
    const saves = [];
    let loadImpl = async () => [];
    let saveImpl = async () => {};
    globalThis.window = { ThingsLinkAudioStore: {
      owner: () => owner,
      load: who => loadImpl(who),
      save: async entries => { saves.push(JSON.parse(JSON.stringify(entries))); await saveImpl(); } } };
    globalThis.document = {
      body, readyState: 'complete',
      createElement: tag => new FakeEl(tag),
      createTextNode: text => { const n = new FakeEl('#text'); n.textContent = text; return n; },
      getElementById: id => walk(body).find(n => n.id === id) || null,
      querySelector: sel => body.querySelector(sel),
      addEventListener() {} };
    globalThis.Audio = FakeAudio;
    const tick = () => new Promise(r => setImmediate(r));
    const api = L.mount();
    const $ = id => globalThis.document.getElementById(id);


    const open = async (title) => {
      await $('add-by-link').onclick(); await tick();
      $('link-audio-url').value = 'https://example.org/book.mp3';
      $('link-audio-url').dispatch('input');
      $('link-audio-title').value = title; $('link-audio-title').dispatch('input');
      $('link-audio-rights').checked = true; $('link-audio-rights').dispatch('change');
    };
    api.refresh(); await tick();
    await open('First');
    let finish;
    saveImpl = () => new Promise(r => { finish = r; });
    const held = $('link-audio-save').onclick();
    api.reset(); owner = {};
    api.refresh(); await tick(); await open('Second');
    finish(); await held;
    assert.equal($('link-audio-dialog').open, true);
    assert.equal($('link-audio-title').value, 'Second');
    assert.equal($('link-audio-rights').checked, true);
    assert.equal($('link-audio-player').open, false);
    saveImpl = async () => {};
    await $('link-audio-save').onclick();
    assert.equal($('link-audio-dialog').open, false);
    assert.equal($('link-audio-player').open, true);
    assert.equal($('la-title').textContent, 'Second');
    // A subsequent form edit is not dismissed by an earlier save.
    api.reset(); owner = {};
    api.refresh(); await tick(); await open('Third');
    saveImpl = () => new Promise(r => { finish = r; });
    const editHeld = $('link-audio-save').onclick();
    $('link-audio-title').value = 'Fourth'; $('link-audio-title').dispatch('input');
    finish(); await editHeld;
    assert.equal($('link-audio-dialog').open, true);
    assert.equal($('link-audio-title').value, 'Fourth');
    // Failed save preserves inputs and does not show an unsaved entry.
    saveImpl = async () => { throw new Error('synthetic disk failure'); };
    await $('link-audio-save').onclick();
    assert.equal($('link-audio-dialog').open, true);
    assert.match($('link-audio-error').textContent, /Could not save/);
    assert.equal(api._test().entries.some(e => e.title === 'Fourth'), false);
    // Late consent receipt cannot overwrite the next player's status.
    api.reset(); owner = {};
    loadImpl = async () => [{url:'https://example.org/a.mp3', title:'Consent First'}];
    saveImpl = async () => {};
    api.refresh(); await tick();
    walk($('link-audio-cards')).find(n => n.textContent === 'Listen').onclick();
    saveImpl = () => new Promise(r => { finish = r; });
    const consentHeld = $('la-consent').onclick();
    api.reset(); owner = {};
    loadImpl = async () => [{url:'https://other.example/b.mp3', title:'Consent Second'}];
    saveImpl = async () => {};
    api.refresh(); await tick();
    walk($('link-audio-cards')).find(n => n.textContent === 'Listen').onclick();
    const before = $('la-msg').textContent;
    finish(); await consentHeld;
    assert.equal($('la-msg').textContent,before);
    assert.equal($('la-title').textContent,'Consent Second');
    // Same-owner view changes cannot leave an uncommitted consent on A.
    api.reset(); owner = {};
    loadImpl = async () => [
      {url:'https://example.org/a.mp3', title:'Book A'},
      {url:'https://other.example/b.mp3', title:'Book B'}];
    saveImpl = async () => {};
    api.refresh(); await tick();
    const listenAt = i => walk($('link-audio-cards')).filter(n => n.textContent === 'Listen')[i].onclick();
    listenAt(0); await tick();
    let fail;
    saveImpl = () => new Promise((resolve,reject) => { fail = reject; });
    const failedConsent = $('la-consent').onclick();
    const rejectFirst = fail;
    saveImpl = async () => {};
    listenAt(1); await tick();
    const beforeB = $('la-msg').textContent;
    rejectFirst(new Error('synthetic failed consent')); await failedConsent; await tick();
    assert.equal($('la-title').textContent, 'Book B');
    assert.equal($('la-msg').textContent, beforeB);
    assert.equal(L.canPlayHere(api._test().entries[0]),false);
    listenAt(0); await tick();
    assert.equal($('la-consent-row').hidden,false);
    // Successful A consent, then B's queued save, must retain the committed receipt.
    saveImpl = () => new Promise(resolve => { finish = resolve; });
    const count = saves.length;
    const accepted = $('la-consent').onclick();
    assert.equal(L.canPlayHere(api._test().entries[0]),false);
    const resolveConsent = finish;
    saveImpl = async () => {};
    listenAt(1); await tick();
    assert.equal(saves.length,count + 1,'B save waits behind consent receipt');
    const beforeAccepted = $('la-msg').textContent;
    resolveConsent(); await accepted; await tick();
    assert.equal($('la-msg').textContent,beforeAccepted);
    assert.equal($('la-title').textContent,'Book B');
    assert.equal(L.canPlayHere(api._test().entries[0]),true);
    assert.equal(saves.at(-1)[0].rights,'confirmed-by-user');
    console.log('link receipt ownership PASS');
})().catch(e => { console.error(e); process.exitCode=1; });
