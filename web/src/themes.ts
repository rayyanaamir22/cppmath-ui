// The page's looks, each taken from a way mathematics has been written down. styles.css holds their colours and type.
import '@fontsource/jetbrains-mono/800.css'; // the wordmark and Go, in every theme
import '@fontsource/jost/400.css';
import '@fontsource/jost/600.css';
import '@fontsource/caveat/700.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/marcellus/400.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/architects-daughter/400.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/orbitron/700.css';
import '@fontsource/exo-2/400.css';
import '@fontsource/exo-2/600.css';
// (A font is downloaded only when a theme that uses it is shown.)

export interface Theme {
  id: string;
  name: string;
  about: string;
  dark: boolean;
}

export const THEMES: Theme[] = [
  { id: 'euclid', name: 'Euclid', about: "The red, yellow and blue of Oliver Byrne's coloured Euclid (1847)", dark: false },
  { id: 'chalk', name: 'Chalkboard', about: 'Chalk on a green slate', dark: true },
  { id: 'babylon', name: 'Babylon', about: 'Fired clay and lapis, after Plimpton 322, a Babylonian table of Pythagorean triples', dark: false },
  { id: 'blueprint', name: 'Blueprint', about: "A draughtsman's sheet: white lines on cyanotype blue", dark: true },
  { id: 'grid', name: 'Grid', about: 'Polished black, with shapes drawn in lit cyan lines', dark: true },
];

export const THEME_KEY = 'cppmath-ui:theme';

/** Earlier names of themes, so a choice saved under one is kept. */
const RENAMED: Record<string, string> = { byrne: 'euclid', clay: 'babylon', tron: 'grid' };

/** The theme with this id (or an earlier name of it), or Euclid, the default. */
export const resolve = (id: string | null): Theme => {
  const current = id && (RENAMED[id] ?? id);
  return THEMES.find((t) => t.id === current) ?? THEMES[0];
};

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme.id;
  document.documentElement.style.colorScheme = theme.dark ? 'dark' : 'light';
  document.body.setAttribute('theme', theme.dark ? 'dark' : 'light'); // MathLive's own light or dark
}
