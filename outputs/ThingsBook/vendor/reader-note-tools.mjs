// Preserve the timeline's existing reader-open loading order; keep the
// note-integrity core and UI independently loaded on demand as well.
function loadPair(coreName, uiName) {
  const core = document.createElement('script');
  core.src = 'vendor/' + coreName;
  core.onload = () => {
    const ui = document.createElement('script');
    ui.src = 'vendor/' + uiName;
    document.head.append(ui);
  };
  document.head.append(core);
}
loadPair('passage-timeline.js', 'passage-timeline-ui.js');
loadPair('note-integrity.js', 'note-integrity-ui.js');
