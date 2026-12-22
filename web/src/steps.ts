// Renders a response: the answer card, and the list of step cards under it.
import katex from 'katex';
import type { EngineResponse, Step } from './types';

export const tex = (latex: string, displayMode = true): string =>
  katex.renderToString(latex, { displayMode, throwOnError: false, strict: false });

type Part = { math: boolean; text: string };

// cppmath's plain text names number sets by their letter ("factored over Q"); they are set in blackboard bold.
const NUMBER_SET = /\b(over|in) ([NZQRC])(?![\w'])/g;
function numberSets(text: string): Part[] {
  const out: Part[] = [];
  let at = 0;
  for (const m of text.matchAll(NUMBER_SET)) {
    const letter = m.index + m[1].length + 1;
    out.push({ math: false, text: text.slice(at, letter) }, { math: true, text: `\\mathbb{${m[2]}}` });
    at = letter + 1;
  }
  out.push({ math: false, text: text.slice(at) });
  return out;
}

/** Cuts engine text into plain text and the maths between `$` signs. An unpaired `$` is plain text. */
export function splitMath(text: string): Part[] {
  const parts = text.split('$');
  const paired = parts.length % 2 === 1 ? parts.length : parts.length - 1;
  const out = parts.slice(0, paired).flatMap((part, i) => (i % 2 === 1 ? [{ math: true, text: part }] : numberSets(part)));
  if (paired < parts.length) out.push({ math: false, text: `$${parts[paired]}` });
  return out.filter((p) => p.text !== '');
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children); // strings become text nodes, so engine messages are never parsed as HTML
  return node;
}

/** An element holding typeset maths. */
export function math(tag: 'div' | 'span', className: string, latex: string, displayMode = tag === 'div'): HTMLElement {
  const node = el(tag, className);
  node.innerHTML = tex(latex, displayMode);
  return node;
}

/** An element holding engine text, with its `$…$` maths typeset. */
const prose = (tag: 'p' | 'span' | 'li', className: string, text: string): HTMLElement =>
  el(tag, className, ...splitMath(text).map((p) => (p.math ? math('span', '', p.text) : p.text)));

function disclosure(className: string, label: string, ...content: Node[]): HTMLDetailsElement {
  return el('details', className, el('summary', '', label), ...content);
}

function stepList(steps: Step[]): HTMLOListElement {
  return el('ol', 'step-list', ...steps.map((step) => {
    const card = el('li', 'step', prose('p', 'step-title', step.title));
    if (step.latex) card.append(math('div', 'step-math', step.latex));
    if (step.detail) card.append(disclosure('why', 'Explanation', prose('p', '', step.detail)));
    if (step.substeps.length) {
      const n = step.substeps.length;
      card.append(disclosure('substeps', `${n} sub-step${n === 1 ? '' : 's'}`, stepList(step.substeps)));
    }
    return card;
  }));
}

function answerCard(r: EngineResponse, actions: HTMLElement[]): HTMLElement {
  const card = el('section', 'answer-card', math('div', 'input', r.input_latex), math('div', 'answer', r.answer_latex));
  card.setAttribute('aria-label', 'Answer');
  if (r.method) card.append(el('p', 'method', 'Method: ', prose('span', '', r.method)));
  if (r.notes.length) card.append(el('ul', 'notes', ...r.notes.map((n) => prose('li', '', n))));
  if (actions.length) card.append(el('div', 'card-actions', ...actions));
  return card;
}

function stepsSection(steps: Step[]): HTMLElement {
  const section = el('section', 'steps');
  section.setAttribute('aria-label', 'Steps');
  if (!steps.length) {
    section.append(el('p', 'no-steps', 'cppmath gives no steps for this problem.'));
    return section;
  }
  const list = stepList(steps);
  list.id = 'steps';
  const details = [...list.querySelectorAll('details')];

  const hide = el('button', 'link', 'Hide steps');
  hide.type = 'button';
  hide.setAttribute('aria-controls', list.id);
  const setHidden = (hidden: boolean) => {
    list.hidden = hidden;
    hide.textContent = hidden ? 'Show steps' : 'Hide steps';
    hide.setAttribute('aria-expanded', String(!hidden));
  };
  setHidden(false);
  hide.addEventListener('click', () => setHidden(!list.hidden));

  const header = el('div', 'steps-header', el('h2', '', 'Steps'));
  if (details.length) {
    const all = el('button', 'link', 'Show all steps');
    all.type = 'button';
    all.title = 'Open every sub-step and explanation';
    all.addEventListener('click', () => {
      setHidden(false);
      for (const d of details) d.open = true;
    });
    header.append(all);
  }
  header.append(hide);
  section.append(header, list);
  return section;
}

/** The answer card, with `actions` (buttons) at its foot, and the steps, for a response with `ok` true. */
export const renderAnswer = (r: EngineResponse, actions: HTMLElement[] = []): HTMLElement[] =>
  [answerCard(r, actions), stepsSection(r.steps)];
