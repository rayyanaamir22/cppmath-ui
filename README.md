# cppmath-ui
Symbolab-style frontend interface for my custom C++ math library, cppmath.

The [cppmath](https://github.com/rayyanaamir22/cppmath) engine is compiled to WebAssembly and runs in the browser, in a
worker. See [plan.md](plan.md) for the roadmap.

## Building

Needs Node 20+ and Emscripten (`brew install emscripten`).

```sh
git submodule update --init   # engine/cppmath
npm install
npm run engine                # engine/build.sh → web/src/engine/cppmath.{js,wasm}
npm run engine:test           # the engine's known answers, run in Node against the WASM build
npm run dev                   # http://localhost:5173
npm run build                 # → web/dist
```
