if (process.env.CHRONICLE_TEST_FIXED_CODE === "1") {
  const crypto = require("node:crypto");
  const randomInt = crypto.randomInt;
  crypto.randomInt = (...args) => {
    if (args.length === 1 && args[0] === "ABCDEFGHJKMNPQRSTUVWXYZ23456789".length) return 0;
    return randomInt(...args);
  };
  require("node:module").syncBuiltinESMExports();
}

const fetchOriginal = globalThis.fetch;
globalThis.fetch = (resource, options) => {
  const url = new URL(resource instanceof Request ? resource.url : resource);
  if (url.origin === process.env.CHRONICLE_TEST_BUILT_WORKER_ORIGIN) {
    url.port = process.env.CHRONICLE_TEST_WORKER_PORT;
    return fetchOriginal(url, options);
  }
  return fetchOriginal(resource, options);
};
