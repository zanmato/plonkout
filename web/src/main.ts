import { createApp } from "vue";
import {
  createRouter,
  createWebHashHistory,
  type RouteRecordRaw,
} from "vue-router";
import { createI18n } from "vue-i18n";
import { createHead } from "@unhead/vue/client";
import PrimeVue from "primevue/config";
import ToastService from "primevue/toastservice";
import App from "@/App.vue";
import { onUnauthorized } from "@/api";
import { useAuth } from "@/composables/useAuth";
import { scrollAfterNavigation } from "@/utils/viewKey";
import { restoreLogTo, whenTallEnough } from "@/utils/scrollRestore";
import "@/assets/css/app.css";
import "vue3-virtual-scroller/dist/vue3-virtual-scroller.css";

// Import i18n translations
import en from "@/locales/en.json";
import sv from "@/locales/sv.json";

declare module "vue-router" {
  interface RouteMeta {
    /** Reachable without signing in. */
    public?: boolean;
  }
}

// Router configuration with dynamic imports for code splitting
const routes: RouteRecordRaw[] = [
  { path: "/", redirect: "/log" },
  {
    path: "/welcome",
    component: () => import("@/views/auth/Welcome.vue"),
    name: "welcome",
    meta: { public: true },
  },
  {
    path: "/signup",
    component: () => import("@/views/auth/Signup.vue"),
    name: "signup",
    meta: { public: true },
  },
  {
    // The consent page of an MCP client signing in. It needs a signed in
    // user, so the guard sends the person through sign in first and back here.
    path: "/authorize",
    component: () => import("@/views/auth/Authorize.vue"),
    name: "authorize",
  },
  {
    path: "/recover",
    component: () => import("@/views/auth/Recover.vue"),
    name: "recover",
    meta: { public: true },
  },
  {
    path: "/templates",
    component: () => import("@/views/Workouts.vue"),
    name: "templates",
  },
  {
    path: "/log",
    component: () => import("@/views/WorkoutLog.vue"),
    name: "log",
  },
  {
    path: "/plan",
    component: () => import("@/views/Plan.vue"),
    name: "plan",
  },
  {
    path: "/workout/:id?",
    component: () => import("@/views/WorkoutEdit.vue"),
    name: "workout-edit",
    props: true,
  },
  {
    path: "/template/:id?",
    component: () => import("@/views/WorkoutEdit.vue"),
    name: "template-edit",
    props: true,
  },
  {
    path: "/food",
    component: () => import("@/views/Food.vue"),
    name: "food",
  },
  {
    path: "/food/goal",
    component: () => import("@/views/FoodGoal.vue"),
    name: "food-goal",
  },
  {
    path: "/statistics",
    component: () => import("@/views/Statistics.vue"),
    name: "statistics",
  },
  {
    path: "/settings",
    component: () => import("@/views/Settings.vue"),
    name: "settings",
  },
];

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
  // The document is the one scroller, so each new view starts at the top.
  // Back and Forward return to where the page was, once it has loaded that
  // far. The Log loads its pages up to there itself.
  scrollBehavior(to, from, saved) {
    if (saved) {
      if (to.name === "log") {
        restoreLogTo(saved.top);
        return false;
      }
      return whenTallEnough(saved.top);
    }
    return scrollAfterNavigation(from, to, window.history.state);
  },
});

// Everything but the sign in pages needs a user. The user is loaded once and
// shared, so this is one request per app start, not per navigation.
router.beforeEach(async (to) => {
  const auth = useAuth();
  let signedIn = false;
  try {
    signedIn = (await auth.load()) !== null;
  } catch (error) {
    // The server could not be reached. The sign in page says so when used.
    console.error("Could not load the signed in user:", error);
  }
  if (to.meta.public) {
    if (!signedIn || to.name !== "welcome") return true;
    // Already signed in, e.g. in another tab: carry on where the link pointed.
    const returnTo = typeof to.query.returnTo === "string" ? to.query.returnTo : "";
    return returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : { name: "log" };
  }
  return signedIn ? true : { name: "welcome", query: { returnTo: to.fullPath } };
});

// A session that expires mid use sends the person back to sign in, and back
// to where they were afterwards.
onUnauthorized(() => {
  useAuth().clear();
  const current = router.currentRoute.value;
  if (!current.meta.public) {
    router.replace({ name: "welcome", query: { returnTo: current.fullPath } });
  }
});

// i18n configuration
const messages = {
  en,
  sv,
};

const i18n = createI18n({
  locale: "en",
  fallbackLocale: "en",
  legacy: false,
  datetimeFormats: {
    sv: {
      long: {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
      },
      short: {
        year: "numeric",
        month: "short",
        day: "numeric",
      },
      month: {
        month: "long",
        year: "numeric",
      },
    },
    en: {
      long: {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
      },
      short: {
        year: "numeric",
        month: "short",
        day: "numeric",
      },
      month: {
        month: "long",
        year: "numeric",
      },
    },
  },
  messages,
});

const head = createHead();

const app = createApp(App);
app.use(router);
app.use(i18n);
app.use(head);
app.use(PrimeVue);
app.use(ToastService);
app.mount("#app");
