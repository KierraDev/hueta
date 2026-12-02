import './no-copy.css';

const editable = 'input, textarea, [contenteditable]:not([contenteditable="false"])';

function preventPageCopy(event) {
  const target = event.target instanceof Element ? event.target : document.activeElement;
  if (!target?.closest(editable)) event.preventDefault();
}

for (const name of ['contextmenu', 'dragstart', 'copy', 'cut', 'selectstart']) {
  document.addEventListener(name, preventPageCopy);
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    for (const name of ['contextmenu', 'dragstart', 'copy', 'cut', 'selectstart']) {
      document.removeEventListener(name, preventPageCopy);
    }
  });
}
