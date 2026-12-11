/** The parts of a route that decide whether a view starts afresh */
export interface KeyedRoute {
  name?: unknown;
  path: string;
  params: Record<string, unknown>;
}

/**
 * The key of the routed view after a navigation. Every page gets its own
 * view, so going from a workout to a template, or from one workout to
 * another, does not reuse the editor with the old page's data. A new record
 * that got its id on its first save is still the same page, so its editor is
 * kept rather than remounted while the user types.
 */
export function nextViewKey(current: string, from: KeyedRoute | null, to: KeyedRoute): string {
  if (from && from.name === to.name && !from.params.id && to.params.id) return current;
  return to.path;
}
