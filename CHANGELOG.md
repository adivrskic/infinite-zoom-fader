# Changelog

## 4.0.0

A rewrite that keeps the same props and the same look, fixes the bugs below and adds what a background slideshow needs today.

### Fixed

- Every setting was ignored on React 19, which dropped `defaultProps`, so the slideshow ran with `undefined` timings.
- Switching between the desktop and mobile lists kept counting with the other list's length, so the slideshow could show nothing until it wrapped around.
- `transitionTime` didn't set the fade, which always took 0.67 s.
- A `transitionTime` equal to or longer than `zoomTime` made the slideshow switch photos as fast as the browser allowed. Every photo now stays at least half a second.
- The next photo could fade in before it had downloaded. It is now downloaded and decoded first, waiting at most 8 seconds.
- Hooks were called after an early return, which breaks React's rules of hooks.
- Rendering on the server crashed, because the component read `window` while rendering.
- A timer kept running after the component unmounted.
- Class names included the text `false` and a stray `}`.
- The `zoomMax` check tested `zoomScale`, and a `cubic-bezier()` easing always failed its check.
- On a narrow screen with no mobile list, nothing was shown. It now falls back to the desktop list, and the other way round.
- All props were required in the TypeScript types, `children` included.
- The package required webpack as a peer dependency.

### Added

- `zoom="none"` for cross-fades without a zoom.
- `paused`, to build a pause button, and `pauseWhenHidden` (on by default), which pauses while the component is off screen or the tab is hidden.
- `reducedMotion`, which by default drops the zoom for people who ask their system for less motion.
- `overlay`, `height`, `breakpoint`, `startIndex`, `priority` and `onChange`, plus `className`, `style`, `ref` and any other `<div>` attribute.
- `images` can be one list for every screen.
- Each image can have `srcSet`, `sizes` and a `focus` point that the zoom moves toward.
- The first photo is visible in the server's HTML and loads with high priority. With separate desktop and mobile lists it is a `<picture>`, so phones get the mobile photo before any JavaScript runs.
- The next photo is only downloaded once the slideshow is on screen.
- An MCP server (`npx infinite-zoom-fader`, or hosted at `https://infinite-zoom-fader.netlify.app/mcp`), `llms.txt`, a JSON Schema of the props, and the `infinite-zoom-fader/config` helpers.

### Changed

- The zoom and fades run with the Web Animations API, and only the current and outgoing photos are in the page.
- No stylesheet is injected. The `.izf__image--active`, `.izf__image--zoom-in` and `.izf__image--zoom-out` classes are gone; target `[data-izf-slide]` instead.
- The default height is `100svh` instead of `100vh`, which fits mobile browsers' toolbars.
- The overlay is a layer of its own, and children no longer fade in when the page loads.
- The package ships ES modules and CommonJS with types for both, and has no dependencies (`prop-types` is gone).
- Node 20.19 or later is needed to run the MCP server. The component itself runs in any modern browser.
