// Runs the WASM engine in Node against known answers: the cases of cppmath's tests/api/test_api.cpp.
//   node engine/test.mjs        (after engine/build.sh)
import createCppmath from '../web/src/engine/cppmath.js';

const engine = await createCppmath();
const run = (op, input, options = '{}') => JSON.parse(engine.run(op, input, options));

let failed = 0;
const check = (name, condition, detail = '') => {
  if (condition) console.log(`  ok    ${name}`);
  else { failed++; console.log(`  FAIL  ${name}${detail ? `\n        ${detail}` : ''}`); }
};

console.log('every operation answers, with steps');
const cases = [
  ['solve', 'x^2 - 5x + 6 = 0', '{}', 'x = 2 \\quad\\text{or}\\quad x = 3'],
  ['solve', '\\frac{x+1}{x-2} = 3', '', 'x = \\frac{7}{2}'],
  ['simplify', 'x + x + 0*y', '', '2x'],
  ['derivative', 'x^2', '{"var": "x"}', '2x'],
  ['integral', 'x^2', '{}', '\\frac{x^{3}}{3} + C'],
  ['integral', 'x^2', '{"lower": "0", "upper": 1}', '\\frac{1}{3}'],
  ['limit', '\\frac{\\sin x}{x}', '{"point": "0"}', '1'],
  ['limit', '1/x', '{"point": 0, "side": "right"}', '\\infty'],
  ['taylor', 'exp(x)', '{"order": 2}', '1 + x + \\frac{x^{2}}{2}'],
  ['ode', "y' = y; y(0) = 1", '{}', 'y = e^{x}'],
];
for (const [op, input, options, answer] of cases) {
  const r = run(op, input, options);
  const good = r.ok && r.error === '' && r.answer_latex === answer && r.input_latex !== ''
    && (op === 'ode' || r.steps.length > 0);
  check(`${op}: ${input}`, good, `got ${JSON.stringify({ ok: r.ok, answer_latex: r.answer_latex, error: r.error, steps: r.steps?.length })}`);
}

console.log('the B0 problem');
{
  const r = run('solve', 'x^2 = 2');
  check('solve: x^2 = 2', r.ok && r.answer_latex.includes('\\sqrt{2}'), JSON.stringify(r.answer_latex || r.error));
}

console.log('failures come back as errors, never exceptions');
{
  const r = run('solve', 'x^2 = ');
  check('parse error', !r.ok && r.error !== '');
  check('unknown operation', !run('frobnicate', 'x').ok);
  const limit = run('limit', '1/x', '{"point": "0"}');
  check('two-sided limit that differs', !limit.ok && limit.error.includes('one-sided'), limit.error);
  check('blank input', !run('solve', '   ').ok);
  check('bad options JSON', engine.run('solve', 'x = 1', '{not json').includes('"ok":false'));
}

console.log('the JSON response has every field, and nested steps');
{
  const json = engine.run('solve', 'x^2 - 5x + 6 = 0', '{}');
  for (const field of ['"ok":true', '"input_latex":', '"answer_latex":', '"method":', '"notes":[',
                       '"steps":[{"title":', '"substeps":[{', '"error":""'])
    check(field, json.includes(field));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
