// Loads the WASM engine and runs it off the main thread, so a slow solve never freezes the page.
import createCppmath, { type CppmathModule } from './engine/cppmath.js';
import type { EngineResponse, Request, WorkerMessage } from './types';

const post = (message: WorkerMessage) => (self as unknown as Worker).postMessage(message);

const failure = (error: string): EngineResponse =>
  ({ ok: false, input_latex: '', answer_latex: '', method: '', notes: [], steps: [], error });

const engine: Promise<CppmathModule> = createCppmath();

engine.then(
  () => post({ type: 'ready' }),
  (e) => post({ type: 'fatal', error: `Could not load the engine: ${e}` }),
);

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  const { id, op, input, options } = data;
  const start = performance.now();
  let response: EngineResponse;
  try {
    const module = await engine;
    response = JSON.parse(module.run(op, input, JSON.stringify(options ?? {})));
  } catch (e) {
    // run_json reports bad input as ok:false; reaching here means the engine itself failed (e.g. a WASM abort).
    response = failure(`Engine error: ${e instanceof Error ? e.message : String(e)}`);
  }
  post({ type: 'result', id, response, ms: performance.now() - start });
};
