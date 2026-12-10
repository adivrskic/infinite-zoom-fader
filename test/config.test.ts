import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  describeSettings,
  isTimingFunction,
  normalizeSettings,
  pickImages,
  timing,
  zoomRange,
} from "../src/config";

describe("normalizeSettings", () => {
  it("uses the defaults when nothing is passed", () => {
    expect(normalizeSettings()).toEqual({ settings: DEFAULT_SETTINGS, warnings: [] });
  });

  it("brings numbers into range and explains each change", () => {
    const { settings, warnings } = normalizeSettings({ zoomMax: 3, zoomScale: -1, zoomTime: 0 });
    expect(settings.zoomMax).toBe(1);
    expect(settings.zoomScale).toBe(0);
    expect(settings.zoomTime).toBe(1);
    // A 1 s photo leaves room for at most a 0.5 s fade.
    expect(settings.transitionTime).toBe(0.5);
    expect(warnings).toHaveLength(4);
  });

  it("reads numbers written as text, as URL parameters are", () => {
    expect(normalizeSettings({ zoomTime: "6", zoomMax: "0.4" }).settings).toMatchObject({ zoomTime: 6, zoomMax: 0.4 });
  });

  it("falls back to the default for values that are not numbers", () => {
    const { settings, warnings } = normalizeSettings({ zoomTime: "", transitionTime: Number.NaN });
    expect(settings.zoomTime).toBe(10);
    expect(settings.transitionTime).toBe(1);
    expect(warnings).toHaveLength(2);
  });

  it("keeps a fade shorter than the time on screen, so the slideshow can't race", () => {
    const { settings, warnings } = normalizeSettings({ zoomTime: 2, transitionTime: 5 });
    expect(settings.transitionTime).toBe(1.5);
    expect(timing(settings).holdMs).toBe(500);
    expect(warnings[0]).toMatch(/transitionTime/);
  });

  it("refuses an unknown zoom direction and a broken easing", () => {
    const { settings, warnings } = normalizeSettings({ zoom: "sideways", zoomTimingFunction: "bouncy" });
    expect(settings.zoom).toBe("out");
    expect(settings.zoomTimingFunction).toBe("linear");
    expect(warnings).toHaveLength(2);
  });
});

describe("isTimingFunction", () => {
  it.each(["linear", "ease-in-out", "cubic-bezier(0.4, 0, 0.2, 1)", "cubic-bezier(.17,.67,.83,.67)", "steps(4, end)", "linear(0, 0.25 75%, 1)"])(
    "accepts %s",
    (value) => expect(isTimingFunction(value)).toBe(true),
  );
  it.each(["", "fast", "cubic-bezier(2, 0, 0, 1)", "cubic-bezier(0, 0, 1)", "url(x)", 5])("refuses %s", (value) =>
    expect(isTimingFunction(value)).toBe(false),
  );
});

describe("zoomRange", () => {
  it("matches version 3's scale for zoom out and zoom in", () => {
    expect(zoomRange({ zoom: "out", zoomMax: 0.25, zoomScale: 0.5 })).toEqual({ from: 1.25, to: 1.125 });
    expect(zoomRange({ zoom: "in", zoomMax: 0.25, zoomScale: 0.5 })).toEqual({ from: 1, to: 1.125 });
    expect(zoomRange({ zoom: "none", zoomMax: 0.25, zoomScale: 0.5 })).toEqual({ from: 1, to: 1 });
  });
});

describe("pickImages", () => {
  const a = [{ src: "a.jpg" }];
  const b = [{ src: "b.jpg" }];
  it("uses one list everywhere", () => {
    expect(pickImages(a, true)).toBe(a);
  });
  it("picks the list for the screen and falls back to the other", () => {
    expect(pickImages({ desktop: a, mobile: b }, true)).toBe(b);
    expect(pickImages({ desktop: a, mobile: b }, false)).toBe(a);
    expect(pickImages({ desktop: a }, true)).toBe(a);
    expect(pickImages({ mobile: b }, false)).toBe(b);
    expect(pickImages(undefined, false)).toEqual([]);
  });
});

describe("describeSettings", () => {
  it("explains the defaults in plain words", () => {
    expect(describeSettings(DEFAULT_SETTINGS, 10)).toBe(
      "Each photo zooms out from 125% to 112.5% of its size over 10 s, with linear easing. It fades into the next photo over 1 s, so a new photo starts every 9 s. With 10 photos the whole loop takes 1 min 30 s.",
    );
  });
});
