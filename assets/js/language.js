export function setupLanguageSwitcher() {
  const switcher = document.querySelector('.language-switcher');
  if (!switcher) return;

  const summary = switcher.querySelector('summary');
  document.addEventListener('pointerdown', event => {
    if (switcher.open && !switcher.contains(event.target)) switcher.open = false;
  });

  switcher.addEventListener('focusout', event => {
    if (event.relatedTarget && !switcher.contains(event.relatedTarget)) {
      switcher.open = false;
    }
  });

  switcher.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !switcher.open) return;
    event.preventDefault();
    switcher.open = false;
    summary.focus();
  });
}
