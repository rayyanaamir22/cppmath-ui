// Turns what MathLive writes into a request cppmath reads correctly. Three jobs:
//  1. spelling: \exponentialE, \left(, y^{\prime}, … become what cppmath's LatexParser accepts;
//  2. whole-problem notation: d/dx (…), ∫ … dx and lim … become the matching operation and its options, since the
//     engine takes those as operations (it would read \frac{d}{dx} as d divided by d·x);
//  3. λ, which the engine reserves for its lambda binder, travels as another letter and is put back in the response.
import type { EngineResponse, Operation, Options } from './types';

export interface Problem {
  op: Operation;
  input: string;
  options: Options;
}

export interface Prepared extends Problem {
  /** Puts back any letter that was renamed for the engine. */
  restore(response: EngineResponse): EngineResponse;
}

/** Something to tell the person before the engine is asked. */
export class InputError extends Error {}

// The engine names Greek variables by their letter.
const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ',
  phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ',
  Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};

const DROPPED = new Set([
  '\\left', '\\right', '\\mleft', '\\mright', '\\bigl', '\\bigr', '\\Bigl', '\\Bigr', '\\big', '\\Big',
  '\\,', '\\;', '\\:', '\\!', '\\ ', '\\quad', '\\qquad', '\\displaystyle', '\\limits', '\\nolimits',
]);

const RENAMED: Record<string, string> = {
  '\\exponentialE': 'e', '\\differentialD': 'd', '\\lt': '<', '\\gt': '>', '\\leqslant': '\\le', '\\geqslant': '\\ge',
  '\\lbrace': '\\{', '\\rbrace': '\\}', '\\lbrack': '[', '\\rbrack': ']', '\\lparen': '(', '\\rparen': ')',
  '\\rightarrow': '\\to', '\\vartheta': '\\theta', '\\ast': '\\cdot', '−': '-', '·': '\\cdot', '×': '\\times',
  '÷': '\\div', 'λ': '\\lambda', '∞': '\\infty',
};

const OPENERS = new Set(['{', '(', '[', '\\{']);
const CLOSERS = new Set(['}', ')', ']', '\\}']);

// ---- tokens -------------------------------------------------------------------------------------------------------

/** Commands and single characters, without spaces. */
const split = (latex: string): string[] => latex.match(/\\[a-zA-Z]+|\\[^]|[^\s]/gu) ?? [];

const join = (tokens: string[]): string =>
  tokens.reduce((out, t) => out + (/\\[a-zA-Z]+$/.test(out) && /^[a-zA-Z]/.test(t) ? ' ' : '') + t, '');

const isName = (t: string | undefined): t is string =>
  t !== undefined && (/^[a-zA-Z\u0370-\u03ff]$/.test(t) || (t[0] === '\\' && t.slice(1) in GREEK));

const isD = (t: string | undefined) => t === 'd' || t === '\\partial';

/** The script or argument starting at `i`, without its braces, and the index after it. */
function group(tokens: string[], i: number): [string[], number] {
  if (tokens[i] !== '{') return [tokens.slice(i, i + 1), i + 1];
  let depth = 0;
  for (let k = i; k < tokens.length; ++k) {
    if (tokens[k] === '{') ++depth;
    else if (tokens[k] === '}' && --depth === 0) return [tokens.slice(i + 1, k), k + 1];
  }
  throw new InputError('There is an unclosed brace.');
}

