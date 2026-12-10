import { act, cleanup, render } from "@testing-library/react";
import { createRef, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InfiniteZoomFader } from "../src";
import { mockMatchMedia } from "./setup";

const photos = (n: number, prefix = "p") => Array.from({ length: n }, (_, i) => ({ src: `/${prefix}${i}.jpg`, alt: `${prefix} ${i}` }));
const shown = (container: HTMLElement) => Array.from(container.querySelectorAll("img")).map((img) => img.getAttribute("src"));

/** Lets timers run and the image preload promise settle. */
async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("InfiniteZoomFader", () => {
  it("shows the first photo at once, with high fetch priority", () => {
    const { container } = render(<InfiniteZoomFader images={photos(3)} />);
    const img = container.querySelector("img")!;
    expect(shown(container)).toEqual(["/p0.jpg"]);
    expect(img.getAttribute("fetchpriority")).toBe("high");
    expect(img.style.transform).toBe("scale(1.25)");
    expect(img.alt).toBe("p 0");
  });

  it("loads the first photo lazily when priority is off", () => {
    const { container } = render(<InfiniteZoomFader images={photos(3)} priority={false} />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.hasAttribute("fetchpriority")).toBe(false);
  });

  it("moves to the next photo after zoomTime minus transitionTime, using defaults on React 19", async () => {
    vi.useFakeTimers();
    const { container } = render(<InfiniteZoomFader images={photos(3)} />);
    await wait(8999);
    expect(shown(container)).toEqual(["/p0.jpg"]);
    await wait(1);
    expect(shown(container)).toEqual(["/p1.jpg"]);
    await wait(9000);
    await wait(9000);
    expect(shown(container)).toEqual(["/p0.jpg"]);
  });

  it("keeps the outgoing photo while the next one fades in", async () => {
    vi.useFakeTimers();
    const animate = vi.fn(() => fakeAnimation());
    HTMLElement.prototype.animate = animate as unknown as HTMLElement["animate"];
    try {
      const { container } = render(<InfiniteZoomFader images={photos(3)} zoomTime={4} transitionTime={1} />);
      await wait(3000);
      expect(shown(container)).toEqual(["/p0.jpg", "/p1.jpg"]);
      expect(container.querySelector('[data-izf-slide="previous"]')?.getAttribute("aria-hidden")).toBe("true");
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    }
  });

  it("does not move while paused and keeps the time that was left", async () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<InfiniteZoomFader images={photos(3)} />);
    await wait(5000);
    rerender(<InfiniteZoomFader images={photos(3)} paused />);
    await wait(60_000);
    expect(shown(container)).toEqual(["/p0.jpg"]);
    expect(container.firstElementChild?.hasAttribute("data-paused")).toBe(true);
    rerender(<InfiniteZoomFader images={photos(3)} />);
    await wait(3999);
    expect(shown(container)).toEqual(["/p0.jpg"]);
    await wait(1);
    expect(shown(container)).toEqual(["/p1.jpg"]);
  });

  it("stays on the mobile list's photos without running past its end", async () => {
    vi.useFakeTimers();
    mockMatchMedia((q) => q.includes("max-width: 768px"));
    const { container } = render(<InfiniteZoomFader images={{ desktop: photos(10, "d"), mobile: photos(2, "m") }} zoomTime={2} transitionTime={0} />);
    const seen = new Set<string | null>();
    for (let i = 0; i < 6; i++) {
      shown(container).forEach((s) => seen.add(s));
      await wait(2000);
    }
    expect([...seen].sort()).toEqual(["/m0.jpg", "/m1.jpg"]);
  });

  it("uses the desktop list on a narrow screen when there is no mobile list", () => {
    mockMatchMedia(() => true);
    const { container } = render(<InfiniteZoomFader images={{ desktop: photos(2, "d") }} />);
    expect(shown(container)).toEqual(["/d0.jpg"]);
  });

  it("never runs faster than every half second, whatever the settings", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { container } = render(<InfiniteZoomFader images={photos(3)} zoomTime={1} transitionTime={9} />);
    await wait(499);
    expect(shown(container)).toEqual(["/p0.jpg"]);
    await wait(1);
    expect(shown(container)).toEqual(["/p1.jpg"]);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/transitionTime/));
  });

  it("zooms once and stays when there is only one photo", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { container } = render(<InfiniteZoomFader images={photos(1)} onChange={onChange} />);
    await wait(60_000);
    expect(shown(container)).toEqual(["/p0.jpg"]);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("reports each new photo to onChange", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<InfiniteZoomFader images={photos(3)} startIndex={2} onChange={onChange} zoomTime={2} transitionTime={1} />);
    await wait(1000);
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([2, 0]);
  });

  it("puts children above an overlay, and lets the overlay be changed or removed", () => {
    const { container, rerender } = render(
      <InfiniteZoomFader images={photos(2)}>
        <h1>Hello</h1>
      </InfiniteZoomFader>,
    );
    expect(container.querySelector(".izf__overlay")).toHaveProperty("style.background", "rgba(0, 0, 0, 0.35)");
    expect(container.querySelector(".izf__children h1")?.textContent).toBe("Hello");
    rerender(
      <InfiniteZoomFader images={photos(2)} overlay={false}>
        <h1>Hello</h1>
      </InfiniteZoomFader>,
    );
    expect(container.querySelector(".izf__overlay")).toBeNull();
    rerender(<InfiniteZoomFader images={photos(2)} overlay="rgb(10, 20, 30)" />);
    expect(container.querySelector(".izf__overlay")).toHaveProperty("style.background", "rgb(10, 20, 30)");
  });

  it("passes attributes, a class and a ref to the outer element and sizes it", () => {
    const ref = createRef<HTMLDivElement>();
    const { container, rerender } = render(<InfiniteZoomFader ref={ref} images={photos(2)} id="hero" className="x" aria-label="Photos" height={400} />);
    const root = container.firstElementChild as HTMLDivElement;
    expect(ref.current).toBe(root);
    expect(root.id).toBe("hero");
    expect(root.className).toBe("izf x");
    expect(root.getAttribute("aria-label")).toBe("Photos");
    expect(root.style.height).toBe("400px");
    rerender(<InfiniteZoomFader images={photos(2)} height={null} />);
    expect((container.firstElementChild as HTMLDivElement).style.height).toBe("");
  });

  it("zooms with the Web Animations API, and drops the zoom for reduced motion", () => {
    const animate = vi.fn(() => fakeAnimation());
    HTMLElement.prototype.animate = animate as unknown as HTMLElement["animate"];
    try {
      render(<InfiniteZoomFader images={photos(2)} zoom="in" zoomTimingFunction="ease-in" />);
      expect(animate).toHaveBeenCalledWith({ transform: ["scale(1)", "scale(1.125)"] }, expect.objectContaining({ duration: 10_000, easing: "ease-in" }));
      cleanup();
      animate.mockClear();
      render(<InfiniteZoomFader images={photos(2)} reducedMotion="always" />);
      expect(animate).not.toHaveBeenCalled();
      animate.mockClear();
      mockMatchMedia((q) => q.includes("prefers-reduced-motion"));
      render(<InfiniteZoomFader images={photos(2)} />);
      expect(animate).not.toHaveBeenCalled();
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    }
  });

  it("pauses and resumes its animations with the paused prop", () => {
    const animation = fakeAnimation();
    HTMLElement.prototype.animate = vi.fn(() => animation) as unknown as HTMLElement["animate"];
    HTMLElement.prototype.getAnimations = vi.fn(() => [animation]) as unknown as HTMLElement["getAnimations"];
    try {
      const { rerender } = render(<InfiniteZoomFader images={photos(2)} />);
      rerender(<InfiniteZoomFader images={photos(2)} paused />);
      expect(animation.pause).toHaveBeenCalled();
      rerender(<InfiniteZoomFader images={photos(2)} />);
      expect(animation.play).toHaveBeenCalled();
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
      delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
    }
  });

  it("renders on the server with the first desktop photo visible", () => {
    const html = renderToString(
      <InfiniteZoomFader images={{ desktop: photos(2, "d"), mobile: photos(2, "m") }}>
        <h1>Server</h1>
      </InfiniteZoomFader>,
    );
    expect(html).toContain('src="/d0.jpg"');
    expect(html).not.toContain("/d1.jpg");
    // Phones pick the mobile photo from the HTML alone.
    expect(html).toMatch(/<picture><source media="\(max-width: 768px\)" srcSet="\/m0.jpg"\/><img/);
    expect(html).toContain("<h1>Server</h1>");
  });

  it("renders nothing but the box and children when there are no photos", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { container } = render(
      <InfiniteZoomFader images={[]}>
        <p>Text</p>
      </InfiniteZoomFader>,
    );
    expect(container.querySelectorAll("img")).toHaveLength(0);
    expect(container.textContent).toBe("Text");
  });
});

