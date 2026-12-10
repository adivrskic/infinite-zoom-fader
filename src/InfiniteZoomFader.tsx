import * as React from "react";
import {
  type CSSProperties,
  type ForwardedRef,
  forwardRef,
  type HTMLAttributes,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  DEFAULT_BREAKPOINT,
  DEFAULT_HEIGHT,
  DEFAULT_OVERLAY,
  type FaderImage,
  type FaderImages,
  type FaderSettings,
  normalizeSettings,
  pickImages,
  timing,
  zoomRange,
} from "./config";
import { useInView, useIsomorphicLayoutEffect, useMediaQuery, usePageVisible } from "./hooks";

export interface InfiniteZoomFaderProps
  extends Partial<FaderSettings>,
    Omit<HTMLAttributes<HTMLDivElement>, "children" | "onChange"> {
  /** The photos, as one list or as `{ desktop, mobile }`. */
  images: FaderImages;
  /** Content to show over the photos. */
  children?: ReactNode;
  /** A color laid over the photos. true uses a 35% black, false removes it. Defaults to true when there are children. */
  overlay?: boolean | string;
  /** The height. A number is pixels; null leaves it to your CSS. Defaults to "100svh". */
  height?: string | number | null;
  /** The widest viewport, in pixels, that uses the mobile list. Defaults to 768. */
  breakpoint?: number;
  /** Freezes the zoom and the timer. */
  paused?: boolean;
  /** Pauses while scrolled out of view or while the tab is hidden. Defaults to true. */
  pauseWhenHidden?: boolean;
  /** "user" (the default) drops the zoom for people who ask for reduced motion. */
  reducedMotion?: "user" | "always" | "never";
  /** The photo to start with, counting from 0. Read once, when the slideshow mounts. */
  startIndex?: number;
  /** Loads the first photo at high priority (the default). Turn it off below the fold to load it lazily. */
  priority?: boolean;
  /** Called with the photo that is starting to appear, including the first. */
  onChange?: (index: number, image: FaderImage) => void;
}

/** The longest the slideshow waits for the next photo to download before moving on anyway. */
const MAX_WAIT_MS = 8000;

const loaded = new Map<string, Promise<void>>();

/** Downloads and decodes a photo before it is shown. A photo that fails still resolves, so the slideshow moves on. */
function preload(image: FaderImage): Promise<void> {
  if (typeof window === "undefined" || typeof Image === "undefined") return Promise.resolve();
  const key = `${image.src}\n${image.srcSet ?? ""}\n${image.sizes ?? ""}`;
  let promise = loaded.get(key);
  if (!promise) {
    const img = new Image();
    img.decoding = "async";
    if (image.srcSet) {
      img.sizes = image.sizes ?? "100vw";
      img.srcset = image.srcSet;
    }
    img.src = image.src;
    promise = (
      typeof img.decode === "function"
        ? img.decode()
        : new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = reject;
          })
    ).catch(() => undefined);
    if (loaded.size > 200) loaded.clear();
    loaded.set(key, promise);
  }
  return promise;
}

const reported = new Set<string>();
function warnOnce(message: string): void {
  const production = typeof process !== "undefined" && process.env?.NODE_ENV === "production";
  if (production || reported.has(message)) return;
  reported.add(message);
  console.warn(`infinite-zoom-fader: ${message}`);
}

/** React 18 only knows the lowercase attribute; React 19 wants the camelCase prop. */
const highPriority: Record<string, string> = React.version.startsWith("18.")
  ? { fetchpriority: "high" }
  : { fetchPriority: "high" };

function assignRef<T>(ref: ForwardedRef<T>, value: T | null): void {
  if (typeof ref === "function") ref(value);
  else if (ref) ref.current = value;
}

interface SlideProps {
  image: FaderImage;
  from: number;
  to: number;
  zoomMs: number;
  fadeMs: number;
  easing: string;
  fadeIn: boolean;
  halted: boolean;
  priority: "high" | "lazy" | "auto";
  current: boolean;
  onShown: () => void;
  /** The mobile list's first photo, so the server's HTML already shows phones the right one. */
  narrowSource?: { media: string; image: FaderImage } | null;
}

