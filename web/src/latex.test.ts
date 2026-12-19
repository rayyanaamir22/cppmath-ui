// Everything the page can insert must reach the engine and be read as meant. Runs against the WASM build
// (npm run engine first).
import { describe, expect, test } from 'vitest';
import createCppmath from './engine/cppmath.js';
import { KEYS } from './keyboard';
import { InputError, prepare } from './latex';
import { OPERATION_INFO } from './operations';
import { OPERATIONS, type EngineResponse, type Operation, type Options } from './types';

const engine = await createCppmath();
const run = (op: Operation, latex: string, options: Options = {}): EngineResponse => {
  const p = prepare(op, latex, options);
  return p.restore(JSON.parse(engine.run(p.op, p.input, JSON.stringify(p.options))));
};
const answer = (op: Operation, latex: string, options: Options = {}) => {
  const r = run(op, latex, options);
  expect(r.error).toBe('');
  return r.answer_latex;
};

describe('every keyboard key', () => {
  test.each(KEYS.map((k) => [k.label, k.sample]))('%s: %s', (_, sample) => {
    const op: Operation = /y'|dy/.test(sample) ? 'ode' : sample.includes('=') && !/\\(sum|prod)/.test(sample) ? 'solve' : 'simplify';
    expect(run(op, sample).error).toBe('');
  });
});

describe('every example', () => {
  const all = OPERATIONS.flatMap((op) => OPERATION_INFO[op].examples.map((e) => [op, e.latex, e.options ?? {}] as const));
  test.each(all)('%s: %s', (op, latex, options) => { expect(run(op, latex, options).error).toBe(''); });
});

describe('spelling', () => {
  test.each<[Operation, string, string]>([
    ['simplify', 'xy+xy', '2\\left(x \\cdot y\\right)'],           // a product, not a variable named xy
    ['simplify', 'x^23', '3x^{2}'],                                  // x² · 3, as displayed
    ['derivative', '\\exponentialE^{x}', 'e^{x}'],
    ['simplify', '\\mleft(x+x\\mright)', '2x'],
    ['ode', 'y^{\\prime}=y,y\\left(0\\right)=1', 'y = e^{x}'],
    ['ode', "y^{\\prime\\prime}+y=0", 'y = C_{1} \\cdot \\cos\\left(x\\right) + C_{2} \\cdot \\sin\\left(x\\right)'],
    ['solve', 'x+y=3,x-y=1', 'x = 2,\\; y = 1'],
  ])('%s: %s', (op, latex, expected) => { expect(answer(op, latex)).toBe(expected); });

  test('λ comes back as λ', () => {
    expect(answer('solve', '\\lambda^2=4')).toBe('\\lambda = -2 \\quad\\text{or}\\quad \\lambda = 2');
    expect(answer('derivative', '\\lambda^2\\iota', { var: 'λ' })).toContain('\\lambda');
    expect(answer('derivative', '\\lambda^2\\iota', { var: 'λ' })).toContain('\\iota');
  });
  test('Greek variables by name, command or letter', () => {
    for (const v of ['theta', '\\theta', 'θ']) expect(answer('derivative', 'x\\theta^2', { var: v })).toContain('\\theta');
  });
});

describe('whole-problem notation picks the operation', () => {
  test.each<[string, Operation, string]>([
    ['\\frac{d}{dx}\\left(x^2\\right)', 'derivative', '2x'],
    ['\\frac{\\mathrm{d}}{\\mathrm{d}x}x^2', 'derivative', '2x'],
    ['\\frac{d\\left(x^2\\right)}{dx}', 'derivative', '2x'],
    ['\\frac{\\partial}{\\partial y}\\left(xy\\right)', 'derivative', 'x'],
    ['\\int x^2\\,dx', 'integral', '\\frac{x^{3}}{3} + C'],
    ['\\int x^2+1\\differentialD x', 'integral', '\\frac{x^{3}}{3} + x + C'],
    ['\\int dx', 'integral', 'x + C'],
    ['\\int_0^1x^2\\,dx', 'integral', '\\frac{1}{3}'],
    ['\\int_{0}^{\\pi}\\sin x\\,dx', 'integral', '2'],
    ['\\lim_{x\\to0}\\frac{\\sin x}{x}', 'limit', '1'],
    ['\\lim_{x\\to 0^{-}}\\frac{1}{x}', 'limit', '-\\infty'],
    ['\\lim_{x\\to\\infty}\\left(\\frac{1}{x}+2\\right)', 'limit', '2'],
  ])('%s', (latex, op, expected) => {
    expect(prepare('simplify', latex).op).toBe(op);
    expect(answer('simplify', latex)).toBe(expected);
    expect(answer(op, latex)).toBe(expected);
  });
  test('a definite integral can be differentiated', () => {
    expect(answer('derivative', '\\int_0^x t^2\\,dt', { var: 'x' })).toBe('x^{2}');
  });
  test('dy/dx stays the ODE\'s own', () => { expect(prepare('ode', '\\frac{dy}{dx}=y').op).toBe('ode'); });
});

describe('problems the person can fix are explained, not sent', () => {
  test.each<[string, Operation, string, Options]>([
    ['empty', 'solve', '  ', {}],
    ['an unfilled box', 'simplify', '\\frac{x}{\\placeholder{}}', {}],
    ['an empty group', 'simplify', 'x^{}', {}],
    ['no differential', 'integral', '\\int x^2', {}],
    ['an ambiguous d/dx', 'simplify', '\\frac{d}{dx}x^2+3x', {}],
    ['an ambiguous limit', 'limit', '\\lim_{x\\to0}x+1', {}],
    ['a nested derivative', 'simplify', '3+\\frac{d}{dx}\\left(x^2\\right)', {}],
    ['a second derivative', 'simplify', '\\frac{d^2}{dx^2}\\left(x^3\\right)', {}],
    ['one bound', 'integral', 'x', { lower: '0' }],
    ['a long variable', 'derivative', 'x', { var: 'speed' }],
  ])('%s', (_, op, latex, options) => { expect(() => prepare(op, latex, options)).toThrow(InputError); });
});
