export function assert(condition, code) {
  if (condition) return;
  const err = new Error(`Invariant failed: ${code}`);
  err.code = code;
  throw err;
}
