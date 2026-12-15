'use strict';
/* Ask about this book — three-tier assistant slice.
   Tier 1 (default): local extractive answer. Nothing leaves the device.
   Tier 2 (optional, opt-in per question): the user's own key to a Tier A
   provider only (no-training terms), or their own loopback gateway.
   Tier B providers (train on prompts / human review) are refused for
   private book text. No key is bundled, and none is stored by this code. */
(function (root) {
  const STOP = new Set('the a an and or of to in is was were are be been it its this that with as at by for on from who whom what when where why how which did does do had has have he she they his her their him them you your i me my we our not but so if then than too very can will would there here about into over after before'.split(' '));
  const TIER_A_HOSTS = ['api.groq.com', 'api.cerebras.ai', 'openrouter.ai'];
  const PRIVACY_LABEL = 'Local answer: nothing leaves this device. Optional cloud: only with your own key, only to a Tier A provider (Groq, Cerebras, or OpenRouter with training opt-out on) or your own loopback gateway. Providers that train on prompts are refused for book text. Your key is never stored.';

  function terms(question) {
    return [...new Set(String(question || '').toLowerCase().match(/[\p{L}\p{N}']+/gu) || [])]
      .filter(w => w.length > 2 && !STOP.has(w));
  }

  /* chapters: [{title, paras:[text]}] already limited by the caller to what
     the user has read (spoiler-safe). Returns cited passages, best first. */
  function extractive(chapters, question, limit = 3) {
    const wanted = terms(question);
    if (!wanted.length || !Array.isArray(chapters)) return { answer: 'Ask with names or words from the book — that question has nothing to search for.', citations: [], terms: wanted };
    const scored = [];
    chapters.forEach((chapter, ci) => {
      (chapter.paras || []).forEach((text, pi) => {
        const lower = String(text || '').toLowerCase();
        let score = 0;
        for (const w of wanted) {
          let at = lower.indexOf(w);
          while (at !== -1) { score += 1; at = lower.indexOf(w, at + w.length); }
        }
        if (score) scored.push({ chapter: ci, passage: pi, title: chapter.title || `Chapter ${ci + 1}`, text: String(text).trim().slice(0, 600), score });
      });
    });
    scored.sort((a, b) => b.score - a.score || a.chapter - b.chapter || a.passage - b.passage);
    const citations = scored.slice(0, Math.max(1, limit));
    const answer = citations.length
      ? `From what you have read so far: ${citations.map(c => `“${c.text}” (${c.title})`).join(' ')}`
      : 'No passage you have read so far matches that question. Try names or words from the book.';
    return { answer, citations, terms: wanted };
  }

  /* Only Tier A https hosts, or a loopback gateway the user runs. */
  function checkEndpoint(endpoint) {
    let url;
    try { url = new URL(String(endpoint || '')); } catch { return { ok: false, reason: 'Enter a valid endpoint URL.' }; }
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '::1') {
      if (url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port === '3001') return { ok: true, loopback: true, url: url.href };
      return { ok: false, reason: 'Loopback gateway must be exactly http://127.0.0.1:3001 (the only loopback origin this app may contact).' };
    }
    if (url.protocol !== 'https:') return { ok: false, reason: 'Cloud endpoints must use https.' };
    if (!TIER_A_HOSTS.includes(url.hostname)) {
      return { ok: false, reason: 'Refused: private book text goes only to Tier A providers (Groq, Cerebras, OpenRouter with training opt-out on) or your own loopback gateway.' };
    }
    return { ok: true, loopback: false, url: url.href };
  }

  /* OpenAI-compatible chat call with the user's own key. fetchImpl is
     injectable so tests mock the network; no real call happens by default. */
  async function askCloud({ endpoint, key, model, question, citations, fetchImpl } = {}) {
    const checked = checkEndpoint(endpoint);
    if (!checked.ok) throw new Error(checked.reason);
    if (!checked.loopback && !String(key || '').trim()) throw new Error('Add your own provider key first. No key is bundled or stored.');
    if (!String(model || '').trim()) throw new Error('Choose a model name for your provider.');
    const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!doFetch) throw new Error('Network is unavailable in this app build.');
    const context = (citations || []).map(c => `[${c.title}] ${c.text}`).join('\n\n').slice(0, 6000);
    const abort = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = abort ? setTimeout(() => abort.abort(), 30000) : null;
    let response;
    try { response = await doFetch(checked.url, { ...(abort ? { signal: abort.signal } : {}),
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({
        model: String(model).trim(),
        ...(new URL(checked.url).hostname === 'openrouter.ai' ? { provider: { data_collection: 'deny' } } : {}),
        messages: [
          { role: 'system', content: 'Answer only from the book passages provided. If they do not answer, say so. Cite the chapter title.' },
          { role: 'user', content: `Passages:\n${context}\n\nQuestion: ${String(question || '').slice(0, 500)}` },
        ],
      }),
    }); } catch { throw new Error('Provider request timed out or could not connect. Your local answer above still stands.'); }
    finally { if (timer) clearTimeout(timer); }
    if (!response || !response.ok) throw new Error(`Provider request failed${response ? ` (${response.status})` : ''}. Your local answer above still stands.`);
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('Provider returned no answer. Your local answer above still stands.');
    return String(text).slice(0, 4000);
  }

  const api = { terms, extractive, checkEndpoint, askCloud, TIER_A_HOSTS, PRIVACY_LABEL };
  root.ThingsAskBook = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
