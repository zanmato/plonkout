/** The parts of a route that decide whether a view starts afresh */
export interface KeyedRoute {
  name?: unknown;
  path: string;
  params: Record<string, unknown>;
}

/** History state the editor passes when its first save gives a new record its id */
export const FIRST_SAVE_STATE = { firstSave: true } as const;

/**
 * The key of the routed view after a navigation. Every page gets its own
 * view, so going from a workout to a template, or from one workout to
 * another, does not reuse the editor with the old page's data. Only the
 * editor's own first save, which replaces the route of a new record with its
 * id and says so in the history state, keeps the editor rather than
 * remounting it while the user types. Anything else, such as duplicating an
 * unsaved workout, gets a fresh view.
 */
export function nextViewKey(
  current: string,
  from: KeyedRoute | null,
  to: KeyedRoute,
  state: unknown = null,
): string {
  const firstSave = Boolean((state as { firstSave?: unknown } | null)?.firstSave);
  if (firstSave && from && from.name === to.name && !from.params.id && to.params.id) return current;
  return to.path;
}
