// Page wiring: operation tabs and their fields, the math input and its keyboard, Go, and the answer.
import 'katex/dist/katex.min.css';
import { MathfieldElement } from 'mathlive';
import './styles.css';
import { layouts } from './keyboard';
import { HISTORY_KEY, fromQuery, problem as savedProblem, readHistory, remember, toQuery, type Saved } from './saved';
import { THEMES, THEME_KEY, applyTheme, resolve, type Theme } from './themes';
import { InputError, prepare, type Prepared } from './latex';
import { OPERATION_INFO, type Field } from './operations';
import { Solver } from './solver';
import { el, math, renderAnswer, tex } from './steps';
import { OPERATIONS, type Operation, type Options } from './types';

MathfieldElement.fontsDirectory = null; // MathLive uses the KaTeX fonts, which katex.min.css already loads
MathfieldElement.soundsDirectory = null;
MathfieldElement.keypressSound = null;
MathfieldElement.plonkSound = null;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tabs = $('tabs');
const form = $<HTMLFormElement>('form');
const input = $<MathfieldElement>('input');
const prompt = $('prompt');
const go = $<HTMLButtonElement>('go');
const fields = $('fields');
const examples = $('examples');
const keyboard = $('keyboard');
const toggle = $<HTMLButtonElement>('toggle-keyboard');
const status = $('status');
const result = $('result');
const themes = $('themes');
const historyList = $('history');
const historyEmpty = $('history-empty');
const clearHistory = $<HTMLButtonElement>('clear-history');

/** localStorage, which a private window or a blocked site may refuse. */
const store = {
  get: (key: string) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* kept for this visit only */ } },
};

// ---- settings: the theme -------------------------------------------------------------------------------------------

const settingsButton = $<HTMLButtonElement>('settings-button');
const settingsPanel = $('settings-panel');

function pickTheme(theme: Theme) {
  store.set(THEME_KEY, theme.id);
  applyTheme(theme);
}

const current = resolve(store.get(THEME_KEY));
for (const t of THEMES) {
  // Each option wears its own theme (data-theme), as a preview.
  const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'theme', value: t.id, checked: t.id === current.id });
  radio.id = `theme-${t.id}`;
  radio.addEventListener('change', () => pickTheme(t));
  const label = el('label', 'theme', radio, el('span', 'theme-name', t.name), el('span', 'theme-about', t.about));
  label.dataset.theme = t.id;
  themes.append(label);
}
applyTheme(current);

// The panel lists the settings (only the theme, for now); the theme opens its own list.
const settingsMenu = $('settings-menu');
const themeMenu = $('theme-menu');
const openThemes = $<HTMLButtonElement>('open-themes');
const themeCurrent = $('theme-current');
themeCurrent.textContent = current.name;

function showThemes(show: boolean) {
  settingsMenu.hidden = show;
  themeMenu.hidden = !show;
  openThemes.setAttribute('aria-expanded', String(show));
  if (show) (themes.querySelector('input:checked') as HTMLInputElement).focus();
  else openThemes.focus();
}
openThemes.addEventListener('click', () => showThemes(true));
$('close-themes').addEventListener('click', () => showThemes(false));
themes.addEventListener('change', () => { themeCurrent.textContent = resolve(store.get(THEME_KEY)).name; });

function openSettings(open: boolean) {
  settingsPanel.hidden = !open;
  settingsButton.setAttribute('aria-expanded', String(open));
  if (!open) return; // closing fades the panel as it is
  settingsMenu.hidden = false;
  themeMenu.hidden = true;
  openThemes.setAttribute('aria-expanded', 'false');
  openThemes.focus();
}
settingsButton.addEventListener('click', () => openSettings(settingsPanel.hidden !== false));

// ---- recent problems: a drawer on the left, folded into a tab -------------------------------------------------------

const RECENT_KEY = 'cppmath-ui:recent-open';
const drawer = $('recent');
const recentTab = $<HTMLButtonElement>('recent-tab');
const recentClose = $<HTMLButtonElement>('recent-close');
// Where the drawer fits beside the centred calculator, it can stay open; elsewhere it floats over it.
const roomy = matchMedia('(min-width: 1460px)');

function openRecent(open: boolean, remember = true) {
  drawer.hidden = !open;
  recentTab.hidden = open;
  recentTab.setAttribute('aria-expanded', String(open));
  if (remember && roomy.matches) store.set(RECENT_KEY, String(open));
}
recentTab.addEventListener('click', () => {
  openRecent(true);
  recentClose.focus();
});
recentClose.addEventListener('click', () => {
  openRecent(false);
  recentTab.focus();
});
// Open at the start where there is room (unless minimized there before); folded where it would cover the calculator.
const startRecent = () => openRecent(roomy.matches && store.get(RECENT_KEY) !== 'false', false);
roomy.addEventListener('change', startRecent);
startRecent();

