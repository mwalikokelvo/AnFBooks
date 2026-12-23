'use strict';
const ThingsUpdate = (() => {
  const parse = value => typeof value === 'string' &&
    /^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})(?![\s\S])/.test(value) ?
    value.split('.').map(Number) : null;
  function message(current, latest) {
    const here = parse(current), there = parse(latest);
    if (!here || !there) return 'Could not check GitHub. You can try again.';
    const difference = there.map((part, i) => part - here[i]).find(Boolean) || 0;
    return difference > 0 ? `GitHub lists a newer stable version, ${latest}. No installer was downloaded or run.` :
      'GitHub does not list a newer stable version.';
  }

  function mount() {
    const desktop = globalThis.ThingsBookDesktop;
    const android = !!globalThis.ThingsBookAndroid;
    if (!android && typeof desktop?.checkRelease !== 'function') return;
    const footer = document.querySelector('#app footer');
    if (!footer) return;
    const current = desktop?.version || document.querySelector('meta[name="app-version"]')?.content;
    const area = document.createElement('div');
    area.className = 'release-check';
    const action = document.createElement(android ? 'a' : 'button');
    if (android) action.href = '/update-metadata';
    else action.type = 'button';
    action.className = 'secondary';
    action.textContent = 'Check GitHub for a newer release';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    let pending = false, timeout;
    function complete(latest) {
      if (!pending) return;
      clearTimeout(timeout);
      pending = false;
      action.removeAttribute('aria-disabled');
      status.textContent = message(current, latest);
    }
    if (android) globalThis.ThingsUpdateAndroid = complete;
    action.addEventListener('click', event => {
      if (!event.isTrusted || pending || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
        event.preventDefault(); return;
      }
      pending = true;
      action.setAttribute('aria-disabled', 'true');
      status.textContent = 'Checking GitHub…';
      if (android) {
        // Leave the plain link's navigation gesture intact; native code
        // consumes it and never navigates the WebView or opens a browser.
        timeout = setTimeout(() => complete(null), 6500);
      } else {
        Promise.resolve().then(() => desktop.checkRelease()).then(complete, () => complete(null));
      }
    });
    action.addEventListener('auxclick', event => event.preventDefault());
    area.append(action, status);
    footer.after(area);
  }
  if (typeof document !== 'undefined' && typeof module === 'undefined') mount();
  return Object.freeze({ message });
})();
if (typeof module !== 'undefined') module.exports = ThingsUpdate;
