/**
 * Light, dark, or as the computer has it. This script stands in the page's head and blocks it, so that the page's first
 * paint is already the right one. Light is the answer without a choice, whatever the computer says.
 *
 * The rest of the page reads the outcome from <html data-theme="light|dark">, and hears of a change by `themechange`.
 */
(() => {
  const KEPT = 'cellucid-landing-theme';
  const CHOICES = ['light', 'dark', 'system'];
  const PAPER = { light: '#fbfaf8', dark: '#090a0e' };
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice = 'light';

  // Some browsers refuse to keep anything, by a setting or in a frame. The switch then works for this visit.
  const recall = () => {
    try { return localStorage.getItem(KEPT); } catch { return null; }
  };
  const keep = () => {
    try { localStorage.setItem(KEPT, choice); } catch { /* for this visit only */ }
  };

  const apply = () => {
    const theme = choice === 'system' ? (system.matches ? 'dark' : 'light') : choice;
    for (const input of document.querySelectorAll('input[name="theme"]')) input.checked = input.value === choice;
    if (theme === root.dataset.theme) return;
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = PAPER[theme];
    document.dispatchEvent(new Event('themechange'));
  };
  const choose = (value) => {
    choice = CHOICES.includes(value) ? value : 'light';
    apply();
  };

  choose(recall());
  system.addEventListener('change', apply);
  // Another tab of this page chose.
  addEventListener('storage', (event) => event.key === KEPT && choose(event.newValue));
  document.addEventListener('change', (event) => {
    if (event.target.name !== 'theme') return;
    choose(event.target.value);
    keep();
  });
  document.addEventListener('DOMContentLoaded', () => {
    apply();
    // Colors change softly from now on; the first ones are simply there.
    requestAnimationFrame(() => root.classList.add('is-settled'));
  });
})();
