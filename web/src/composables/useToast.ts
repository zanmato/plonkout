import type { ToastMessageOptions } from "primevue/toast";
import { useToast as usePrimeToast } from "primevue/usetoast";

/** The detail of an undo toast */
export interface UndoDetail {
  text: string;
  onUndo: () => void;
}

export function useToast() {
  const toast = usePrimeToast();

  const showSuccess = (message: string) => {
    toast.add({
      severity: "success",
      detail: message,
      life: 3000,
    });
  };

  const showError = (message: string) => {
    toast.add({
      severity: "error",
      detail: message,
      life: 5000,
    });
  };

  const showWarning = (message: string) => {
    toast.add({
      severity: "warn",
      detail: message,
      life: 4000,
    });
  };

  const showInfo = (message: string) => {
    toast.add({
      severity: "info",
      detail: message,
      life: 3000,
    });
  };

  /**
   * A done thing that can be taken back, with an Undo button. App.vue shows
   * the "undo" group with that button.
   */
  const showUndo = (message: string, onUndo: () => void) => {
    const entry: ToastMessageOptions = {
      severity: "secondary",
      group: "undo",
      detail: { text: message, onUndo } satisfies UndoDetail,
      life: 6000,
    };
    toast.add(entry);
  };

  return {
    showUndo,
    showSuccess,
    showError,
    showWarning,
    showInfo,
  };
}
