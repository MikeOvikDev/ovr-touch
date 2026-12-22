/** Uppdaterar ref:en i samma steg som åtgärden, innan nästa klick kan läsa läget. */
export function syncStateRef<S, A>(ref: { current: S }, reducer: (state: S, action: A) => S, action: A): S {
  const next = reducer(ref.current, action);
  ref.current = next;
  return next;
}
