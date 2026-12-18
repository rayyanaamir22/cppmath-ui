// Exposes cppmath's one UI entry point, api::run_json, to JavaScript as `run(operation, input, optionsJson)`.
#include <emscripten/bind.h>
#include "cppmath/api/api.hpp"

EMSCRIPTEN_BINDINGS(cppmath) {
    emscripten::function("run", &cppmath::api::run_json);
}