function normalise(latex: string): string[] {
  if (/\\placeholder/.test(latex)) throw new InputError('Fill in the empty box first.');
  const text = latex
    .replace(/\\mathrm\{d\}/g, '\\differentialD ')
    .replace(/\\(?:operatorname|mathrm)\{(sin|cos|tan|sinh|cosh|arcsin|arccos|arctan|exp|ln|log)\}/g, '\\$1 ')
    .replace(/\^\{?((?:\\prime|\\doubleprime|'|\s)+)\}?/g, (_, p: string) => p.replace(/\\doubleprime/g, "''").replace(/\\prime|\s/g, (m) => (m === '\\prime' ? "'" : '')))
    .replace(/\\(?:left|right|mleft|mright)\s*\./g, ' ');
  const out = split(text).filter((t) => !DROPPED.has(t)).map((t) => RENAMED[t] ?? t);
  if (out.includes('\\imaginaryI')) throw new InputError('Complex numbers are not supported yet.');
  if (out.some((t, i) => t === '{' && out[i + 1] === '}')) throw new InputError('Fill in the empty box first.');
  return out;
}

/** Whether the tokens hold a + or − (other than a leading sign) or a relation outside every bracket. */
function isSum(tokens: string[]): boolean {
  let depth = 0;
  return tokens.some((t, i) => {
    if (OPENERS.has(t)) ++depth;
    else if (CLOSERS.has(t)) --depth;
    return depth === 0 && (/^[=<>]$/.test(t) || (i > 0 && /^[+-]$/.test(t)));
  });
}

// ---- d/dx, ∫ and lim ----------------------------------------------------------------------------------------------

interface Construct {
  op: 'derivative' | 'integral' | 'limit';
  body: string[];
  options: Options;
}

/** d/dx at `i`: its variable, anything after the d (as in d(x²)/dx), and the index after the fraction. */
function derivativeAt(tokens: string[], i: number) {
  if (!['\\frac', '\\dfrac', '\\tfrac'].includes(tokens[i])) return null;
  const [top, afterTop] = group(tokens, i + 1);
  const [bottom, end] = group(tokens, afterTop);
  if (!isD(top[0]) || !isD(bottom[0]) || !isName(bottom[1])) return null;
  const higher = top[1] === '^';
  const rest = higher ? top.slice(group(top, 2)[1]) : top.slice(1);
  if (rest.length === 1 && isName(rest[0])) return null;   // dy/dx: the engine reads it itself
  if (!higher && bottom.length !== 2) return null;         // (d…)/(d x …): an ordinary fraction
  return { variable: bottom[1], higher, rest, end };
}

function wholeDerivative(tokens: string[]): Construct | null {
  const d = derivativeAt(tokens, 0);
  if (!d) return null;
  if (d.higher) throw new InputError('Higher derivatives are not supported yet: differentiate once, then differentiate the answer.');
  const after = tokens.slice(d.end);
  if (d.rest.length && after.length) return null;
  const body = d.rest.length ? d.rest : after;
  if (!body.length) throw new InputError('Type what to differentiate after d/dx.');
  if (isSum(body)) throw new InputError('Put brackets around everything d/dx applies to.');
  return { op: 'derivative', body, options: { var: d.variable } };
}

/** The index of the `d` in the dx that closes the integral whose body starts at `i`, or -1. */
function differential(tokens: string[], i: number): number {
  let open = 1, depth = 0;
  for (let k = i; k < tokens.length; ++k) {
    if (OPENERS.has(tokens[k])) ++depth;
    else if (CLOSERS.has(tokens[k])) --depth;
    else if (depth === 0 && tokens[k] === '\\int') ++open;
    else if (depth === 0 && tokens[k] === 'd' && isName(tokens[k + 1]) && --open === 0) return k;
  }
  return -1;
}

function wholeIntegral(tokens: string[]): Construct | null {
  if (tokens[0] !== '\\int') return null;
  let i = 1, lower = '', upper = '';
  while (tokens[i] === '_' || tokens[i] === '^') {
    const [bound, next] = group(tokens, i + 1);
    if (tokens[i] === '_') lower = join(bound);
    else upper = join(bound);
    i = next;
  }
  const d = differential(tokens, i);
  if (d < 0) throw new InputError('End the integral with its variable, as in dx.');
  if (d + 2 !== tokens.length) return null;
  const body = tokens.slice(i, d);
  return { op: 'integral', body: body.length ? body : ['1'], options: { var: tokens[d + 1], lower, upper } };
}

function wholeLimit(tokens: string[]): Construct | null {
  if (tokens[0] !== '\\lim') return null;
  if (tokens[1] !== '_') throw new InputError('Say where the limit is taken, as in x → 0.');
  const [under, end] = group(tokens, 2);
  if (!isName(under[0]) || under[1] !== '\\to' || under.length < 3) throw new InputError('Say where the limit is taken, as in x → 0.');
  let point = under.slice(2);
  let side: Options['side'] = 'both';
  const sided = join(point).match(/^(.+)\^\{?([+-])\}?$/);   // 0^{+}
  if (sided) {
    point = split(sided[1]);
    side = sided[2] === '+' ? 'right' : 'left';
  }
  const body = tokens.slice(end);
  if (!body.length) throw new InputError('Type what to take the limit of.');
  if (isSum(body)) throw new InputError('Put brackets around everything the limit applies to.');
  return { op: 'limit', body, options: { var: under[0], point: join(point), side } };
}

/** Refuses notation the engine would misread or can't evaluate where it stands. */
function refuseNested(tokens: string[]) {
  tokens.forEach((t, i) => {
    if (t === '\\lim') throw new InputError('A limit inside a larger expression is not supported yet. Enter the limit on its own.');
    if (t === '\\int' && tokens[i + 1] !== '_') throw new InputError('An indefinite integral inside a larger expression is not supported yet. Enter the integral on its own.');
    if (derivativeAt(tokens, i)) throw new InputError('d/dx inside a larger expression is not supported yet. Enter the derivative on its own.');
  });
}

// ---- the request --------------------------------------------------------------------------------------------------

/** Commas outside brackets separate statements, which the engine separates with ';'. */
function separateStatements(tokens: string[]): string[] {
  let depth = 0;
  return tokens.map((t) => {
    if (OPENERS.has(t)) ++depth;
    else if (CLOSERS.has(t)) --depth;
    return t === ',' && depth === 0 ? ';' : t;
  });
}

// The engine reads text as LaTeX only if it sees a command or a braced script; in its plain syntax xy is one name and
// x^23 is x to the 23. A trailing thin space settles it. Infinity is matched literally, so it stays bare.
const asLatex = (text: string) => (/^[+-]?\\infty$/.test(text) ? text : `${text}\\,`);

/** A variable as the engine names it: `\theta`, `theta` and `θ` are all θ. */
function variableName(text: string): string {
  const t = text.trim();
  return GREEK[t.replace(/^\\/, '')] ?? t;
}

const STAND_INS = ['iota', 'upsilon', 'xi', 'chi', 'zeta', 'kappa'];

/**
 * The request for what was typed on the `op` tab. Notation for a derivative, integral or limit that makes up the whole
 * input sets the operation itself when typed on that tab, or on Simplify or Solve.
 * @throws InputError with a message for the person.
 */
export function prepare(op: Operation, latex: string, fields: Options = {}): Prepared {
  let tokens = normalise(latex);
  if (!tokens.length) throw new InputError('Type a problem first.');

  let options: Options = { ...fields };
  for (const key of ['point', 'lower', 'upper'] as const)
    if (options[key] !== undefined) options[key] = join(normalise(options[key]!));

  const general = op === 'simplify' || op === 'solve';
  const found =
    (general || op === 'derivative' ? wholeDerivative(tokens) : null) ??
    (general || op === 'integral' ? wholeIntegral(tokens) : null) ??
    (general || op === 'limit' ? wholeLimit(tokens) : null);
  if (found) {
    op = found.op;
    tokens = found.body;
    options = found.options;
  }
  refuseNested(tokens);
  if (op === 'solve' || op === 'ode') tokens = separateStatements(tokens);
  if (op === 'integral' && !options.lower !== !options.upper)
    throw new InputError('A definite integral needs both bounds.');

  if (options.var !== undefined) {
    options.var = variableName(options.var);
    if (options.var && !/^[a-zA-Z\u0370-\u03ff][₀-₉]*$/u.test(options.var))
      throw new InputError('The variable should be a single letter, such as x.');
  }

  // λ → a Greek letter the problem doesn't use
  let input = join(tokens);
  const all = [input, options.var, options.point, options.lower, options.upper].join(' ');
  let restore = (r: EngineResponse) => r;
  if (/\\lambda(?![a-zA-Z])|λ/.test(all)) {
    const name = STAND_INS.find((s) => !new RegExp(`\\\\${s}(?![a-zA-Z])|${GREEK[s]}`).test(all));
    if (!name) throw new InputError('Too many Greek letters alongside λ: rename one.');
    const swap = (s: string) => s.replace(/\\lambda(?![a-zA-Z])/g, `\\${name}`).replace(/λ/g, GREEK[name]);
    input = swap(input);
    for (const key of ['var', 'point', 'lower', 'upper'] as const) if (options[key]) options[key] = swap(options[key]!);
    const back = new RegExp(`\\\\${name}(?![a-zA-Z])`, 'g');
    const unswap = (v: unknown): unknown =>
      typeof v === 'string' ? v.replace(back, '\\lambda').replaceAll(GREEK[name], 'λ')
      : Array.isArray(v) ? v.map(unswap)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unswap(x)]))
      : v;
    restore = (r) => unswap(r) as EngineResponse;
  }

  for (const key of ['point', 'lower', 'upper'] as const) if (options[key]) options[key] = asLatex(options[key]!);
  for (const key of Object.keys(options) as (keyof Options)[])
    if (options[key] === undefined || options[key] === '') delete options[key];
  return { op, input: asLatex(input), options, restore };
}
