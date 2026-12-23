/** Shared by the proxy, the session reader and the demo banner. No server imports. */

/** Set by the proxy on every request; whatever the client sent is overwritten. */
export const REQUEST_METHOD_HEADER = "x-battend-method";
/** On a refused write, so the page can explain instead of failing. */
export const DEMO_READ_ONLY_HEADER = "x-battend-demo";
