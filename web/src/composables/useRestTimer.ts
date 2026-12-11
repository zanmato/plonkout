/**
 * The rest timer between sets. One for the whole app, so it keeps running
 * while the user looks at another tab, and it stores when rest ends rather
 * than a ticking counter: a locked phone or a tab in the background stops
 * timers, but the end time is still right when the app wakes up again.
 */
import { computed, reactive, ref } from "vue";
import { getSetting, saveSetting } from "@/api/data";

const STORAGE_KEY = "plonkout.rest";

/** Rest lengths offered in the rest sheet, in seconds */
export const REST_PRESETS = [60, 90, 120, 180, 240] as const;
export const DEFAULT_REST_SECONDS = 120;

export interface RestState {
  /** Epoch milliseconds when rest is over, null when not resting */
  endsAt: number | null;
  /** The whole rest length in seconds, for the progress */
  total: number;
  /** The exercise rested for, whose rest length the sheet changes */
  exercise: string;
  /** What comes next, e.g. "Top set · 34 kg × 3" */
  next: string;
  /** The user resting, so another user signing in on the device does not see it */
  userId: string | null;
  /** The set ticked off that started this rest, e.g. "workoutId/2/3" */
  source: string;
  /** Whether to announce the end, kept so a reload does not depend on the settings */
  notify: boolean;
}

const idle = (): RestState => ({ endsAt: null, total: 0, exercise: "", next: "", userId: null, source: "", notify: false });

// The signed in user, set by useAuth. Undefined until it is known.
let currentUser: string | null | undefined;

function load(): RestState {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as RestState | null;
    if (stored && typeof stored.endsAt === "number" && stored.endsAt > Date.now()) {
      return { ...idle(), ...stored };
    }
  } catch {
    // A broken entry is no rest
  }
  return idle();
}

function persist(): void {
  try {
    if (state.endsAt === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Without storage the timer lasts until reload
  }
}

const state = reactive<RestState>(load());
const now = ref(Date.now());
let ticker: ReturnType<typeof setInterval> | null = null;
let alarm: ReturnType<typeof setTimeout> | null = null;

/** Rest preferences, stored with the account's other settings */
export interface RestSettings {
  /** Seconds of rest when the exercise has no length of its own */
  defaultSeconds: number;
  /** The rest length last picked per exercise name */
  byExercise: Record<string, number>;
  /** Start resting when a set is ticked off */
  autoStart: boolean;
  /** Vibrate and send a notification when rest ends */
  notify: boolean;
}

const settings = reactive<RestSettings>({
  defaultSeconds: DEFAULT_REST_SECONDS,
  byExercise: {},
  autoStart: true,
  notify: false,
});
let settingsLoaded: Promise<void> | null = null;

/** Loads the rest settings once */
export function loadRestSettings(): Promise<void> {
  settingsLoaded ??= (async () => {
    try {
      settings.defaultSeconds = await getSetting("restSeconds", DEFAULT_REST_SECONDS);
      settings.byExercise = await getSetting<Record<string, number>>("restByExercise", {});
      settings.autoStart = await getSetting("restAutoStart", true);
      settings.notify = await getSetting("restNotify", false);
    } catch {
      settingsLoaded = null;
    }
  })();
  return settingsLoaded;
}

/** Forgets the loaded settings and any rest, e.g. on sign out */
export function resetRestTimer(): void {
  settingsLoaded = null;
  currentUser = undefined;
  Object.assign(settings, { defaultSeconds: DEFAULT_REST_SECONDS, byExercise: {}, autoStart: true, notify: false });
  stop();
}

/**
 * Tells the timer who is signed in. A rest of another user, or any rest once
 * nobody is, is dropped. A rest kept over a reload loads the settings, for
 * the rest sheet.
 */
export function setRestUser(userId: string | null): void {
  if (currentUser !== undefined && currentUser !== userId) {
    settingsLoaded = null;
    Object.assign(settings, { defaultSeconds: DEFAULT_REST_SECONDS, byExercise: {}, autoStart: true, notify: false });
  }
  currentUser = userId;
  if (state.endsAt !== null && (userId === null || state.userId !== userId)) stop();
  if (userId !== null && state.endsAt !== null) void loadRestSettings();
}

function stop(): void {
  Object.assign(state, idle());
  persist();
  if (ticker) clearInterval(ticker);
  if (alarm) clearTimeout(alarm);
  ticker = null;
  alarm = null;
}

function schedule(): void {
  if (ticker) clearInterval(ticker);
  if (alarm) clearTimeout(alarm);
  now.value = Date.now();
  if (state.endsAt === null) return;
  ticker = setInterval(() => {
    now.value = Date.now();
  }, 250);
  alarm = setTimeout(finish, Math.max(0, state.endsAt - Date.now()));
}

/** Rest is over: let the user know, if they asked to be told */
function finish(): void {
  const late = state.endsAt !== null && Date.now() - state.endsAt > 60_000;
  const exercise = state.exercise;
  const announce = state.notify;
  stop();
  // Coming back long after rest ended is no time to buzz
  if (late) return;
  // Asked for when the rest began, which a reload keeps
  if (!announce) return;
  navigator.vibrate?.([200, 100, 200]);
  void notify(exercise);
}

async function notify(exercise: string): Promise<void> {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const title = restOverText.title;
  const options = { body: exercise ? restOverText.body(exercise) : undefined, tag: "plonkout-rest" };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options);
  } catch {
    // Some browsers only allow notifications through a service worker
  }
}