// Escape, and a click elsewhere, close the settings, and the drawer where it covers the calculator.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!settingsPanel.hidden) {
    openSettings(false);
    settingsButton.focus();
  } else if (!drawer.hidden && !roomy.matches) {
    openRecent(false);
    recentTab.focus();
  }
});
document.addEventListener('pointerdown', (e) => {
  const target = e.target as Element;
  if (!settingsPanel.hidden && !target.closest('.settings')) openSettings(false);
  if (!drawer.hidden && !roomy.matches && !target.closest('#recent, #recent-tab')) openRecent(false);
});

// ---- operation tabs and fields ------------------------------------------------------------------------------------

let op: Operation = 'solve';
let engineReady = false;
let solving = false;
let generation = 0; // a result for an older generation is dropped

const FIELD_LABELS: Record<Field, string> = {
  var: 'Variable', lower: 'From', upper: 'To', point: 'Point', side: 'Side', order: 'Order',
};

function setUpMathField(mf: MathfieldElement) {
  mf.mathVirtualKeyboardPolicy = 'manual'; // the page shows the keyboard itself
  const noMenu = () => { mf.menuItems = []; }; // can only be set once the field is in the page
  if (mf.isConnected) noMenu();
  else mf.addEventListener('mount', noMenu, { once: true });
  // Enter, on either keyboard
  mf.addEventListener('beforeinput', (e) => {
    if ((e as InputEvent).inputType !== 'insertLineBreak') return;
    e.preventDefault();
    void submit();
  });
}

function makeField(field: Field): HTMLLabelElement {
  const label = document.createElement('label');
  label.append(FIELD_LABELS[field]);
  let control: HTMLElement;
  if (field === 'side') {
    const select = document.createElement('select');
    for (const [value, text] of [['both', 'Both sides'], ['left', 'From the left'], ['right', 'From the right']])
      select.add(new Option(text, value));
    control = select;
  } else if (field === 'order') {
    control = Object.assign(document.createElement('input'), { type: 'number', min: '0', max: '20', step: '1', value: '5', required: true });
  } else if (field === 'var') {
    control = Object.assign(document.createElement('input'), { type: 'text', placeholder: 'auto', autocomplete: 'off', spellcheck: false });
    control.setAttribute('autocapitalize', 'none');
  } else {
    const mf = new MathfieldElement();
    setUpMathField(mf);
    mf.setAttribute('aria-label', FIELD_LABELS[field]);
    if (field === 'point') mf.value = '0';
    control = mf;
  }
  control.id = `field-${field}`;
  label.append(control);
  return label;
}

type Control = HTMLInputElement | HTMLSelectElement | MathfieldElement;
const control = (field: Field) => $<Control>(`field-${field}`);

function readFields(): Options {
  const options: Options = {};
  for (const field of OPERATION_INFO[op].fields) {
    const value = control(field).value.trim();
    if (field === 'order') options.order = Number(value);
    else if (field === 'side') options.side = value as Options['side'];
    else if (field === 'point' && !value) throw new InputError('Enter the point.');
    else options[field] = value;
  }
  return options;
}

function setFields(options: Options) {
  for (const field of OPERATION_INFO[op].fields)
    if (options[field] !== undefined) control(field).value = String(options[field]);
}

function clearResult() {
  ++generation;
  result.replaceChildren();
  if (engineReady && !solving) status.textContent = '';
}

function selectOperation(next: Operation) {
  op = next;
  for (const tab of tabs.querySelectorAll<HTMLButtonElement>('[role=tab]')) {
    const selected = tab.dataset.op === op;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  const info = OPERATION_INFO[op];
  form.setAttribute('aria-labelledby', `tab-${op}`);
  prompt.textContent = info.prompt;
  fields.replaceChildren(...info.fields.map(makeField));
  examples.replaceChildren(
    el('span', 'try', 'Try:'),
    ...info.examples.map((example) => {
      const chip = el('button', 'chip', math('span', '', example.latex));
      chip.type = 'button';
      // Two examples can share a formula, so say what the fields add.
      const { lower, upper, point, side, var: v } = example.options ?? {};
      const extra = lower !== undefined ? `\\;[${lower},${upper}]`
        : point !== undefined ? `,\\;x\\to ${point}${side === 'right' ? '^{+}' : ''}` : v ? `,\\;d${v}` : '';
      if (extra && op !== 'taylor') chip.innerHTML = tex(example.latex + extra, false);
      chip.addEventListener('click', () => {
        load({ op, latex: example.latex, options: example.options ?? {} });
        void submit();
      });
      return chip;
    }),
  );
  clearResult();
}

/** Puts a saved problem in the page, on its tab, with its fields. */
function load(s: Saved) {
  if (s.op !== op) selectOperation(s.op);
  else fields.replaceChildren(...OPERATION_INFO[op].fields.map(makeField)); // back to the defaults
  setFields(s.options);
  input.value = s.latex;
}

for (const name of OPERATIONS) {
  const tab = el('button', '', OPERATION_INFO[name].label);
  tab.type = 'button';
  tab.id = `tab-${name}`;
  tab.dataset.op = name;
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', 'form');
  tab.addEventListener('click', () => selectOperation(name));
  tabs.append(tab);
}
tabs.addEventListener('keydown', (e) => {
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!step) return;
  e.preventDefault();
  selectOperation(OPERATIONS[(OPERATIONS.indexOf(op) + step + OPERATIONS.length) % OPERATIONS.length]);
  $(`tab-${op}`).focus();
});

