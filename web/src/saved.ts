// A problem as the person typed it, kept in the history and in shareable links (?op=solve&q=…).
import { OPERATION_INFO, type Field } from './operations';
import { OPERATIONS, type Operation, type Options } from './types';

export interface Saved {
  op: Operation;
  latex: string;
  options: Options;
}

const FIELDS: Field[] = ['var', 'lower', 'upper', 'point', 'side', 'order'];
const MAX_LENGTH = 2000;

/** Only what the operation uses, with each value checked: links and storage come from outside. */
function clean(op: Operation, raw: Record<string, unknown>): Options {
  const options: Options = {};
  for (const field of OPERATION_INFO[op].fields) {
    const value = raw[field];
    if (value === undefined || value === null || value === '') continue;
    if (field === 'order') {
      const n = Number(value);
      if (Number.isInteger(n) && n >= 0 && n <= 20) options.order = n;
    } else if (field === 'side') {
      if (value === 'left' || value === 'right' || value === 'both') options.side = value;
    } else if (typeof value === 'string' && value.length <= 200) {
      options[field] = value;
    }
  }
  return options;
}

function saved(op: unknown, latex: unknown, raw: Record<string, unknown>): Saved | null {
  if (typeof op !== 'string' || !(OPERATIONS as string[]).includes(op)) return null;
  if (typeof latex !== 'string' || !latex.trim() || latex.length > MAX_LENGTH) return null;
  return { op: op as Operation, latex, options: clean(op as Operation, raw) };
}

/** A problem from the page, without the fields left empty, so the same problem is always saved the same way. */
export const problem = (op: Operation, latex: string, options: Options): Saved =>
  ({ op, latex, options: clean(op, options as Record<string, unknown>) });

// ---- links ----------------------------------------------------------------------------------------------------------

export function toQuery(s: Saved): string {
  const params = new URLSearchParams({ op: s.op, q: s.latex });
  for (const field of FIELDS) if (s.options[field] !== undefined) params.set(field, String(s.options[field]));
  return `?${params}`;
}

export function fromQuery(search: string): Saved | null {
  const params = new URLSearchParams(search);
  return saved(params.get('op'), params.get('q'), Object.fromEntries(params));
}

// ---- history --------------------------------------------------------------------------------------------------------

export const HISTORY_KEY = 'cppmath-ui:history';
export const HISTORY_SIZE = 20;

const same = (a: Saved, b: Saved) => toQuery(a) === toQuery(b);

/** The history with `s` first, without an earlier copy of it, and at most HISTORY_SIZE long. */
export const remember = (history: Saved[], s: Saved): Saved[] =>
  [s, ...history.filter((h) => !same(h, s))].slice(0, HISTORY_SIZE);

/** The stored history; anything unreadable is dropped rather than trusted. */
export function readHistory(text: string | null): Saved[] {
  try {
    const list: unknown = JSON.parse(text ?? '[]');
    if (!Array.isArray(list)) return [];
    return list
      .map((h) => (h && typeof h === 'object' ? saved(h.op, h.latex, h.options ?? {}) : null))
      .filter((h): h is Saved => h !== null)
      .reduceRight<Saved[]>(remember, []); // oldest first, so each problem keeps its newest place
  } catch {
    return [];
  }
}
