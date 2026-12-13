/**
 * The locale dates and times are written in: the app's language with the
 * device's region, so English on a Swedish phone writes "4 Dec" and 18:30,
 * and the clock the user picked, when they picked one.
 */
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { getLocalPref, setLocalPref, type Clock } from "@/utils/localPrefs";

/** The region of the first device language that names one, "SE" for sv-SE */
export function deviceRegion(languages: readonly string[] = navigator.languages ?? []): string | undefined {
  for (const tag of languages) {
    try {
      const region = new Intl.Locale(tag).region;
      if (region) return region;
    } catch {
      // A malformed tag says nothing about the region
    }
  }
  return undefined;
}

export function formatLocale(language: string, clock: Clock, region = deviceRegion()): string {
  const options: Intl.LocaleOptions = {};
  if (region) options.region = region;
  if (clock !== "auto") options.hourCycle = clock === "12" ? "h12" : "h23";
  try {
    return new Intl.Locale(language, options).toString();
  } catch {
    return language;
  }
}

// Shared, so a change in Settings reaches every view at once
const clock = ref<Clock>(getLocalPref("clock"));

export function setClock(value: Clock) {
  clock.value = value;
  setLocalPref("clock", value);
}

export function useFormatLocale() {
  const { locale } = useI18n();
  return { formatLocale: computed(() => formatLocale(locale.value, clock.value)), clock };
}
