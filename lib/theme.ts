export const themes = ["current", "ink", "teal", "plum"] as const;
export type Theme = (typeof themes)[number];
export const themeStorageKey = "memory-bank-theme";

// Runs synchronously in <head>, before the body can paint. Storage access can
// throw in private/locked-down browsers; URL selection must still work there.
export const themeBootstrap = `(() => {
  const themes = ${JSON.stringify(themes)};
  const params = new URLSearchParams(location.search);
  let saved;
  try { saved = localStorage.getItem(${JSON.stringify(themeStorageKey)}); } catch {}
  const requested = params.get('theme');
  const theme = themes.includes(requested) ? requested : themes.includes(saved) ? saved : 'ink';
  document.documentElement.dataset.theme = theme;
  if (params.has('theme')) document.documentElement.dataset.themePreview = 'true';
})();`;