/** The notification's words, set by the app in the user's language */
const restOverText = {
  title: "Rest is over",
  body: (exercise: string) => exercise,
};

/** Sets the words of the rest over notification */
export function setRestNotificationText(title: string, body: (exercise: string) => string): void {
  restOverText.title = title;
  restOverText.body = body;
}

// The app coming back to the front catches up at once, a phone that was
// locked through the end of rest clears it there
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || state.endsAt === null) return;
    if (state.endsAt <= Date.now()) finish();
    else schedule();
  });
}
if (state.endsAt !== null) schedule();

export function useRestTimer() {
  const remaining = computed(() =>
    state.endsAt === null ? 0 : Math.max(0, Math.ceil((state.endsAt - now.value) / 1000)),
  );
  const active = computed(() => state.endsAt !== null);
  /** Share of the rest that has passed, 0 to 1 */
  const progress = computed(() =>
    state.total > 0 ? Math.min(1, Math.max(0, 1 - remaining.value / state.total)) : 0,
  );

  /** The rest length for an exercise: its own, else the default */
  function restFor(exercise: string): number {
    return settings.byExercise[exercise] ?? settings.defaultSeconds;
  }

  /**
   * Starts resting after a set of an exercise
   * @param source - The set that was ticked off, to take the rest back with it
   */
  function start(exercise: string, next = "", seconds = restFor(exercise), source = ""): void {
    Object.assign(state, {
      endsAt: Date.now() + seconds * 1000,
      total: seconds,
      exercise,
      next,
      userId: currentUser ?? null,
      source,
      notify: settings.notify,
    });
    persist();
    schedule();
  }

  /**
   * Adds or takes seconds off the time left, ending rest at zero. The rest
   * length stays, so the progress moves with it.
   */
  function adjust(seconds: number): void {
    if (state.endsAt === null) return;
    state.endsAt += seconds * 1000;
    if (state.endsAt <= Date.now()) {
      stop();
      return;
    }
    persist();
    schedule();
  }

  /** Picks the rest length of the exercise rested for, which also applies to this rest */
  async function setExerciseRest(seconds: number): Promise<void> {
    const exercise = state.exercise;
    if (state.endsAt !== null) {
      const started = state.endsAt - state.total * 1000;
      state.endsAt = started + seconds * 1000;
      state.total = seconds;
      if (state.endsAt <= Date.now()) stop();
      else {
        persist();
        schedule();
      }
    }
    if (!exercise) return;
    settings.byExercise = { ...settings.byExercise, [exercise]: seconds };
    await saveSetting("restByExercise", settings.byExercise);
  }

  async function setAutoStart(value: boolean): Promise<void> {
    settings.autoStart = value;
    await saveSetting("restAutoStart", value);
  }

  /** Turns the end of rest alert on, asking for notifications if need be */
  async function setNotify(value: boolean): Promise<void> {
    settings.notify = value;
    if (state.endsAt !== null) {
      state.notify = value;
      persist();
    }
    if (value && typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Vibration still works without notifications
      }
    }
    await saveSetting("restNotify", value);
  }

  async function setDefaultSeconds(seconds: number): Promise<void> {
    settings.defaultSeconds = seconds;
    await saveSetting("restSeconds", seconds);
  }

  return {
    state: state as Readonly<RestState>,
    settings: settings as Readonly<RestSettings>,
    remaining,
    active,
    progress,
    restFor,
    start,
    adjust,
    skip: stop,
    setExerciseRest,
    setAutoStart,
    setNotify,
    setDefaultSeconds,
  };
}

/** Seconds as m:ss */
export function formatRest(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
