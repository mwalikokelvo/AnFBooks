// Optional at capture; never retain book text in this view.
export function mount(host, mark, current, save) {
  const app = document.getElementById('app');
  const dialog = document.getElementById('reader-dialog');
  const unlocked = () => !!app && !app.hidden && !app.inert && dialog.open;
  if (!current() || !unlocked()) return;
  host.replaceChildren();
  const group = document.createElement('span');
  group.textContent = 'Why save this? Optional.';
  host.append(group);
  for (const label of ['Remember', 'Quote', 'Question', 'Skip']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = label;
    button.onclick = () => {
      if (!host.contains(button) || !current() || !unlocked()) return;
      host.replaceChildren();
      if (label !== 'Skip') {
        mark.intent = label.toLowerCase();
        save();
      }
    };
    host.append(button);
  }
}