describe("InfiniteZoomFader timing", () => {
  // Photos are cached for the whole module, so each test here uses names no other test loads.
  const decode = HTMLImageElement.prototype.decode;
  const current = (container: HTMLElement) => container.querySelector('[data-izf-slide="current"]')?.getAttribute("src");
  const zoomsIn = (animate: ReturnType<typeof vi.fn>) =>
    (animate.mock.calls as unknown[][]).filter((call) => "transform" in (call[0] as object)).length;

  afterEach(() => {
    HTMLImageElement.prototype.decode = decode;
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  });

  it("stays put when paused while the next photo is still downloading, then moves on when resumed", async () => {
    vi.useFakeTimers();
    HTMLImageElement.prototype.decode = () => new Promise<void>((resolve) => setTimeout(resolve, 12_000));
    const onChange = vi.fn();
    const images = photos(3, "slow");
    const { container, rerender } = render(<InfiniteZoomFader images={images} onChange={onChange} />);
    await wait(9_500); // The time is up at 9 s, and the photo arrives at 21 s.
    rerender(<InfiniteZoomFader images={images} onChange={onChange} paused />);
    await wait(20_000);
    expect(current(container)).toBe("/slow0.jpg");
    rerender(<InfiniteZoomFader images={images} onChange={onChange} />);
    await wait(1);
    expect(current(container)).toBe("/slow1.jpg");
    await wait(8_998);
    expect(current(container)).toBe("/slow1.jpg");
    expect(onChange.mock.calls.map((call) => call[0])).toEqual([0, 1]);
  });

  it("starts the zoom and the timer again together when a setting changes", async () => {
    vi.useFakeTimers();
    const animate = vi.fn(() => fakeAnimation());
    HTMLElement.prototype.animate = animate as unknown as HTMLElement["animate"];
    const images = photos(3, "set");
    const { container, rerender } = render(<InfiniteZoomFader images={images} transitionTime={1} />);
    await wait(8_000);
    rerender(<InfiniteZoomFader images={images} transitionTime={2} />);
    expect(zoomsIn(animate)).toBe(2);
    await wait(7_999);
    expect(current(container)).toBe("/set0.jpg");
    rerender(<InfiniteZoomFader images={images} transitionTime={2} zoom="in" />);
    expect(zoomsIn(animate)).toBe(3);
    await wait(7_999);
    expect(current(container)).toBe("/set0.jpg");
    await wait(1);
    expect(current(container)).toBe("/set1.jpg");
  });

  it("starts the zoom and the timer again together when the screen crosses the breakpoint", async () => {
    vi.useFakeTimers();
    let narrow = false;
    const listeners = new Set<() => void>();
    window.matchMedia = ((query: string) => ({
      get matches() {
        return query.includes("max-width") && narrow;
      },
      media: query,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    })) as unknown as typeof window.matchMedia;
    const animate = vi.fn(() => fakeAnimation());
    HTMLElement.prototype.animate = animate as unknown as HTMLElement["animate"];
    const { container } = render(<InfiniteZoomFader images={{ desktop: photos(3, "bd"), mobile: photos(3, "bm") }} />);
    await wait(8_000);
    act(() => {
      narrow = true;
      for (const listener of listeners) listener();
    });
    expect(current(container)).toBe("/bm0.jpg");
    expect(zoomsIn(animate)).toBe(2);
    await wait(8_999);
    expect(current(container)).toBe("/bm0.jpg");
    await wait(1);
    expect(current(container)).toBe("/bm1.jpg");
  });

  it("doesn't download the next photo before it knows the slideshow is on screen", async () => {
    const decoded: string[] = [];
    HTMLImageElement.prototype.decode = function (this: HTMLImageElement) {
      decoded.push(new URL(this.src).pathname);
      return Promise.resolve();
    };
    let report: (visible: boolean) => void = () => undefined;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          report = (visible) => callback([{ isIntersecting: visible } as IntersectionObserverEntry], this as never);
        }
        observe() {}
        disconnect() {}
      },
    );
    try {
      const { container } = render(<InfiniteZoomFader images={photos(3, "off")} priority={false} />);
      expect(decoded).toEqual([]);
      act(() => report(false));
      expect(container.firstElementChild!.hasAttribute("data-paused")).toBe(true);
      expect(decoded).toEqual([]);
      act(() => report(true));
      expect(decoded).toEqual(["/off1.jpg"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("hydrates on a phone without downloading or reporting a desktop photo", async () => {
    const decoded: string[] = [];
    HTMLImageElement.prototype.decode = function (this: HTMLImageElement) {
      decoded.push(new URL(this.src).pathname);
      return Promise.resolve();
    };
    const images = { desktop: photos(3, "hd"), mobile: photos(3, "hm") };
    const onChange = vi.fn();
    const host = document.createElement("div");
    // React 18 warns about layout effects in renderToString when there is a window, as jsdom has.
    // A real server has none, so the component uses useEffect there.
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    host.innerHTML = renderToString(<InfiniteZoomFader images={images} onChange={onChange} />);
    quiet.mockRestore();
    const errors = vi.spyOn(console, "error");
    document.body.appendChild(host);
    mockMatchMedia((query) => query.includes("max-width: 768px"));
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(host, <InfiniteZoomFader images={images} onChange={onChange} />);
    });
    await act(async () => {});
    act(() => root.unmount());
    host.remove();
    expect(errors).not.toHaveBeenCalled();
    expect(decoded).toEqual(["/hm1.jpg"]);
    expect(onChange.mock.calls.map((call) => call[1].src)).toEqual(["/hm0.jpg"]);
  });

  it("reads startIndex once, so passing back what onChange reported changes nothing", async () => {
    vi.useFakeTimers();
    const images = photos(4);
    const onChange = vi.fn();
    const { container, rerender } = render(<InfiniteZoomFader images={images} startIndex={0} onChange={onChange} />);
    await wait(9_000);
    rerender(<InfiniteZoomFader images={images} startIndex={1} onChange={onChange} />);
    expect(current(container)).toBe("/p1.jpg");
    expect(onChange.mock.calls.map((call) => call[0])).toEqual([0, 1]);
  });

  it("reports each photo once under StrictMode", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(
      <StrictMode>
        <InfiniteZoomFader images={photos(3)} onChange={onChange} />
      </StrictMode>,
    );
    await wait(9_000);
    expect(onChange.mock.calls.map((call) => call[0])).toEqual([0, 1]);
  });
});

function fakeAnimation() {
  const animation = {
    playState: "running" as AnimationPlayState,
    finished: new Promise<void>(() => undefined),
    pause: vi.fn(() => {
      animation.playState = "paused";
    }),
    play: vi.fn(() => {
      animation.playState = "running";
    }),
    cancel: vi.fn(),
  };
  return animation;
}
