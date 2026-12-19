// The on-screen keyboard: four tabs of keys, as MathLive virtual-keyboard layouts.
import type { VirtualKeyboardLayout } from 'mathlive';

export interface Key {
  /** What the key shows, in LaTeX. */
  label: string;
  /** What it inserts, if not the label: `#@` is the selection or the term before the caret, `#?` an empty box. */
  insert?: string;
  /** A problem that uses the key, filled in. The tests check that the engine reads it. */
  sample: string;
  tooltip?: string;
}

/** A key, or one of MathLive's own ([left], [backspace], …). */
type Cell = Key | string;

export interface Tab {
  id: string;
  label: string;
  tooltip: string;
  rows: Cell[][];
}

const key = (label: string, sample: string, insert?: string, tooltip?: string): Key => ({ label, sample, insert, tooltip });
const same = (latex: string): Key => key(latex, latex);
const infix = (latex: string): Key => key(latex, `x${latex} 2`);
const fn = (name: string, insert = name, label = name, tooltip?: string): Key =>
  key(label, `${insert}\\left(x\\right)`, `${insert}\\left(#?\\right)`, tooltip);

const LEFT = '[left]', RIGHT = '[right]', BACKSPACE = '[backspace]', ENTER = '[return]';
const EDIT: Cell[] = [LEFT, RIGHT, BACKSPACE, ENTER];

// At most four rows a tab: MathLive sizes the keyboard for four and crops the rest.
export const TABS: Tab[] = [
  {
    id: 'basic', label: 'Basic', tooltip: 'Numbers and arithmetic',
    rows: [
      [same('x'), same('y'), same('7'), same('8'), same('9'), infix('\\div'), infix('<'), infix('>'),
       key('\\frac{a}{b}', '\\frac{x}{2}', '\\frac{#@}{#?}', 'Fraction')],
      [same('\\pi'), same('e'), same('4'), same('5'), same('6'), infix('\\times'), infix('\\le'), infix('\\ge'),
       key('x^{n}', 'x^{2}', '#@^{#?}', 'Power')],
      [key('(', '(x+1)'), key(')', '(x+1)'), same('1'), same('2'), same('3'), infix('-'),
       key('\\sqrt{x}', '\\sqrt{x}', '\\sqrt{#?}', 'Square root'),
       key('\\sqrt[n]{x}', '\\sqrt[3]{x}', '\\sqrt[#?]{#?}', 'nth root'), BACKSPACE],
      [LEFT, RIGHT, same('0'), key('.', '0.5'), key(',', 'x+y=3,x-y=1', undefined, 'Separates equations'), infix('+'),
       infix('='), ENTER],
    ],
  },
  {
    id: 'functions', label: 'Functions', tooltip: 'Trigonometry, logarithms and more',
    rows: [
      [fn('\\sin'), fn('\\cos'), fn('\\tan'), fn('\\ln', '\\ln', '\\ln', 'Natural logarithm'), same('x')],
      // The engine's \log is the natural logarithm, so the key spells out its base.
      [fn('\\sin^{-1}'), fn('\\cos^{-1}'), fn('\\tan^{-1}'), fn('\\log_{10}', '\\log_{10}', '\\log', 'Logarithm, base 10'),
       key('e^{x}', 'e^{x}', 'e^{#?}', 'Exponential')],
      [fn('\\sinh'), fn('\\cosh'), key('|x|', '\\left|x\\right|', '\\left|#?\\right|', 'Absolute value'),
       key('n!', '5!', '#@!', 'Factorial'), BACKSPACE],
      [key('(', '(x+1)'), key(')', '(x+1)'), LEFT, RIGHT, ENTER],
    ],
  },
  {
    id: 'greek', label: 'Greek', tooltip: 'Greek letters',
    rows: [
      ['\\alpha', '\\beta', '\\gamma', '\\delta', '\\epsilon', '\\theta'].map(same),
      ['\\lambda', '\\mu', '\\pi', '\\sigma', '\\phi', '\\omega'].map(same),
      ['\\Gamma', '\\Delta', '\\Sigma', '\\Omega'].map(same),
      EDIT,
    ],
  },
  {
    id: 'calculus', label: 'Calculus', tooltip: 'Derivatives, integrals, limits and sums',
    rows: [
      [key('\\frac{d}{dx}', '\\frac{d}{dx}\\left(x^2\\right)', '\\frac{d}{dx}\\left(#?\\right)', 'Derivative'),
       key('\\frac{\\partial}{\\partial x}', '\\frac{\\partial}{\\partial y}\\left(xy\\right)', '\\frac{\\partial}{\\partial #?}\\left(#?\\right)', 'Partial derivative'),
       key('\\int', '\\int x^2\\,dx', '\\int #?\\,dx', 'Integral'),
       key('\\int_{a}^{b}', '\\int_{0}^{1}x^2\\,dx', '\\int_{#?}^{#?}#?\\,dx', 'Definite integral')],
      [key('\\lim', '\\lim_{x\\to 0}\\left(\\frac{\\sin x}{x}\\right)', '\\lim_{x\\to #?}\\left(#?\\right)', 'Limit'),
       key('\\sum', '\\sum_{n=1}^{10}n^2', '\\sum_{n=#?}^{#?}#?', 'Sum'),
       key('\\prod', '\\prod_{n=1}^{4}n', '\\prod_{n=#?}^{#?}#?', 'Product'),
       key('\\infty', '\\sum_{n=1}^{\\infty}\\frac{1}{n^2}')],
      [key("f'", "y'=y", "'", 'Prime: the derivative of y'), key('\\frac{dy}{dx}', '\\frac{dy}{dx}=xy', undefined, 'dy/dx, for an ODE'),
       same('x'), same('y')],
      EDIT,
    ],
  },
];

export const KEYS: Key[] = TABS.flatMap((t) => t.rows.flat()).filter((c): c is Key => typeof c !== 'string');

export const layouts = (): VirtualKeyboardLayout[] =>
  TABS.map(({ id, label, tooltip, rows }) => ({
    id, label, tooltip,
    displayEditToolbar: false,
    rows: rows.map((row) => row.map((c) =>
      typeof c === 'string' ? c
      : { latex: c.label, insert: c.insert ?? c.label,
          ...(/\\(frac|int)/.test(c.label) ? { class: 'small' } : {}), // tall labels, which would be clipped
          ...(c.tooltip ? { tooltip: c.tooltip } : {}) })),
  }));
