/**
 * App navigation rules.
 * - The only default and fallback destination is /home.
 * - Root destinations (bottom-nav tabs, drawer top-level items) do not stack history:
 *   from Home they push (so back returns Home), from anywhere else they replace.
 * - Back buttons use history only when the previous entry was reached inside this app
 *   session; otherwise they go to the fallback (/home).
 * - Nothing here is persisted. The trail lives in memory and starts fresh on every load.
 */

export const HOME = "/home";
export const ROOT_TABS = ["/home", "/reels", "/messages", "/profile"] as const;

type Router = { push: (href: string) => void; replace: (href: string) => void; back: () => void };

let trail: string[] = [];
let nextIsReplace = false;

export function isRootTab(path: string) {
  return (ROOT_TABS as readonly string[]).includes(path);
}

/** Called by the app shell on every path change. kind is "pop" after a browser back/forward. */
export function recordPath(path: string, kind: "nav" | "pop") {
  if (!trail.length) {
    trail = [path];
    nextIsReplace = false;
    return;
  }
  if (trail[trail.length - 1] === path) {
    nextIsReplace = false;
    return;
  }
  if (kind === "pop") {
    const at = trail.lastIndexOf(path);
    trail = at >= 0 ? trail.slice(0, at + 1) : [path];
  } else if (nextIsReplace) {
    trail = [...trail.slice(0, -1), path];
  } else {
    trail = [...trail, path];
  }
  nextIsReplace = false;
}

/** The in-app entry below the current one, or null when the user arrived here directly. */
export function previousPath(): string | null {
  return trail.length > 1 ? trail[trail.length - 2] : null;
}

export function currentTrail() {
  return [...trail];
}

/** Back button: history when the previous entry is ours, otherwise the fallback (default /home). */
export function goBack(router: Router, fallback: string = HOME) {
  if (previousPath()) {
    router.back();
    return;
  }
  nextIsReplace = true;
  router.replace(fallback);
}

/** Navigate to a root destination without stacking history. */
export function goRoot(router: Router, href: string, current: string) {
  if (href === current) return false;
  if (href === HOME) {
    if (previousPath() === HOME) {
      router.back();
      return true;
    }
    nextIsReplace = true;
    router.replace(HOME);
    return true;
  }
  if (current === HOME) {
    router.push(href);
    return true;
  }
  nextIsReplace = true;
  router.replace(href);
  return true;
}

/** A replace navigation that should not count as a new history entry (used by guards). */
export function replaceTo(router: Router, href: string) {
  nextIsReplace = true;
  router.replace(href);
}

/** Test hook. */
export function resetTrail() {
  trail = [];
  nextIsReplace = false;
}
