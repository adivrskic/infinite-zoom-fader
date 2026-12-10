/**
 * Settings, defaults and validation for infinite-zoom-fader, with no React or DOM.
 *
 * The component, the generated docs, the JSON schema, `llms.txt` and the MCP server all read from
 * this file, so a default or a limit is only ever written down once.
 */

export type ZoomDirection = "in" | "out" | "none";

export interface FaderImage {
  /** The image URL. */
  src: string;
  /** Describes the photo for screen readers. Leave empty when the photos are decorative. */
  alt?: string;
  /** Other sizes of the same photo, as in `<img srcset>`, so phones download a smaller file. */
  srcSet?: string;
  /** Which width the photo is shown at, as in `<img sizes>`. Defaults to "100vw". */
  sizes?: string;
  /** The point the zoom moves toward and the crop keeps in view, as a CSS position such as "center" or "30% 60%". */
  focus?: string;
}

/** One list for every screen, or separate lists for wide and narrow screens. */
export type FaderImages = FaderImage[] | { desktop?: FaderImage[]; mobile?: FaderImage[] };

export interface FaderSettings {
  zoom: ZoomDirection;
  zoomMax: number;
  zoomScale: number;
  zoomTime: number;
  zoomTimingFunction: string;
  transitionTime: number;
}

export const DEFAULT_SETTINGS: Readonly<FaderSettings> = Object.freeze({
  zoom: "out",
  zoomMax: 0.25,
  zoomScale: 0.5,
  zoomTime: 10,
  zoomTimingFunction: "linear",
  transitionTime: 1,
});

export const LIMITS: Readonly<{
  zoomTime: { min: number; max: number };
  transitionTime: { min: number };
  minHold: number;
}> = Object.freeze({
  zoomTime: { min: 1, max: 600 },
  transitionTime: { min: 0 },
  /** The shortest time a photo is on screen on its own before the next one starts fading in, in seconds. */
  minHold: 0.5,
});

export const DEFAULT_OVERLAY = "rgba(0, 0, 0, 0.35)";
export const DEFAULT_BREAKPOINT = 768;
export const DEFAULT_HEIGHT = "100svh";
export const SITE_URL = "https://infinite-zoom-fader.netlify.app/";

export const ZOOM_DIRECTIONS: readonly ZoomDirection[] = ["in", "out", "none"];
export const EASING_KEYWORDS: readonly string[] = [
  "linear",
  "ease",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "step-start",
  "step-end",
];

const NUMBER = String.raw`\s*-?(?:\d+\.?\d*|\.\d+)\s*`;
const CUBIC_BEZIER = new RegExp(`^cubic-bezier\\((${NUMBER}),(${NUMBER}),(${NUMBER}),(${NUMBER})\\)$`);
const STEPS = /^steps\(\s*\d+\s*(,\s*(jump-start|jump-end|jump-none|jump-both|start|end)\s*)?\)$/;
const LINEAR_FN = /^linear\(\s*[-\d.%\s,]+\)$/;

/** Whether `value` is a CSS easing the component can use. Checked without a browser, so it errs on the strict side. */
export function isTimingFunction(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const v = value.trim().toLowerCase();
  if (EASING_KEYWORDS.includes(v)) return true;
  if (STEPS.test(v) || LINEAR_FN.test(v)) return true;
  const bezier = CUBIC_BEZIER.exec(v);
  if (!bezier) return false;
  // The x values of a cubic-bezier must stay between 0 and 1.
  const x1 = Number(bezier[1]);
  const x2 = Number(bezier[3]);
  return x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1;
}

