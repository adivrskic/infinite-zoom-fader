import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom never downloads images, so decoding succeeds at once.
HTMLImageElement.prototype.decode = () => Promise.resolve();

/** Makes matchMedia report `matches` for queries that pass `test`. */
export function mockMatchMedia(test: (query: string) => boolean = () => false): void {
  window.matchMedia = vi.fn((query: string) => ({
    matches: test(query),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

mockMatchMedia();

afterEach(() => {
  cleanup();
  mockMatchMedia();
  vi.useRealTimers();
});
