// Every piece of maths the engine returns for the examples must typeset, steps included.
import katex from 'katex';
import { describe, expect, test } from 'vitest';
import createCppmath from './engine/cppmath.js';
import { prepare } from './latex';
import { OPERATION_INFO } from './operations';
import { splitMath } from './steps';
import { OPERATIONS, type EngineResponse, type Step } from './types';

const engine = await createCppmath();

test('splitMath', () => {
  expect(splitMath('Isolate $x$')).toEqual([{ math: false, text: 'Isolate ' }, { math: true, text: 'x' }]);
  expect(splitMath('$a$ then $b$.').map((p) => p.math)).toEqual([true, false, true, false]);
  expect(splitMath('costs $5')).toEqual([{ math: false, text: 'costs ' }, { math: false, text: '$5' }]);
  expect(splitMath('')).toEqual([]);
});

test('number sets named in text are set in blackboard bold', () => {
  expect(splitMath('exact: factored over Q')).toEqual([{ math: false, text: 'exact: factored over ' }, { math: true, text: '\\mathbb{Q}' }]);
  expect(splitMath('Gaussian elimination over Q (2 equations)').map((p) => p.text)).toEqual(['Gaussian elimination over ', '\\mathbb{Q}', ' (2 equations)']);
  expect(splitMath('the roots in R, and none in C').filter((p) => p.math).map((p) => p.text)).toEqual(['\\mathbb{R}', '\\mathbb{C}']);
  // only a lone capital after "over" or "in": not maths already between $ signs, a word, or a name with a prime
  expect(splitMath('$x \\in Q$').map((p) => p.text)).toEqual(['x \\in Q']);
  for (const text of ['over Queens', 'Q is a parameter', "over Q'", 'in R2']) expect(splitMath(text).some((p) => p.math)).toBe(false);
});

describe('every example, and every function\'s derivative, typesets', () => {
  const inline = (text: string) => splitMath(text).filter((p) => p.math).map((p) => p.text);
  const ofStep = (s: Step): string[] => [s.latex, ...inline(s.title), ...inline(s.detail), ...s.substeps.flatMap(ofStep)];
  const examples = OPERATIONS.flatMap((op) => OPERATION_INFO[op].examples.map((e) => [op, e.latex, e.options ?? {}] as const));
  const functions = ['\\sin', '\\cos', '\\tan', '\\sin^{-1}', '\\cos^{-1}', '\\tan^{-1}', '\\sinh', '\\cosh', '\\ln', '\\log_{10}', '\\exp', '\\sqrt', '\\operatorname{abs}', '\\sec', '\\csc', '\\cot', '\\tanh']
    .map((f) => ['derivative', f === '\\sqrt' ? '\\sqrt{x^2+1}' : `${f}\\left(x^2+1\\right)`, {}] as const);
  const all = [...examples, ...functions];
  test.each(all)('%s: %s', (op, latex, options) => {
    const p = prepare(op, latex, options);
    const r = p.restore(JSON.parse(engine.run(p.op, p.input, JSON.stringify(p.options)))) as EngineResponse;
    expect(r.error).toBe('');
    expect(r.steps.length).toBeGreaterThan(0);
    const maths = [r.input_latex, r.answer_latex, ...inline(r.method), ...r.notes.flatMap(inline), ...r.steps.flatMap(ofStep)];
    for (const m of maths) expect(() => katex.renderToString(m, { throwOnError: true, strict: false })).not.toThrow();
  });
});