export interface NormalizedSettings {
  settings: FaderSettings;
  /** What was changed and why, in sentences that can be shown to a person as they are. */
  warnings: string[];
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const round = (value: number): number => Math.round(value * 1000) / 1000;

function toNumber(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/**
 * Turns whatever was passed in (props, URL parameters, a model's arguments) into settings the
 * component can always run with. Missing values take the default; out-of-range values are brought
 * into range, and each change is explained in `warnings`.
 */
export function normalizeSettings(input: Partial<Record<keyof FaderSettings, unknown>> = {}): NormalizedSettings {
  const warnings: string[] = [];
  const s: FaderSettings = { ...DEFAULT_SETTINGS };

  if (input.zoom !== undefined) {
    if (ZOOM_DIRECTIONS.includes(input.zoom as ZoomDirection)) s.zoom = input.zoom as ZoomDirection;
    else warnings.push(`zoom must be "in", "out" or "none", so "${String(input.zoom).slice(0, 20)}" was replaced with "${DEFAULT_SETTINGS.zoom}".`);
  }

  for (const key of ["zoomMax", "zoomScale"] as const) {
    if (input[key] === undefined) continue;
    const n = toNumber(input[key]);
    if (n === undefined) {
      warnings.push(`${key} must be a number between 0 and 1, so the default of ${DEFAULT_SETTINGS[key]} was used.`);
    } else {
      s[key] = round(clamp(n, 0, 1));
      if (s[key] !== round(n)) warnings.push(`${key} must be between 0 and 1, so ${n} became ${s[key]}.`);
    }
  }

  if (input.zoomTime !== undefined) {
    const n = toNumber(input.zoomTime);
    const { min, max } = LIMITS.zoomTime;
    if (n === undefined) {
      warnings.push(`zoomTime must be a number of seconds, so the default of ${DEFAULT_SETTINGS.zoomTime} was used.`);
    } else {
      s.zoomTime = round(clamp(n, min, max));
      if (s.zoomTime !== round(n)) warnings.push(`zoomTime must be between ${min} and ${max} seconds, so ${n} became ${s.zoomTime}.`);
    }
  }

  if (input.transitionTime !== undefined) {
    const n = toNumber(input.transitionTime);
    if (n === undefined) {
      warnings.push(`transitionTime must be a number of seconds, so the default of ${DEFAULT_SETTINGS.transitionTime} was used.`);
    } else {
      s.transitionTime = round(Math.max(LIMITS.transitionTime.min, n));
      if (s.transitionTime !== round(n)) warnings.push(`transitionTime can't be negative, so ${n} became 0.`);
    }
  }

  // Each photo needs some time on screen on its own, or the slideshow would race.
  const longestFade = round(s.zoomTime - LIMITS.minHold);
  if (s.transitionTime > longestFade) {
    warnings.push(
      `transitionTime must be at least ${LIMITS.minHold} s shorter than zoomTime (${s.zoomTime} s), so ${s.transitionTime} became ${longestFade}.`,
    );
    s.transitionTime = longestFade;
  }

  if (input.zoomTimingFunction !== undefined) {
    if (isTimingFunction(input.zoomTimingFunction)) s.zoomTimingFunction = input.zoomTimingFunction.trim();
    else
      warnings.push(
        `zoomTimingFunction must be a CSS easing such as "ease-in-out" or "cubic-bezier(0.4, 0, 0.2, 1)", so "${String(input.zoomTimingFunction).slice(0, 40)}" was replaced with "${DEFAULT_SETTINGS.zoomTimingFunction}".`,
      );
  }

  return { settings: s, warnings };
}

/** The scale a photo starts at and the scale it ends at. */
export function zoomRange(settings: Pick<FaderSettings, "zoom" | "zoomMax" | "zoomScale">): { from: number; to: number } {
  const { zoom, zoomMax: max, zoomScale: scale } = settings;
  if (zoom === "in") return { from: 1, to: round(1 + max * scale) };
  if (zoom === "out") return { from: round(1 + max), to: round(1 + max - max * scale) };
  return { from: 1, to: 1 };
}

export interface Timing {
  /** How long a photo zooms, in milliseconds. */
  zoomMs: number;
  /** How long a cross-fade lasts, in milliseconds. */
  fadeMs: number;
  /** The time from one photo starting to fade in to the next one starting, in milliseconds. */
  holdMs: number;
}

export function timing(settings: Pick<FaderSettings, "zoomTime" | "transitionTime">): Timing {
  const zoomMs = settings.zoomTime * 1000;
  const fadeMs = settings.transitionTime * 1000;
  return { zoomMs, fadeMs, holdMs: Math.max(LIMITS.minHold * 1000, zoomMs - fadeMs) };
}

/** The list of photos the component shows at a given screen size. A missing list falls back to the other. */
export function pickImages(images: FaderImages | null | undefined, narrow: boolean): FaderImage[] {
  if (!images) return [];
  if (Array.isArray(images)) return images;
  const desktop = images.desktop ?? [];
  const mobile = images.mobile ?? [];
  if (narrow) return mobile.length ? mobile : desktop;
  return desktop.length ? desktop : mobile;
}

const seconds = (s: number): string => {
  if (s < 60) return `${round(s)} s`;
  const m = Math.floor(s / 60);
  const rest = round(s - m * 60);
  return rest ? `${m} min ${rest} s` : `${m} min`;
};

const percent = (n: number): string => `${round(n * 100)}%`;

/** A plain description of what the settings do, for people and for assistants. */
export function describeSettings(settings: FaderSettings, photoCount?: number): string {
  const { from, to } = zoomRange(settings);
  const { holdMs } = timing(settings);
  const hold = holdMs / 1000;
  const parts: string[] = [];
  if (settings.zoom === "none") parts.push("Photos stay still and only cross-fade.");
  else
    parts.push(
      `Each photo zooms ${settings.zoom} from ${percent(from)} to ${percent(to)} of its size over ${seconds(settings.zoomTime)}, with ${settings.zoomTimingFunction} easing.`,
    );
  parts.push(
    settings.transitionTime > 0
      ? `It fades into the next photo over ${seconds(settings.transitionTime)}, so a new photo starts every ${seconds(hold)}.`
      : `The next photo replaces it with no fade, every ${seconds(hold)}.`,
  );
  if (photoCount && photoCount > 1) parts.push(`With ${photoCount} photos the whole loop takes ${seconds(hold * photoCount)}.`);
  if (photoCount === 1) parts.push("With one photo it zooms once and then stays.");
  return parts.join(" ");
}
