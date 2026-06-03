// Shared webpack config for all monorepo apps (nest build <app> --webpack).
// Two jobs:
//   1. Resolve the @app/* path aliases to their lib source so they get bundled
//      (tsc-only builds leave bare require("@app/..") that Node can't resolve).
//   2. Keep everything in node_modules EXTERNAL — server apps require deps at
//      runtime, native modules (bcrypt) can't be bundled, and OpenTelemetry needs
//      the real (un-bundled) modules to patch for auto-instrumentation.
const path = require('path');

module.exports = function (options) {
  return {
    ...options,
    resolve: {
      ...options.resolve,
      alias: {
        ...(options.resolve && options.resolve.alias),
        '@app/contracts': path.resolve(__dirname, 'libs/contracts/src'),
        '@app/schemas': path.resolve(__dirname, 'libs/schemas/src'),
        '@app/observability': path.resolve(__dirname, 'libs/observability/src'),
      },
    },
    externals: [
      function ({ request }, callback) {
        // Bundle relative imports and our @app/* aliases; externalize the rest
        // (everything resolved from node_modules).
        if (
          request &&
          !request.startsWith('.') &&
          !request.startsWith('/') &&
          !request.startsWith('@app/') &&
          !path.isAbsolute(request)
        ) {
          return callback(null, 'commonjs ' + request);
        }
        callback();
      },
    ],
  };
};
