import { getCurrentScope, onScopeDispose, ref, watch, type Ref, type WatchSource } from "vue";

/**
 * Follows a busy flag for showing a loader without flicker. It turns on only
 * once the source has been true for `delay` ms, so quick work shows nothing,
 * and once on it stays on for at least `minVisible` ms, so a loader that does
 * show never just blinks.
 */
export function useDelayedFlag(
  source: WatchSource<boolean>,
  { delay = 300, minVisible = 500 }: { delay?: number; minVisible?: number } = {},
): Readonly<Ref<boolean>> {
  const visible = ref(false);
  let shownAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clear() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }

  watch(
    source,
    (busy) => {
      clear();
      if (busy) {
        if (visible.value) return;
        timer = setTimeout(() => {
          timer = undefined;
          visible.value = true;
          shownAt = Date.now();
        }, delay);
      } else if (visible.value) {
        const left = minVisible - (Date.now() - shownAt);
        if (left <= 0) {
          visible.value = false;
        } else {
          timer = setTimeout(() => {
            timer = undefined;
            visible.value = false;
          }, left);
        }
      }
    },
    { immediate: true },
  );

  if (getCurrentScope()) onScopeDispose(clear);

  return visible;
}
