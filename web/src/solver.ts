// The page's handle on the engine worker: solve(op, input, options) → Promise<EngineResponse>.
import type { EngineResponse, Operation, Options, WorkerMessage } from './types';

export interface Result {
  response: EngineResponse;
  ms: number;
}

export class Solver {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private nextId = 1;
  private pending = new Map<number, (result: Result) => void>();
  readonly ready: Promise<void>;

  constructor() {
    this.ready = new Promise((resolve, reject) => {
      this.worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
        if (data.type === 'ready') resolve();
        else if (data.type === 'fatal') reject(new Error(data.error));
        else {
          this.pending.get(data.id)?.({ response: data.response, ms: data.ms });
          this.pending.delete(data.id);
        }
      };
      this.worker.onerror = (e) => reject(new Error(e.message || 'the engine worker failed to start'));
    });
  }

  solve(op: Operation, input: string, options: Options = {}): Promise<Result> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.worker.postMessage({ id, op, input, options });
    });
  }
}
