'use strict';
// In-app download reading (Dec 28 rule): catalog books download here with
// progress and pause/resume/cancel, never via a browser. Pause stops
// reading the stream (the connection back-pressures); resume continues it;
// cancel is the caller's AbortController: its signal also breaks the
// pause loop, so Cancel/timeout while paused stops at once, not on resume.
// Size is capped by the caller.
window.ThingsInAppFetch = (() => {
  async function read(response, { maxBytes, control, onProgress, signal } = {}) {
    signal?.throwIfAborted?.();
    const total = Number(response.headers?.get?.('content-length')) || 0;
    if (total && maxBytes && total > maxBytes) throw Error('That download is too large here. Your library was not changed.');
    if (!response.body?.getReader) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (maxBytes && bytes.length > maxBytes) throw Error('That download is too large here. Your library was not changed.');
      onProgress?.(bytes.length, total || bytes.length);
      return bytes;
    }
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
      while (control?.paused) {
        if (signal?.aborted) {
          try { await reader.cancel(); } catch { /* already closed */ }
          signal.throwIfAborted();
        }
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      signal?.throwIfAborted?.();
      const { done, value } = await reader.read();
      if (done) break;
      received += value.length;
      if (maxBytes && received > maxBytes) {
        try { await reader.cancel(); } catch { /* already closed */ }
        throw Error('That download is too large here (over the in-app limit). Your library was not changed.');
      }
      chunks.push(value);
      onProgress?.(received, total);
    }
    const bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return bytes;
  }
  function progressText(title, received, total) {
    const mb = value => `${(value / 1024 / 1024).toFixed(1)} MB`;
    return total
      ? `Downloading ${title} in the app… ${mb(received)} of ${mb(total)} (${Math.min(100, Math.floor(received * 100 / total))}%).`
      : `Downloading ${title} in the app… ${mb(received)} so far.`;
  }
  // Pause/resume button wired to a control object, shown only mid-download.
  function pauseButton(host, status) {
    const control = { paused: false };
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'secondary'; button.textContent = 'Pause download';
    button.onclick = () => {
      control.paused = !control.paused;
      button.textContent = control.paused ? 'Resume download' : 'Pause download';
      if (control.paused) status.textContent = 'Download paused in the app. Resume continues it; Cancel stops it.';
    };
    host.append(button);
    control.done = () => button.remove();
    return control;
  }
  return Object.freeze({ read, progressText, pauseButton });
})();
