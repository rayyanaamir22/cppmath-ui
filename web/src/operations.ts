// What each operation tab shows: its name, extra fields and examples.
import type { Operation, Options } from './types';

export type Field = 'var' | 'lower' | 'upper' | 'point' | 'side' | 'order';

export interface Example {
  latex: string;
  options?: Options;
}

export interface OperationInfo {
  label: string;
  prompt: string;
  fields: Field[];
  examples: Example[];
}

export const OPERATION_INFO: Record<Operation, OperationInfo> = {
  solve: {
    label: 'Solve', prompt: 'An equation, or several separated by commas', fields: [],
    examples: [{ latex: 'x^2-5x+6=0' }, { latex: '\\frac{x+1}{x-2}=3' }, { latex: '\\sin x=\\frac{1}{2}' }, { latex: 'x+y=3,\\;x-y=1' }],
  },
  simplify: {
    label: 'Simplify', prompt: 'An expression', fields: [],
    examples: [{ latex: '2x+3x-x' }, { latex: 'xy+xy' }, { latex: '\\log_{10}\\left(100\\right)' }],
  },
  derivative: {
    label: 'Derivative', prompt: 'A function to differentiate', fields: ['var'],
    examples: [{ latex: 'x^2\\sin x' }, { latex: '\\tan^{-1}\\left(x\\right)' }, { latex: 'x^2y', options: { var: 'y' } }],
  },
  integral: {
    label: 'Integral', prompt: 'A function to integrate', fields: ['var', 'lower', 'upper'],
    examples: [{ latex: 'x\\sin x' }, { latex: '\\frac{1}{x}' }, { latex: '\\sin x', options: { lower: '0', upper: '\\pi' } }],
  },
  limit: {
    label: 'Limit', prompt: 'A function', fields: ['point', 'side'],
    examples: [
      { latex: '\\frac{\\sin x}{x}', options: { point: '0' } },
      { latex: '\\left(1+\\frac{1}{x}\\right)^x', options: { point: '\\infty' } },
      { latex: '\\frac{1}{x}', options: { point: '0', side: 'right' } },
    ],
  },
  taylor: {
    label: 'Taylor', prompt: 'A function to expand', fields: ['point', 'order'],
    examples: [
      { latex: 'e^x', options: { point: '0', order: 4 } },
      { latex: '\\ln x', options: { point: '1', order: 3 } },
      { latex: '\\sin x', options: { point: '0', order: 5 } },
    ],
  },
  ode: {
    label: 'ODE', prompt: 'A differential equation, then any conditions after commas', fields: [],
    examples: [{ latex: "y'=y,\\;y\\left(0\\right)=1" }, { latex: "y''+y=0" }, { latex: '\\frac{dy}{dx}=xy' }],
  },
};
