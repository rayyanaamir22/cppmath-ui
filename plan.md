# cppmath-ui plan

_Status: **B0 to B4 done, and deployed**, except B4's link from the personal website · tracks [cppmath issue #25](https://github.com/rayyanaamir22/cppmath/issues/25)_

A Symbolab-style web calculator for [cppmath](https://github.com/rayyanaamir22/cppmath)'s symbolic engine. You type a problem with a math keyboard, press Go, and get the answer with step-by-step working below it. The engine is compiled to WebAssembly and runs entirely in the browser, so the page needs no server and is hosted on GitHub Pages.

## The engine contract

cppmath exposes one function, `api::run_json(operation, input, options_json)` (in `cppmath/api/api.hpp`), that returns JSON:

```json
{ "ok": true,
  "input_latex": "x^{2} - 5x + 6 = 0",
  "answer_latex": "x = 2 \\quad\\text{or}\\quad x = 3",
  "method": "exact: factored over Q",
  "notes": [],
  "steps": [ { "title": "Factor", "latex": "…", "detail": "over the rationals", "substeps": [] } ],
  "error": "" }
```

- **Operations:** `solve`, `simplify`, `derivative`, `integral`, `limit`, `taylor`, `ode`.
- **`input`:** plain text or LaTeX.
- **`options_json`:** a flat object. The keys are `var`, `point`, `side` (`left`/`right`/`both`), `lower`, `upper`, `order` and `assumptions` (an array of strings).
- **Steps:** they nest. In `title` and `detail`, maths is inline LaTeX between `$` signs (KaTeX auto-render); `latex` is display maths.
- **Errors:** never thrown; they come back as `ok: false` with the message in `error`.

## Stack

- **Engine:** cppmath as a git submodule, compiled with Emscripten (`em++`). embind exposes `run_json`.
- **Front end:** Vite and TypeScript, with no framework to start with.
- **Maths:** KaTeX renders the answers and steps; MathLive provides the WYSIWYG math input (`<math-field>`) and its virtual keyboard.
- **Hosting:** GitHub Pages, built by GitHub Actions.

## Layout

```
cppmath-ui/
  engine/cppmath/         git submodule, pinned to a commit of cppmath main
  engine/bindings.cpp     embind: exposes api::run_json to JavaScript
  engine/build.sh         em++ build of the needed cppmath sources → web/src/engine/cppmath.{js,wasm}
  engine/test.mjs         runs the engine in Node against known answers
  web/
    index.html
    src/main.ts           page wiring: tabs, Go, results
    src/keyboard.ts       the MathLive keyboard layouts (tabs)
    src/operations.ts     each tab's fields and examples
    src/solver.ts         the page's handle on the worker
    src/types.ts          the engine contract's types
    src/latex.ts          normalises MathLive's LaTeX for cppmath's parser
    src/steps.ts          renders the answer card and the steps list
    src/worker.ts         loads the WASM module and runs the engine off the main thread
    src/styles.css
  .github/workflows/pages.yml
  plan.md, README.md
```

## Milestones

### B0. The engine in the browser
- [x] Create the repo, and add cppmath as a submodule: `git submodule add https://github.com/rayyanaamir22/cppmath engine/cppmath`.
- [x] Write `engine/bindings.cpp`:
  ```cpp
  #include <emscripten/bind.h>
  #include "cppmath/api/api.hpp"
  EMSCRIPTEN_BINDINGS(cppmath) { emscripten::function("run", &cppmath::api::run_json); }
  ```
- [x] Write `engine/build.sh` (`brew install emscripten`):
  - flags: `em++ -std=c++17 -O2 -fexceptions --bind -sMODULARIZE -sEXPORT_ES6 -sALLOW_MEMORY_GROWTH`, with `-Iengine/cppmath/include`;
  - sources: the set cppmath's Makefile links for `test_api` (`API_SRC`): `src/core/**`, the `src/sets` classes, `src/algebra/*`, big integers and rationals, the numerics, calculus, solve, diffeq and api sources, and `src/linalg/vector.cpp` and `src/linalg/banded.cpp`;
  - leave out `src/linalg/matmul.cpp`: it uses `std::thread`, and threads in WASM need special server headers.
- [x] Have `src/worker.ts` load the module and answer `{op, input, options}` messages with the parsed JSON, so a slow numerical solve never freezes the page.
- [x] **Done when:** a bare page solves `x^2 = 2` and renders `answer_latex` with KaTeX.

### B1. The calculator (Symbolab-style)
- [x] **Operation tabs** across the top: Solve · Simplify · Derivative · Integral · Limit · Taylor · ODE. Each shows its extra fields:

  | Operation | Extra fields |
  |---|---|
  | Derivative | the variable |
  | Integral | the variable; optional bounds |
  | Limit | the point; the side |
  | Taylor | the point; the order |

- [x] **The input:** a MathLive `<math-field>`, so a fraction looks like a fraction as you type.
- [x] **Keyboard tabs** below the input, as custom MathLive virtual-keyboard layouts:

  | Tab | Keys |
  |---|---|
  | **Basic** | digits, `+ − × ÷`, fraction, xⁿ, √, ⁿ√, ( ), `= < ≤ > ≥`, x, y, π, e |
  | **Functions** | sin, cos, tan, sin⁻¹, cos⁻¹, tan⁻¹, sinh, cosh, ln, log, eˣ, \|x\|, n! |
  | **Greek** | α β γ δ ε θ λ μ π σ φ ω, and Γ Δ Σ Ω |
  | **Calculus** | d/dx, ∂, ∫, ∫ₐᵇ, lim, Σ, ∏, ∞, ′ |

- [x] **Go:** a large Go button, and Enter. Example chips under the input ("Try: x² − 5x + 6 = 0").
- [x] **`src/latex.ts`:** rewrites MathLive's LaTeX into what cppmath's `LatexParser` accepts (`\left(`, `\cdot`, `\operatorname{…}`, `\exponentialE`, …).
  - It also turns `d/dx (…)`, `∫ … dx` and `lim …`, when they are the whole input, into the matching operation, since the engine reads `\frac{d}{dx}` as a fraction. Nested inside a larger expression they are refused with a message.
  - `λ` is reserved in cppmath, so it travels as another Greek letter and is put back in the response.
  - cppmath's `\log` is the natural logarithm, so the keyboard's log key inserts `\log_{10}`.

### B2. Answer and steps (in the same window, below)
- [x] **An answer card:** `input_latex` and `answer_latex` in KaTeX, then the method and the notes.
- [x] **A scrollable list of step cards.** Each card shows the title (with its inline `$…$` maths rendered), the typeset `latex`, and the `detail` behind a toggle.
  - Sub-steps collapse under a chevron, as in Symbolab.
  - "Show all steps" / "Hide steps".
  - Smooth scroll to the answer.
- [x] **Errors** shown inline, with the engine's message.

### B3. Polish
- [x] A history of recent problems (localStorage).
- [x] Dark mode, and a responsive layout for phones.
- [x] Copy the answer as LaTeX.
- [x] Shareable links: `?op=solve&q=…`.
  - Themes, one per way of writing maths down: Euclid (the red, yellow and blue of Byrne's coloured Euclid, 1847), Chalkboard, Babylon (the clay and lapis of Plimpton 322), Blueprint, and Grid (polished black, lit cyan outlines). Euclid is the default; the others are under Settings. Fonts are self-hosted (Fontsource) and load only for the theme in use.
  - The links carry `op`, `q` (the LaTeX) and the operation's own fields (`var`, `lower`, `upper`, `point`, `side`, `order`); a link solves on arrival. The history keeps the last 20 problems, in this browser only.

### B4. Deploy
- [x] A GitHub Actions workflow: install emsdk, run `engine/build.sh`, then `npm ci && npm run build`, and publish `web/dist` to Pages.
  - `.github/workflows/pages.yml` publishes https://rayyanaamir22.github.io/cppmath-ui/. It also runs both test suites, and deploys only from `main` when they pass.
  - Emscripten is pinned there (`EMSCRIPTEN_VERSION`); raise it together with the local one.
- [ ] Link it from the personal website's cppmath entry.

### Later
- Graphing the function or the solution (needs a sampling operation in cppmath).
- A matrix tab: det, inverse, eigenvalues through cppmath's linalg.
- PDEs.
- Photomath-style photo input (OCR of handwritten maths).

## Verification
- **Engine in Node:** `node engine/test.mjs` runs known cases (the same ones as cppmath's `test_api`) against the WASM build. The JSON must match the native build's.
- **LaTeX corpus:** Vitest (`npm test`) checks that every keyboard key's LaTeX, and every example chip, parses.
- **By hand:** `npm run dev`. Solve sample problems for each operation using only the keyboard tabs. Steps scroll and collapse, errors show, and the page stays responsive during a slow solve.
- **Deploy:** the Pages URL works in Safari and Chrome, on desktop and phone.

## Updating the engine

To pick up new engine work:
```sh
cd engine/cppmath && git pull origin main && cd ../.. && git add engine/cppmath && git commit -m "Bump cppmath"
```
Then rebuild the WASM. Engine changes are made in cppmath first; most UI work needs none.
