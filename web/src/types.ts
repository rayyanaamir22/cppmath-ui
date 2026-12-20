// The engine contract: what api::run_json takes and returns (see plan.md, "The engine contract").

export type Operation = 'solve' | 'simplify' | 'derivative' | 'integral' | 'limit' | 'taylor' | 'ode';

export const OPERATIONS: Operation[] = ['solve', 'simplify', 'derivative', 'integral', 'limit', 'taylor', 'ode'];

export interface Options {
  var?: string;
  point?: string;
  side?: 'left' | 'right' | 'both';
  lower?: string;
  upper?: string;
  order?: number;
  assumptions?: string[];
  syntax?: 'latex' | 'plain' | 'auto';
}

export interface Step {
  title: string;
  latex: string;
  detail: string;
  substeps: Step[];
}

export interface EngineResponse {
  ok: boolean;
  input_latex: string;
  answer_latex: string;
  method: string;
  notes: string[];
  steps: Step[];
  error: string;
}

/** Page → worker. */
export interface Request {
  id: number;
  op: Operation;
  input: string;
  options: Options;
}

/** Worker → page: `ready` once the WASM has loaded; then one `result` per request. */
export type WorkerMessage =
  | { type: 'ready' }
  | { type: 'result'; id: number; response: EngineResponse; ms: number }
  | { type: 'fatal'; error: string };