function Slide({ image, from, to, zoomMs, fadeMs, easing, fadeIn, halted, priority, current, onShown, narrowSource }: SlideProps) {
  const ref = useRef<HTMLImageElement>(null);
  const haltedRef = useRef(halted);
  haltedRef.current = halted;
  const onShownRef = useRef(onShown);
  onShownRef.current = onShown;

  // The fade runs once, when the slide arrives.
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!fadeIn || fadeMs <= 0 || !el || typeof el.animate !== "function") {
      onShownRef.current();
      return;
    }
    const fade = el.animate({ opacity: [0, 1] }, { duration: fadeMs, easing: "ease-in-out", fill: "backwards" });
    if (haltedRef.current) fade.pause();
    let live = true;
    fade.finished.then(
      () => live && onShownRef.current(),
      () => undefined,
    );
    return () => {
      live = false;
      fade.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per slide
  }, []);

  // The zoom restarts when its settings or its photo change, so changes in a playground show at once.
  // The timer that moves to the next slide restarts on the same changes (see `timerKey`), so the two stay in step.
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== "function" || from === to || zoomMs <= 0) return;
    const frames = { transform: [`scale(${from})`, `scale(${to})`] };
    let zoom: Animation;
    try {
      zoom = el.animate(frames, { duration: zoomMs, easing, fill: "forwards" });
    } catch {
      zoom = el.animate(frames, { duration: zoomMs, easing: "linear", fill: "forwards" });
    }
    if (haltedRef.current) zoom.pause();
    return () => zoom.cancel();
  }, [from, to, zoomMs, fadeMs, easing, image.src]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.getAnimations !== "function") return;
    for (const animation of el.getAnimations()) {
      if (halted && animation.playState === "running") animation.pause();
      else if (!halted && animation.playState === "paused") animation.play();
    }
  }, [halted]);

  const focus = image.focus || "center";
  const style: CSSProperties = {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    maxWidth: "none",
    objectFit: "cover",
    objectPosition: focus,
    transformOrigin: focus,
    transform: `scale(${from})`,
    willChange: "transform, opacity",
    // Hides the alt text and broken-image icon if a photo fails to load.
    color: "transparent",
    userSelect: "none",
  };

  const img = (
    <img
      ref={ref}
      className="izf__image"
      data-izf-slide={current ? "current" : "previous"}
      aria-hidden={current ? undefined : true}
      src={image.src}
      srcSet={image.srcSet}
      sizes={image.srcSet ? (image.sizes ?? "100vw") : image.sizes}
      alt={image.alt ?? ""}
      decoding="async"
      draggable={false}
      style={style}
      loading={priority === "lazy" ? "lazy" : undefined}
      {...(priority === "high" ? highPriority : null)}
    />
  );
  if (!narrowSource) return img;
  const narrow = narrowSource.image;
  return (
    <picture>
      <source
        media={narrowSource.media}
        srcSet={narrow.srcSet ?? narrow.src}
        sizes={narrow.srcSet ? (narrow.sizes ?? "100vw") : undefined}
      />
      {img}
    </picture>
  );
}

/**
 * A full-screen (or any-size) slideshow that slowly zooms each photo and cross-fades into the next.
 *
 * ```tsx
 * <InfiniteZoomFader images={[{ src: "/a.webp" }, { src: "/b.webp" }]} zoom="in">
 *   <h1>Heading</h1>
 * </InfiniteZoomFader>
 * ```
 */
export const InfiniteZoomFader: React.ForwardRefExoticComponent<
  InfiniteZoomFaderProps & React.RefAttributes<HTMLDivElement>
