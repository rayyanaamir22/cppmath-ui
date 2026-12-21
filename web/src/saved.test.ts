import { describe, expect, test } from 'vitest';
import { HISTORY_SIZE, fromQuery, problem, readHistory, remember, toQuery, type Saved } from './saved';

const integral: Saved = { op: 'integral', latex: '\\sin x+\\frac{1}{2}', options: { var: 'x', lower: '0', upper: '\\pi' } };

describe('links', () => {
  test('round trip', () => { expect(fromQuery(toQuery(integral))).toEqual(integral); });
  test('every operation and field', () => {
    const limit: Saved = { op: 'limit', latex: '\\frac{1}{x}', options: { point: '0', side: 'right' } };
    const taylor: Saved = { op: 'taylor', latex: 'e^x', options: { point: '1', order: 7 } };
    for (const s of [limit, taylor]) expect(fromQuery(toQuery(s))).toEqual(s);
  });
  test.each([
    ['no operation', '?q=x'],
    ['an unknown operation', '?op=frobnicate&q=x'],
    ['no problem', '?op=solve'],
    ['a blank problem', '?op=solve&q=%20'],
    ['a huge problem', `?op=solve&q=${'x'.repeat(2001)}`],
  ])('%s is ignored', (_, search) => { expect(fromQuery(search)).toBeNull(); });
  test('fields the operation does not use, and bad values, are dropped', () => {
    expect(fromQuery('?op=solve&q=x&lower=0&order=3')).toEqual({ op: 'solve', latex: 'x', options: {} });
    expect(fromQuery('?op=taylor&q=x&order=99&side=up')?.options).toEqual({});
    expect(fromQuery('?op=limit&q=x&side=sideways&point=0')?.options).toEqual({ point: '0' });
  });
});

describe('history', () => {
  const p = (latex: string): Saved => ({ op: 'solve', latex, options: {} });
  test('newest first, without duplicates', () => {
    expect(remember([p('a'), p('b')], p('b')).map((h) => h.latex)).toEqual(['b', 'a']);
  });
  test('capped', () => {
    let h: Saved[] = [];
    for (let i = 0; i < HISTORY_SIZE + 5; ++i) h = remember(h, p(`x=${i}`));
    expect(h).toHaveLength(HISTORY_SIZE);
    expect(h[0].latex).toBe(`x=${HISTORY_SIZE + 4}`);
  });
  test('empty fields make no difference', () => {
    const typed = problem('integral', 'x', { var: '', lower: '', upper: '' });
    expect(typed).toEqual({ op: 'integral', latex: 'x', options: {} });
    expect(remember([{ op: 'integral', latex: 'x', options: {} }], typed)).toHaveLength(1);
  });
  test('duplicates already stored are merged, keeping the newest place', () => {
    const stored = [p('a'), { ...p('b'), options: { var: '' } }, p('b'), p('a')];
    expect(readHistory(JSON.stringify(stored)).map((h) => h.latex)).toEqual(['a', 'b']);
  });
  test('stored text is checked', () => {
    expect(readHistory(JSON.stringify([integral, { op: 'evil', latex: 'x' }, null, 5]))).toEqual([integral]);
    expect(readHistory('not json')).toEqual([]);
    expect(readHistory('{"op":"solve"}')).toEqual([]);
    expect(readHistory(null)).toEqual([]);
  });
});
