import { type RefObject, useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";

const hasWindow = typeof window !== "undefined";

/** useLayoutEffect in the browser, useEffect on the server (where neither runs, but only one warns). */
export const useIsomorphicLayoutEffect: typeof useLayoutEffect = hasWindow ? useLayoutEffect : useEffect;

const noop = (): void => {};
const subscribeNothing = (): (() => void) => noop;

/**
 * Whether a media query matches. Pass null to skip it. On the server, and while hydrating, it reports
 * false so the first render matches the server's HTML.
 */
export function useMediaQuery(query: string | null): boolean {
  const supported = hasWindow && typeof window.matchMedia === "function";
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!query || !supported) return noop;
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query, supported],
  );
  const getSnapshot = (): boolean => !!query && supported && window.matchMedia(query).matches;
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** Whether the browser tab is in the foreground. Always true when `enabled` is false. */
export function usePageVisible(enabled: boolean): boolean {
  return useSyncExternalStore(
    enabled && hasWindow ? subscribeVisibility : subscribeNothing,
    () => !enabled || !hasWindow || document.visibilityState !== "hidden",
    () => true,
  );
}

/**
 * Whether the element is at least partly on screen: null until the browser has said, then true or false.
 * Always true when `enabled` is false or the browser can't tell.
 */
export function useInView(ref: RefObject<Element | null>, enabled: boolean): boolean | null {
  const [inView, setInView] = useState<boolean | null>(enabled ? null : true);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setInView(entry.isIntersecting);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, enabled]);
  return enabled ? inView : true;
}