> = forwardRef<HTMLDivElement, InfiniteZoomFaderProps>(function InfiniteZoomFader(props, forwardedRef) {
  const {
    images,
    children,
    overlay,
    height = DEFAULT_HEIGHT,
    breakpoint = DEFAULT_BREAKPOINT,
    paused = false,
    pauseWhenHidden = true,
    reducedMotion = "user",
    startIndex = 0,
    priority = true,
    onChange,
    zoom,
    zoomMax,
    zoomScale,
    zoomTime,
    zoomTimingFunction,
    transitionTime,
    className,
    style,
    ...rest
  } = props;

  const { settings, warnings } = useMemo(
    () => normalizeSettings({ zoom, zoomMax, zoomScale, zoomTime, zoomTimingFunction, transitionTime }),
    [zoom, zoomMax, zoomScale, zoomTime, zoomTimingFunction, transitionTime],
  );

  const hasBothLists = !!images && !Array.isArray(images) && !!images.desktop?.length && !!images.mobile?.length;
  const narrowQuery = hasBothLists ? `(max-width: ${breakpoint}px)` : null;
  const narrow = useMediaQuery(narrowQuery);
  const list = useMemo(() => pickImages(images, narrow), [images, narrow]);
  const count = list.length;
  const listKey = useMemo(() => list.map((image) => image.src).join("\n"), [list]);
  // While hydrating, `narrow` is the server's guess (false) until React renders again with the real
  // answer. Effects that download or report a photo wait for that, so phones never fetch a desktop photo.
  const listSettled = (): boolean =>
    !narrowQuery || typeof window.matchMedia !== "function" || window.matchMedia(narrowQuery).matches === narrow;

  useEffect(() => {
    for (const warning of warnings) warnOnce(warning);
    if (!count) warnOnce("images is empty, so there is nothing to show.");
  }, [warnings, count]);

  const prefersLessMotion = useMediaQuery(reducedMotion === "user" ? "(prefers-reduced-motion: reduce)" : null);
  const still = reducedMotion === "always" || (reducedMotion === "user" && prefersLessMotion);
  const { from, to } = still ? { from: 1, to: 1 } : zoomRange(settings);
  const { zoomMs, fadeMs, holdMs } = timing(settings);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const setRoot = useCallback(
    (node: HTMLDivElement | null) => {
      rootRef.current = node;
      assignRef(forwardedRef, node);
    },
    [forwardedRef],
  );
  const pageVisible = usePageVisible(pauseWhenHidden);
  // null until the browser says; counted as on screen for pausing, but not for downloading ahead.
  const inView = useInView(rootRef, pauseWhenHidden);
  const halted = paused || (pauseWhenHidden && (!pageVisible || inView === false));

  // `n` counts slides shown so far; `oldest` is the earliest one still on screen (fading out).
  const [{ n, oldest }, setSlides] = useState({ n: 0, oldest: 0 });
  // Read once, like an input's defaultValue: changing it later would swap the photo on screen without a fade.
  const [start] = useState(() => (Number.isFinite(startIndex) ? Math.floor(startIndex) : 0));
  const wrap = (k: number, length: number): number => (length ? (((start + k) % length) + length) % length : 0);
  const indexOf = (k: number): number => wrap(k, count);

  // Before JavaScript runs, the browser picks the mobile list's first photo itself, from a <picture>.
  const narrowSource = useMemo(() => {
    if (!narrowQuery || Array.isArray(images)) return null;
    const mobile = images.mobile!;
    return { media: narrowQuery, image: mobile[wrap(0, mobile.length)]! };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `wrap` only reads `start`, which never changes
  }, [narrowQuery, images]);

  // Moving to the next slide waits for its photo, up to MAX_WAIT_MS.
  const pending = useRef<{ token: number; timer?: ReturnType<typeof setTimeout> }>({ token: 0 });
  const advance = useRef<() => void>(() => undefined);
  advance.current = () => {
    const token = ++pending.current.token;
    clearTimeout(pending.current.timer);
    const go = () => {
      if (token !== pending.current.token) return;
      // Whichever of the download and the time limit comes second must not advance again.
      pending.current.token++;
      clearTimeout(pending.current.timer);
      setSlides((s) => ({ n: s.n + 1, oldest: Math.max(s.oldest, s.n - 1) }));
    };
    const upcoming = list[indexOf(n + 1)];
    if (!upcoming) return go();
    pending.current.timer = setTimeout(go, MAX_WAIT_MS);
    void preload(upcoming).then(go);
  };
  const cancelAdvance = (): void => {
    pending.current.token++;
    clearTimeout(pending.current.timer);
  };
  useEffect(() => cancelAdvance, []);

  // Start downloading the next photo as soon as the current one is up and the slideshow is on screen.
  useEffect(() => {
    if (count > 1 && inView === true && listSettled()) void preload(list[indexOf(n + 1)]!);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- listKey stands for list
  }, [n, listKey, narrow, count, inView]);

  // The timer that moves to the next slide. Pausing keeps what was left of it. It starts again from
  // the beginning when the photo on screen or the zoom changes, since the zoom starts again then too.
  const currentIndex = indexOf(n);
  const currentImage = count ? list[currentIndex] : undefined;
  const timerKey = [n, currentImage?.src, from, to, zoomMs, fadeMs, settings.zoomTimingFunction].join("|");
  const lastTimerKey = useRef(timerKey);
  const remaining = useRef<number | null>(null);
  useEffect(() => {
    if (lastTimerKey.current !== timerKey) {
      lastTimerKey.current = timerKey;
      remaining.current = null;
    }
    if (halted || count < 2) return;
    const wait = remaining.current ?? holdMs;
    const started = Date.now();
    const id = setTimeout(() => {
      remaining.current = null;
      advance.current();
    }, wait);
    return () => {
      clearTimeout(id);
      // If the time was up and the next photo was still downloading, stop waiting for it: a pause
      // must not move on. Resuming finds no time left and tries again at once.
      cancelAdvance();
      remaining.current = Math.max(0, wait - (Date.now() - started));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- holdMs follows zoomMs and fadeMs in timerKey
  }, [timerKey, halted, count]);

  // Report each photo once as it starts to appear (StrictMode's second effect run included).
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const reportKey = currentImage ? `${n}|${currentIndex}|${currentImage.src}` : "";
  const lastReported = useRef("");
  useEffect(() => {
    if (!currentImage || reportKey === lastReported.current || !listSettled()) return;
    lastReported.current = reportKey;
    onChangeRef.current?.(currentIndex, currentImage);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reportKey stands for the photo
  }, [reportKey, narrow]);

  const onShown = useCallback((k: number) => {
    setSlides((s) => (k > s.oldest ? { ...s, oldest: k } : s));
  }, []);

  const slides: number[] = [];
  if (count) for (let k = Math.max(oldest, n - 2); k <= n; k++) slides.push(k);

  const overlayColor =
    overlay === false ? null : typeof overlay === "string" ? overlay : overlay || children != null ? DEFAULT_OVERLAY : null;

  const rootStyle: CSSProperties = {
    position: "relative",
    overflow: "hidden",
    isolation: "isolate",
    ...(height === null ? null : { height: typeof height === "number" ? `${height}px` : height }),
    ...style,
  };

  return (
    <div
      {...rest}
      ref={setRoot}
      className={className ? `izf ${className}` : "izf"}
      data-izf=""
      data-paused={halted ? "" : undefined}
      style={rootStyle}
    >
      {slides.map((k) => (
        <Slide
          key={k}
          image={list[indexOf(k)]!}
          from={from}
          to={to}
          zoomMs={zoomMs}
          fadeMs={fadeMs}
          easing={settings.zoomTimingFunction}
          fadeIn={k > 0}
          halted={halted}
          priority={k === 0 ? (priority ? "high" : "lazy") : "auto"}
          current={k === n}
          onShown={() => onShown(k)}
          narrowSource={k === 0 ? narrowSource : null}
        />
      ))}
      {overlayColor && (
        <div
          className="izf__overlay"
          aria-hidden
          style={{ position: "absolute", inset: 0, background: overlayColor, pointerEvents: "none" }}
        />
      )}
      {children != null && (
        <div className="izf__children" style={{ position: "absolute", inset: 0 }}>
          {children}
        </div>
      )}
    </div>
  );
});

InfiniteZoomFader.displayName = "InfiniteZoomFader";
