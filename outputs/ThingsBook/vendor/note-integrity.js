'use strict';
/* Note & source integrity: sentence-level evidence for a note you
   plan to quote or cite. Flags long quotes with no source named,
   claims with no page/source, and reference lines whose identifier
   shape does not match a supported format. This is not a plagiarism or AI detector
   and never judges who wrote anything — detectors are not proof.
   Local pattern check, English cues only; existence of a source
   cannot be verified on-device and is never claimed. */
window.NoteIntegrity = (() => {
  const LIMITS = 'Not proof of anything. Local pattern check, English cues only: ' +
    'it cannot tell who wrote a sentence or verify that a source exists. ' +
    'Every flag is "look here", with the sentence shown — never a verdict.';
  const CITATION = /(\([A-Z][A-Za-z'’.-]+(?:\s+(?:&|and)\s+[A-Z][A-Za-z'’.-]+)?,?\s*(?:19|20)\d{2}[a-z]?\)|\[\d{1,3}\]|doi:\s*10\.\d{4,9}\/\S+|https?:\/\/\S+|arXiv:\d{4}\.\d{4,5}|\(p{1,2}\.\s*\d+\)|\bp{1,2}\.\s*\d+\b)/i;
  const FACT_CUE = /(\b\d+(?:\.\d+)?\s?%|\bstud(?:y|ies)\s+(?:show|found|suggest)|\bresearch\s+(?:shows|finds|suggests)|\baccording to\b|\bstatistics\b|\bsurvey\b)/i;
  const QUOTE = /[“"]([^“”"]{40,})[”"]/;
  const PAGE_CUE = /\b(?:pp?\.|pages?|loc(?:ation)?\.?|chapter|ch\.)\s*\d+/i;

  function splitSentences(text) {
    const pieces = String(text || '').replace(/\s+/g, ' ')
      .split(/(?<=[.!?])\s+(?=[A-Z0-9“"'(])/);
    const sentences = [];
    let open = false, parentheses = 0, pending = '';
    for (const piece of pieces) {
      pending += (pending ? ' ' : '') + piece.trim();
      for (const char of piece) {
        if (char === '“') open = true;
        else if (char === '”') open = false;
        else if (char === '"') open = !open;
        else if (!open && char === '(') parentheses++;
        else if (!open && char === ')') parentheses = Math.max(0, parentheses - 1);
      }
      if (!open && !parentheses && pending.trim() && !/\b(?:pp?|loc|ch)\.$/i.test(pending)) {
        sentences.push(pending); pending = '';
      }
    }
    if (pending.trim()) sentences.push(pending);
    return sentences;
  }

  function checkReference(raw) {
    const ref = String(raw || '').trim();
    if (!ref) return { ok: false, reason: 'Empty reference.' };
    // Inspect each explicit identifier rather than falling through to a
    // year/ordinary link or accepting a valid first ID as proof of the rest.
    const labels = [...ref.matchAll(/(?:\bdoi:\s*(?:(?:https?:\/\/)?(?:dx\.)?doi\.org\/)?|\b(?:https?:\/\/)?(?:dx\.)?doi\.org\/|\barXiv:\s*(?:(?:https?:\/\/)?arxiv\.org\/(?:abs|pdf)\/)?|\b(?:https?:\/\/)?arxiv\.org\/(?:abs|pdf)\/)/gi)];
    const identifiers = labels.map((label, index) => {
      const tail = ref.slice(label.index + label[0].length, labels[index + 1]?.index ?? ref.length);
      const id = (tail.trim().match(/^\S+/)?.[0] || '').replace(/[.,;)\]]+$/, '');
      return { doi: /doi/i.test(label[0]), id };
    });
    const bare = ref.match(/^(10\.\S+)/);
    if (bare) identifiers.unshift({ doi: true, id: bare[1].replace(/[.,;)\]]+$/, '') });
    // A slash-delimited bare DOI is an identifier cue wherever it occurs.
    // Do not interpret an ordinary decimal number as another DOI.
    for (const match of ref.matchAll(/(?:^|[\s(\[])(10\.[^\s/]+\/\S*)/g)) {
      const id = match[1].replace(/[.,;)\]]+$/, '');
      if (!identifiers.some(item => item.doi && item.id === id)) identifiers.push({ doi: true, id });
    }
    let unsupported = false;
    for (const {doi, id: rawId} of identifiers) {
      if (doi) {
        if (!/^10\.\d{4,9}\/[^\s]+$/.test(rawId))
          return { ok: false, reason: 'An explicit DOI does not match the supported shape. Check the source reference.' };
        continue;
      }
      const id = rawId.replace(/\.pdf$/i, '');
      if (/^[a-z-]+(?:\.[a-z]{2})?\/\d{7}(?:v\d+)?$/i.test(id)) {
        unsupported = true;
        continue;
      }
      if (!/^\d{4}\.\d{4,5}(v\d+)?$/.test(id))
        return { ok: false, reason: 'An explicit arXiv ID does not match the supported modern shape (YYMM.NNNNN). Check the source.' };
      const month = Number(id.slice(2, 4));
      if (month < 1 || month > 12)
        return { ok: false, reason: 'An explicit arXiv ID has a month outside 01–12. Check the source.' };
    }
    if (unsupported)
      return { ok: false, unsupported: true, reason: 'A legacy arXiv identifier format is not checked here. This is not an invalid-ID finding.' };
    if (identifiers.length)
      return { ok: true, reason: 'Explicit identifier shape(s) parse. Existence not checked — open the source to confirm.' };
    const year = ref.match(/\b(19|20)\d{2}\b/);
    if (year && Number(year[0]) > new Date().getFullYear())
      return { ok: false, reason: 'Year ' + year[0] + ' is in the future; check the date or forthcoming publication status.' };
    if (!year && !/https?:\/\//.test(ref))
      return { ok: false, reason: 'No year or link recognized — check whether this reference needs more detail.' };
    return { ok: true, reason: 'Has a year or link. Shape only; open the source to confirm it exists and says this.' };
  }

  /* note: the text you plan to use. source: {title, author, page}
     as you recorded them — empty fields are themselves evidence. */
  function checkNote(note, source, references) {
    const sentences = splitSentences(note);
    const flags = [];
    const hasSource = !!(source && String(source.title || '').trim());
    const hasPage = !!(source && String(source.page || '').trim());
    sentences.forEach((sentence, i) => {
      const cited = CITATION.test(sentence);
      if (QUOTE.test(sentence) && !cited && !hasSource)
        flags.push({ kind: 'uncited-quote', sentence: i + 1, evidence: sentence, confidence: 'medium',
          reason: 'Long quoted passage and no source named. Record the book/author before you use it.' });
      else if (QUOTE.test(sentence) && (cited || hasSource) && !hasPage && !PAGE_CUE.test(sentence))
        flags.push({ kind: 'missing-page', sentence: i + 1, evidence: sentence, confidence: 'medium',
          reason: 'Quote has a source cue but no page or location recognized here. Record one if available.' });
      else if (FACT_CUE.test(sentence) && !cited && !hasSource)
        flags.push({ kind: 'uncited-claim', sentence: i + 1, evidence: sentence, confidence: 'medium',
          reason: 'Reads as a factual claim with no citation and no source recorded.' });
    });
    if (sentences.length && !hasSource)
      flags.push({ kind: 'missing-source', sentence: 0, evidence: sentences[0], confidence: 'low',
        reason: 'No source title recorded for this note. Future-you will not remember where it came from.' });
    const referencesOk = [];
    for (const line of String(references || '').split('\n').map(s => s.trim()).filter(Boolean)) {
      const r = checkReference(line);
      if (r.ok) referencesOk.push(line);
      else flags.push({ kind: r.unsupported ? 'reference-unsupported' : 'reference-format', sentence: 0,
        evidence: line, reason: r.reason, confidence: r.unsupported ? 'low' : 'medium' });
    }
    return { sentences, flags, referencesOk, limits: LIMITS };
  }

  function receipt(report, dateLabel) {
    const lines = ['## Note & source integrity · ' + dateLabel, '', '> ' + report.limits, '',
      report.sentences.length + ' sentence(s) checked locally. ' + report.flags.length +
      ' flag(s) to look at; ' + report.referencesOk.length +
      ' reference(s) parse by shape (existence not checked).', ''];
    for (const f of report.flags)
      lines.push('- **' + f.kind + '** (' + f.confidence + ' confidence' +
        (f.sentence ? ', sentence ' + f.sentence : '') + '): ' + f.reason, '  > ' + f.evidence);
    if (!report.flags.length)
      lines.push('- No flags. That means no pattern matched — not that the note is proven clean.');
    return lines.join('\n') + '\n';
  }

  return { checkNote, checkReference, splitSentences, receipt, LIMITS };
})();
