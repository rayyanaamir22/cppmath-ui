#!/usr/bin/env bash
# Builds cppmath's symbolic engine to WebAssembly: web/src/engine/cppmath.{js,wasm}.
#
# Needs Emscripten (`brew install emscripten`, or emsdk). Objects are compiled in parallel into engine/build/,
# then linked with engine/bindings.cpp, which exposes api::run_json as `run`.
#
#   engine/build.sh            # -O2
#   OPT=-O0 engine/build.sh    # faster to compile, for debugging
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CPPMATH="$ROOT/engine/cppmath"
OBJ="$ROOT/engine/build"
OUT="$ROOT/web/src/engine"
OPT="${OPT:--O2}"
JOBS="${JOBS:-$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)}"

command -v em++ >/dev/null || { echo "em++ not found: install Emscripten (brew install emscripten)" >&2; exit 1; }
[ -f "$CPPMATH/include/cppmath/api/api.hpp" ] || { echo "engine/cppmath is empty: git submodule update --init" >&2; exit 1; }

# The sources api::run_json needs: the same set as cppmath's Makefile links for test_api (API_SRC). It leaves out
# src/linalg/matmul.cpp, which uses std::thread (threads in WASM need cross-origin-isolation headers Pages can't send).
cd "$CPPMATH"
SOURCES=(
    src/core/*.cpp src/core/parse/*.cpp
    src/sets/IntervalSet.cpp src/sets/FiniteSet.cpp src/sets/UnionSet.cpp src/sets/IntersectionSet.cpp
    src/sets/EmptySet.cpp src/sets/UniversalSet.cpp src/sets/PredicateSet.cpp src/sets/normal_form.cpp
    src/algebra/polynomial.cpp src/algebra/roots.cpp src/algebra/expression.cpp src/algebra/factor_rational.cpp
    src/number_theory/big_integer.cpp src/number_theory/big_rational.cpp
    src/numerics/root.cpp src/numerics/expression.cpp src/numerics/quadrature.cpp src/numerics/stencil.cpp src/numerics/ode.cpp
    src/calculus/diff.cpp src/calculus/limit.cpp src/calculus/definite.cpp src/calculus/taylor.cpp src/calculus/integrate.cpp
    src/solve/problem.cpp src/solve/solution.cpp src/solve/solve.cpp src/solve/identities.cpp src/solve/rules.cpp
    src/diffeq/problem.cpp src/diffeq/solution.cpp src/diffeq/solve.cpp
    src/diffeq/pde.cpp src/diffeq/pde_solution.cpp src/diffeq/pde_solve.cpp src/diffeq/pde_exact.cpp
    src/linalg/vector.cpp src/linalg/banded.cpp
    src/api/api.cpp src/api/json.cpp
)

# `-include string`: src/numerics/ode.cpp and src/linalg/banded.cpp use std::to_string without including <string>,
# which libstdc++ pulls in transitively and Emscripten's libc++ doesn't. Drop it once cppmath includes it itself.
CXXFLAGS=(-std=c++17 "$OPT" -fexceptions -Iinclude -include string)
mkdir -p "$OBJ" "$OUT"

# Compile each source to engine/build/<path with / as __>.o, in parallel; skip objects newer than their source and
# every header (a header change rebuilds everything, which is simple and safe).
NEWEST_HEADER="$(find include -name '*.hpp' -newer "$OBJ/.stamp" 2>/dev/null | head -1 || true)"
[ -f "$OBJ/.stamp" ] && [ "$(cat "$OBJ/.stamp")" != "$OPT" ] && NEWEST_HEADER="opt changed"
export OBJ
printf '%s\n' "${SOURCES[@]}" | while read -r src; do
    obj="$OBJ/${src//\//__}.o"
    if [ -n "$NEWEST_HEADER" ] || [ ! -f "$OBJ/.stamp" ] || [ "$src" -nt "$obj" ]; then echo "$src"; fi
done | xargs -P "$JOBS" -I{} sh -c 'src="{}"; obj="$OBJ/$(echo "$src" | sed "s#/#__#g").o"; echo "  em++ $src"; em++ '"${CXXFLAGS[*]}"' -c "$src" -o "$obj"'

OBJECTS=()
for src in "${SOURCES[@]}"; do OBJECTS+=("$OBJ/${src//\//__}.o"); done

echo "  link → web/src/engine/cppmath.{js,wasm}"
em++ "${CXXFLAGS[@]}" "$ROOT/engine/bindings.cpp" "${OBJECTS[@]}" \
    --bind \
    -sMODULARIZE -sEXPORT_ES6 -sEXPORT_NAME=createCppmath \
    -sENVIRONMENT=web,worker,node \
    -sALLOW_MEMORY_GROWTH -sSTACK_SIZE=4194304 \
    -o "$OUT/cppmath.js"

echo "$OPT" > "$OBJ/.stamp"
ls -lh "$OUT"/cppmath.js "$OUT"/cppmath.wasm | awk '{print "  " $5 "\t" $NF}'
