/* Explicit-content gate: no blind playback.
   Lesson adopted Dec 26, 2026 from a "blind reaction" video: a cheerful
   Christmas song turned out to be an explicit AI parody, and the listener
   only found out mid-play. Read-aloud must never do that to the user:
   scan the text on this device before speaking, label what was found in
   plain words, and let the user choose before a word is spoken.
   Counts only — matched words are never stored, shown, or sent anywhere.
   Original code, no dependencies, no network. */
(function (root) {
  'use strict';
  // Strong profanity and explicit sexual terms. Word-boundary matched so
  // ordinary words containing these letters (class, passage, sexton) pass.
  var STRONG = ['fuck', 'fucking', 'fucker', 'motherfucker', 'shit', 'bullshit',
    'bitch', 'bastard', 'prick', 'dick', 'cock', 'pussy', 'cunt', 'whore',
    'hoe', 'slut', 'porn', 'pornographic', 'orgasm', 'masturbat', 'blowjob',
    'handjob', 'erection', 'ejaculat', 'dildo', 'vagina', 'penis'];
  var PATTERN = new RegExp('\\b(' + STRONG.join('|') + ')\\w*\\b', 'gi');
  // Light obfuscation people actually type: f*ck, f**k, sh*t, b!tch.
  var OBFUSCATED = /\b(f[\*\-_]ck|sh[\*\-_]t|b[\*\-_!]tch|d[\*\-_]ck|c[\*\-_]nt|p[\*\-_]ssy)\b/gi;

  function scan(text) {
    var raw = String(text || '');
    var strong = (raw.match(PATTERN) || []).length;
    var obfuscated = (raw.match(OBFUSCATED) || []).length;
    var count = strong + obfuscated;
    return {
      flagged: count > 0,
      count: count,
      level: count === 0 ? 'none' : (count >= 3 ? 'explicit' : 'some'),
    };
  }

  function label(result) {
    if (!result || !result.flagged) return '';
    return result.level === 'explicit'
      ? 'Explicit language detected (' + result.count + ' matches).'
      : 'Some explicit language detected (' + result.count + (result.count === 1 ? ' match' : ' matches') + ').';
  }

  // Confirmations live in memory for this session only, keyed by title.
  // Nothing about what was flagged is persisted.
  var confirmed = Object.create(null);
  function shouldWarn(result, title) {
    return !!(result && result.flagged && !confirmed[String(title || '')]);
  }
  function confirm(title) { confirmed[String(title || '')] = true; }
  function reset() { confirmed = Object.create(null); }

  var api = { scan: scan, label: label, shouldWarn: shouldWarn, confirm: confirm, reset: reset };
  root.ExplicitGate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
