/** Run after an open BottomSheet's history entry is popped, so a navigation is not undone by it. */
export function afterSheet(run: () => void) {
  if (typeof window !== "undefined" && window.history.state?.jengoSheet) {
    window.addEventListener("popstate", () => window.setTimeout(run, 0), { once: true });
  } else {
    run();
  }
}

/** Close an open BottomSheet from code: pop its history entry (the sheet then calls onClose). */
export function closeSheet(onClose: () => void) {
  if (typeof window !== "undefined" && window.history.state?.jengoSheet) window.history.back();
  else onClose();
}