// ---- the keyboard, in the page below the input ---------------------------------------------------------------------

const vk = window.mathVirtualKeyboard;
vk.layouts = layouts();
vk.container = keyboard;
vk.addEventListener('geometrychange', () => { keyboard.style.height = `${vk.boundingRect.height + 12}px`; });

function showKeyboard(show: boolean) {
  if (show) vk.show({ animate: false });
  else vk.hide({ animate: false });
  keyboard.hidden = !show;
  toggle.textContent = show ? 'Hide keyboard' : 'Show keyboard';
  toggle.setAttribute('aria-expanded', String(show));
}
// Keep the caret where it is when a button beside the input is pressed.
toggle.addEventListener('mousedown', (e) => e.preventDefault());
toggle.addEventListener('click', () => showKeyboard(keyboard.hidden !== false));

// ---- solving ------------------------------------------------------------------------------------------------------

const solver = new Solver();
const updateGo = () => { go.disabled = !engineReady || solving; };

solver.ready.then(
  () => {
    engineReady = true;
    status.textContent = '';
    updateGo();
    if (linked) void submit(); // a shared link solves on arrival
  },
  (e: Error) => { status.textContent = e.message; status.classList.add('error'); },
);

function reveal(block: ScrollLogicalPosition) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  result.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block });
}

function showError(message: string) {
  const p = el('p', 'error', message);
  p.setAttribute('role', 'alert');
  result.append(p);
  reveal('nearest');
}

// ---- history, links and copying ----------------------------------------------------------------------------------

let recent = readHistory(store.get(HISTORY_KEY));

function showHistory() {
  historyList.replaceChildren(...recent.map((h) => {
    const b = el('button', '', el('span', 'recent-op', OPERATION_INFO[h.op].label), math('span', 'recent-math', h.latex, false));
    b.type = 'button';
    b.setAttribute('aria-label', `${OPERATION_INFO[h.op].label}: ${h.latex}`);
    b.addEventListener('click', () => {
      load(h);
      if (!roomy.matches) openRecent(false); // out of the way of the answer
      void submit();
    });
    return el('li', '', b);
  }));
  historyEmpty.hidden = recent.length > 0;
  clearHistory.hidden = recent.length === 0;
  $('recent-count').textContent = recent.length ? String(recent.length) : '';
}
clearHistory.addEventListener('click', () => {
  recent = [];
  store.set(HISTORY_KEY, '[]');
  showHistory();
});
showHistory();

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No clipboard access (an insecure page, or a refusal): copy from a hidden text box instead.
    const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    box.style.cssText = 'position:fixed;opacity:0';
    document.body.append(box);
    box.select();
    const ok = document.execCommand('copy');
    box.remove();
    return ok;
  }
}

function copyButton(label: string, text: () => string): HTMLButtonElement {
  const b = el('button', 'link', label);
  b.type = 'button';
  b.addEventListener('click', async () => {
    b.textContent = (await copy(text())) ? 'Copied' : 'Could not copy';
    setTimeout(() => { b.textContent = label; }, 1600);
  });
  return b;
}

const linked = fromQuery(location.search);

async function submit() {
  if (go.disabled || !form.reportValidity()) return;
  let problem: Prepared;
  let entry: Saved;
  try {
    entry = savedProblem(op, input.value, readFields());
    problem = prepare(entry.op, entry.latex, entry.options);
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    clearResult();
    showError(e.message);
    return;
  }
  if (problem.op !== op) selectOperation(problem.op); // d/dx, ∫ or lim typed on Solve or Simplify
  clearResult();
  const mine = generation;
  solving = true;
  updateGo();
  status.textContent = 'Solving…';
  const { response, ms } = await solver.solve(problem.op, problem.input, problem.options);
  solving = false;
  updateGo();
  status.textContent = '';
  if (mine !== generation) return; // the person has moved on to another tab

  const r = problem.restore(response);
  if (!r.ok) {
    // The engine's line:column refers to its own spelling of the input, so it would only mislead here.
    showError(r.error.replace(/^\d+:\d+: /, ''));
    return;
  }
  status.textContent = `Done in ${ms.toFixed(0)} ms.`;
  recent = remember(recent, entry);
  store.set(HISTORY_KEY, JSON.stringify(recent));
  showHistory();
  const link = `${location.origin}${location.pathname}${toQuery(entry)}`;
  history.replaceState(null, '', link);
  result.append(...renderAnswer(r, [copyButton('Copy answer as LaTeX', () => r.answer_latex), copyButton('Copy link', () => link)]));
  reveal('start');
}

form.addEventListener('submit', (e) => { e.preventDefault(); void submit(); });

setUpMathField(input);
selectOperation('solve');
if (linked) load(linked);
showKeyboard(true);
input.focus();
