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
// (A font is downloaded only when a theme that uses it is shown.)

export interface Theme {
  id: string;
  name: string;
  about: string;
  dark: boolean;
}

export const THEMES: Theme[] = [
  { id: 'byrne', name: 'Byrne', about: "The red, yellow and blue of Oliver Byrne's coloured Euclid (1847)", dark: false },
  { id: 'chalk', name: 'Chalkboard', about: 'Chalk on a green slate', dark: true },
  { id: 'clay', name: 'Clay tablet', about: 'Fired clay and lapis, after Plimpton 322, a Babylonian table of Pythagorean triples', dark: false },
  { id: 'blueprint', name: 'Blueprint', about: "A draughtsman's sheet: white lines on cyanotype blue", dark: true },
];

export const THEME_KEY = 'cppmath-ui:theme';

/** The theme with this id, or Byrne, the default. */
export const resolve = (id: string | null): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme.id;
  document.documentElement.style.colorScheme = theme.dark ? 'dark' : 'light';
  document.body.setAttribute('theme', theme.dark ? 'dark' : 'light'); // MathLive's own light or dark
}
