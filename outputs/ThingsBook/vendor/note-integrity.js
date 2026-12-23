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
    const doi = ref.match(/(?:doi:\s*|doi\.org\/)?(10\.\S+)/i);
    if (doi) {
      const id = doi[1].replace(/[.,;)\]]+$/, '');
      return /^10\.\d{4,9}\/[^\s]+$/.test(id)
        ? { ok: true, reason: 'DOI shape parses. Existence not checked — open it to confirm.' }
        : { ok: false, reason: '"' + id + '" does not match the supported DOI shape; check the formatting.' };
    }
    const arxiv = ref.match(/arXiv:\s*(\S+)/i);
    if (arxiv) {
      const id = arxiv[1].replace(/[.,;)\]]+$/, '');
      if (!/^\d{4}\.\d{4,5}(v\d+)?$/.test(id))
        return { ok: false, reason: '"arXiv:' + id + '" does not match the supported modern arXiv shape (YYMM.NNNNN); older identifiers may differ.' };
      const month = Number(id.slice(2, 4));
      if (month < 1 || month > 12)
        return { ok: false, reason: '"arXiv:' + id + '" has month ' + id.slice(2, 4) + ', which does not exist.' };
      return { ok: true, reason: 'arXiv id shape parses. Existence not checked — open it to confirm.' };
    }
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
      else flags.push({ kind: 'reference-format', sentence: 0, evidence: line, reason: r.reason, confidence: 'medium' });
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
