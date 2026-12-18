// B0: a bare page that sends a problem to the WASM engine and renders the answer with KaTeX.
import katex from 'katex';
import 'katex/dist/katex.min.css';
import './styles.css';
import { Solver } from './solver';
import { OPERATIONS, type Operation } from './types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = $<HTMLFormElement>('form');
const op = $<HTMLSelectElement>('op');
const input = $<HTMLInputElement>('input');
const go = $<HTMLButtonElement>('go');
const status = $<HTMLParagraphElement>('status');
const result = $<HTMLElement>('result');

for (const name of OPERATIONS) op.add(new Option(name[0].toUpperCase() + name.slice(1), name));

const tex = (latex: string, displayMode = true) =>
  katex.renderToString(latex, { displayMode, throwOnError: false });

/** An element holding KaTeX's HTML, or plain text (engine messages are never parsed as HTML). */
const el = (tag: string, className: string, content: { html: string } | { text: string }) => {
  const node = document.createElement(tag);
  node.className = className;
  if ('html' in content) node.innerHTML = content.html;
  else node.textContent = content.text;
  return node;
};

const solver = new Solver();
solver.ready.then(
  () => { status.textContent = 'Engine ready.'; go.disabled = false; },
  (e: Error) => { status.textContent = e.message; status.classList.add('error'); },
);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!input.value.trim()) return;
  go.disabled = true;
  status.textContent = 'Solving…';
  const { response: r, ms } = await solver.solve(op.value as Operation, input.value);
  go.disabled = false;
  status.textContent = `Done in ${ms.toFixed(0)} ms.`;

  result.replaceChildren();
  if (!r.ok) {
    result.append(el('p', 'error', { text: r.error }));
    return;
  }
  result.append(
    el('div', 'input', { html: tex(r.input_latex) }),
    el('div', 'answer', { html: tex(r.answer_latex) }),
  );
  if (r.method) result.append(el('p', 'method', { text: r.method }));
});
