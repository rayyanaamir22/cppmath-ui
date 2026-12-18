// Types for the Emscripten module engine/build.sh writes beside this file (cppmath.js + cppmath.wasm).
export interface CppmathModule {
  /** api::run_json: never throws for bad input; returns the response JSON. */
  run(operation: string, input: string, optionsJson: string): string;
}
declare const createCppmath: (overrides?: Record<string, unknown>) => Promise<CppmathModule>;
export default createCppmath;
