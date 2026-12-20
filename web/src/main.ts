// Page wiring: operation tabs and their fields, the math input and its keyboard, Go, and the answer.
import 'katex/dist/katex.min.css';
import { MathfieldElement } from 'mathlive';
import './styles.css';
import { layouts } from './keyboard';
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
        fields.replaceChildren(...info.fields.map(makeField)); // back to the defaults
        setFields(example.options ?? {});
        input.value = example.latex;
        void submit();
      });
      return chip;
    }),
  );
  clearResult();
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
  () => { engineReady = true; status.textContent = ''; updateGo(); },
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

async function submit() {
  if (go.disabled || !form.reportValidity()) return;
  let problem: Prepared;
  try {
    problem = prepare(op, input.value, readFields());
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
  result.append(...renderAnswer(r));
  reveal('start');
}

form.addEventListener('submit', (e) => { e.preventDefault(); void submit(); });

setUpMathField(input);
selectOperation('solve');
showKeyboard(true);
input.focus();
