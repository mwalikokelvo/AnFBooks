'use strict';
/* Mobile forms: persistent labels (never placeholder-only), inline plain
   errors under the box, DOB as number-pad mask + age echo, not a calendar.
   Shared CSS carries 16px text, segmented toggles, thumb-pinned Save. */
(function () {
  var seq = 0, scanning = false;
  var SKIP = { hidden: 1, file: 1, range: 1, checkbox: 1, radio: 1, color: 1, submit: 1, button: 1, reset: 1, image: 1 };
  function text(el) {
    var lab = el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
    var visible = (lab && lab.textContent.trim()) || (el.closest('label') || {}).textContent;
    return ((visible && visible.trim()) || el.getAttribute('aria-label') || el.placeholder || el.name || el.id || 'Field')
      .replace(/[…\s]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Field';
  }
  function labelled(el) {
    var wrap = el.closest('label');
    if (wrap && wrap.textContent.replace(/[⌕\s]/g, '').length > 1) return true;
    var lab = el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
    if (lab && lab.textContent.trim()) return true;
    var prev = el.previousElementSibling;
    return !!(prev && prev.tagName === 'LABEL' && prev.textContent.trim());
  }
  function ensureLabel(el) {
    if (SKIP[el.type] || el.readOnly || el.dataset.mobileLabelled) return;
    el.dataset.mobileLabelled = '1';
    if (labelled(el)) return;
    if (!el.id) el.id = 'mobile-field-' + (++seq);
    var lab = document.createElement('label');
    lab.className = 'field-label'; lab.htmlFor = el.id; lab.textContent = text(el);
    el.before(lab);
  }
  function isDob(el) {
    var s = [el.id, el.name, el.getAttribute('aria-label'), el.placeholder, el.dataset.dob ? 'dob' : ''].join(' ');
    var wrap = el.closest('label'); if (wrap) s += ' ' + wrap.textContent;
    return /\b(dob|date of birth|birth ?date|birthday)\b/i.test(s);
  }
  function ageEcho(el) {
    var out = el.nextElementSibling;
    if (!out || !out.classList.contains('field-age')) {
      out = document.createElement('span'); out.className = 'field-age';
      out.setAttribute('role', 'status'); el.after(out);
    }
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(el.value);
    if (!m) { out.textContent = el.value ? 'Use MM/DD/YYYY.' : ''; return; }
    var born = new Date(+m[3], +m[1] - 1, +m[2]), now = new Date();
    if (born.getMonth() !== +m[1] - 1 || born.getDate() !== +m[2] || born > now) {
      out.textContent = 'That date does not look right.'; return;
    }
    var age = now.getFullYear() - born.getFullYear();
    if (now < new Date(now.getFullYear(), born.getMonth(), born.getDate())) age--;
    out.textContent = 'Age ' + age + '.';
  }
  function ensureDob(el) {
    if (!isDob(el) || el.dataset.mobileDob) return;
    el.dataset.mobileDob = '1'; el.type = 'text'; el.inputMode = 'numeric';
    el.autocomplete = 'bday'; el.placeholder = 'MM/DD/YYYY'; el.maxLength = 10;
    el.addEventListener('input', function () {
      var d = el.value.replace(/\D/g, '').slice(0, 8);
      el.value = d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4)
        : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
      ageEcho(el);
    });
    var iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(el.value || '');
    if (iso) el.value = iso[2] + '/' + iso[3] + '/' + iso[1];
    if (el.value) ageEcho(el);
  }
  function scan(root) {
    if (scanning || !root || (root.nodeType !== 1 && root !== document)) return;
    if (root !== document && !/^(INPUT|SELECT|TEXTAREA)$/.test(root.tagName || '')
      && !(root.querySelector && root.querySelector('input,select,textarea'))) return;
    scanning = true;
    try {
      document.querySelectorAll('label.field-label').forEach(function (lab) {
        var el = lab.htmlFor && document.getElementById(lab.htmlFor);
        if (!el || lab.nextElementSibling !== el) { if (el) delete el.dataset.mobileLabelled; lab.remove(); }
      });
      var els = root.querySelectorAll ? root.querySelectorAll('input,select,textarea') : [];
      els.forEach(function (el) { ensureDob(el); ensureLabel(el); });
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(root.tagName || '')) { ensureDob(root); ensureLabel(root); }
    } finally { scanning = false; }
  }
  function clearError(el) {
    if (!el.id || !el.parentElement) return;
    el.removeAttribute('aria-invalid');
    var err = el.parentElement.querySelector(':scope > .field-error[data-for="' + CSS.escape(el.id) + '"]');
    if (err) err.remove();
    var described = (el.getAttribute('aria-describedby') || '').split(/\s+/)
      .filter(function (id) { return id && id !== el.id + '-error'; }).join(' ');
    if (described) el.setAttribute('aria-describedby', described); else el.removeAttribute('aria-describedby');
  }
  document.addEventListener('invalid', function (event) {
    var el = event.target; event.preventDefault();
    if (!el.id) el.id = 'mobile-field-' + (++seq);
    clearError(el);
    var err = document.createElement('p');
    err.className = 'field-error'; err.dataset.for = el.id; err.id = el.id + '-error';
    err.setAttribute('role', 'alert');
    err.textContent = el.validity.valueMissing ? 'Enter ' + text(el).toLowerCase() + '.'
      : el.type === 'url' ? 'Enter a full web address, starting with https://.'
      : el.type === 'email' ? 'Enter an email address like name@example.com.'
      : 'Check this box and try again.';
    var anchor = el.nextElementSibling && el.nextElementSibling.classList.contains('field-age')
      ? el.nextElementSibling : el;
    anchor.after(err); el.setAttribute('aria-invalid', 'true');
    el.setAttribute('aria-describedby',
      [el.getAttribute('aria-describedby'), err.id].filter(Boolean).join(' '));
    if (el.form && !el.form.dataset.mobileErrorFocus) {
      el.form.dataset.mobileErrorFocus = '1'; el.focus();
      setTimeout(function () { if (el.form) delete el.form.dataset.mobileErrorFocus; }, 0);
    }
  }, true);
  ['input', 'change'].forEach(function (name) {
    document.addEventListener(name, function (e) { clearError(e.target); }, true);
  });
  function start() {
    scan(document);
    new MutationObserver(function (records) {
      if (!scanning) records.forEach(function (r) { r.addedNodes.forEach(scan); });
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.ThingsMobileForms = { scan: scan, ageEcho: ageEcho };
})();
