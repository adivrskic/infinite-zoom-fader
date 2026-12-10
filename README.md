# Infinite Zoom Fader

[![npm](https://img.shields.io/npm/v/infinite-zoom-fader)](https://www.npmjs.com/package/infinite-zoom-fader)
[![license](https://img.shields.io/npm/l/infinite-zoom-fader)](./LICENSE)

A React component that slowly zooms and cross-fades a set of photos, the effect often called Ken Burns. Use it for a full-screen background, a hero section or a banner. It works with React 18 and 19, renders on the server, respects reduced motion and has no dependencies.

[Try it in the playground](https://infinite-zoom-fader.netlify.app/)

## Install

```sh
npm i infinite-zoom-fader
```

There is no stylesheet to import.

## Usage

```tsx
import { InfiniteZoomFader, type FaderImage } from "infinite-zoom-fader";

const images: FaderImage[] = [
  { src: "/photos/coast.webp", alt: "" },
  { src: "/photos/forest.webp", alt: "" },
  { src: "/photos/city.webp", alt: "", focus: "50% 30%" },
];

export function Hero() {
  return (
    <InfiniteZoomFader images={images} zoom="in" zoomTime={8}>
      <div className="hero">
        <h1>Your heading</h1>
        <a href="/start">Get started</a>
      </div>
    </InfiniteZoomFader>
  );
}
```

By default it fills the screen (`100svh`), each photo zooms out over 10 seconds and then fades into the next over 1 second. Content you pass as children fills the component and sits above a light dark overlay, so text stays readable.

The [playground](https://infinite-zoom-fader.netlify.app/#playground) lets you try every setting on sample photos or your own, and copies the code for you.

### Different photos for phones

Pass `{ desktop, mobile }` to show portrait crops on narrow screens. If one of the lists is missing, the other is used everywhere.

```tsx
<InfiniteZoomFader images={{ desktop: wideImages, mobile: tallImages }} breakpoint={768} />
```

### A pause button

Moving content that starts on its own and lasts more than five seconds should have a way to pause it ([WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)).

```tsx
const [paused, setPaused] = useState(false);

<InfiniteZoomFader images={images} paused={paused}>
  <button type="button" onClick={() => setPaused(!paused)}>
    {paused ? "Play slideshow" : "Pause slideshow"}
  </button>
</InfiniteZoomFader>;
```

## Props

<!-- props:start -->

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `images` | `FaderImage[] \| { desktop?: FaderImage[]; mobile?: FaderImage[] }` | required | The photos to show, in order. Pass one list for every screen, or separate desktop and mobile lists; if one of the two is missing, the other is used. |
| `zoom` | `"in" \| "out" \| "none"` | `"out"` | Whether each photo slowly zooms in, zooms out, or stays still and only cross-fades ("none"). |
| `zoomMax` | `number` | `0.25` | How far above its normal size a photo can be scaled, from 0 to 1. 0.25 means up to 125%. |
| `zoomScale` | `number` | `0.5` | How much of that range each photo travels while it is on screen, from 0 to 1. 0.5 travels half of it. |
| `zoomTime` | `number` | `10` | How many seconds each photo is on screen, including its fades, from 1 to 600. |
| `zoomTimingFunction` | `string` | `"linear"` | The CSS easing for the zoom: linear, ease, ease-in, ease-out, ease-in-out, cubic-bezier(...), steps(...) or linear(...). |
| `transitionTime` | `number` | `1` | How many seconds one photo takes to cross-fade into the next. It is kept at least 0.5 s shorter than zoomTime. |
| `children` | `ReactNode` |  | Content to place over the photos, such as a heading and a button. It fills the component and sits above the overlay. |
| `overlay` | `boolean \| string` | `true when there are children` | A color laid over the photos so text on top stays readable. true uses rgba(0, 0, 0, 0.35), a string sets any CSS color, and false removes it. |
| `height` | `string \| number \| null` | `"100svh"` | The component's height. A number is read as pixels. Pass null to size it with your own CSS instead. |
| `breakpoint` | `number` | `768` | The widest viewport, in pixels, that uses the mobile list. |
| `paused` | `boolean` | `false` | Freezes the zoom and the timer where they are. Use it to build a pause button. |
| `pauseWhenHidden` | `boolean` | `true` | Pauses while the component is scrolled out of view or the browser tab is in the background, which saves battery. |
| `reducedMotion` | `"user" \| "always" \| "never"` | `"user"` | With "user", people who have asked their system for less motion see the cross-fades without the zoom. "always" never zooms, and "never" ignores the setting. |
| `startIndex` | `number` | `0` | Which photo to show first, counting from 0. It is read once, when the slideshow mounts; give the component a new `key` to start again from another photo. |
| `priority` | `boolean` | `true` | Loads the first photo at high priority, which suits a slideshow at the top of the page. Set it to false for one further down, so its first photo loads lazily. |
| `onChange` | `(index: number, image: FaderImage) => void` |  | Called each time a new photo starts to appear. |
| `className, style, ...` | `HTMLAttributes<HTMLDivElement>` |  | Any other attribute is passed to the outer <div>, so you can add a class, an id or an aria-label. |

<!-- props:end -->

## Images

Each image is an object with these fields:

<!-- image-fields:start -->

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `src` | `string` | required | The image URL. |
| `alt` | `string` | `""` | Describes the photo for screen readers. Leave it empty when the photos are only decoration. |
| `srcSet` | `string` |  | Other sizes of the same photo, as in <img srcset>, so phones download a smaller file. |
| `sizes` | `string` | `"100vw"` | The width the photo is shown at, as in <img sizes>. |
| `focus` | `string` | `"center"` | The point the zoom moves toward and the crop keeps in view, as a CSS position such as "center" or "30% 60%". |

<!-- image-fields:end -->

## Accessibility

- People who ask their system for reduced motion see the cross-fades without the zoom. Set `reducedMotion="never"` to turn this off, or `"always"` to never zoom.
- Give each photo an `alt` when it carries meaning. When the photos are only a background, leave `alt` empty so screen readers skip them. The photo that is fading out is hidden from screen readers.
- Add a pause button with the `paused` prop, as above.

## Next.js and server rendering

The component is marked `"use client"`, so you can use it from a Next.js server component without a wrapper. On the server it renders the first photo already visible, which helps Largest Contentful Paint. With separate desktop and mobile lists, the first photo is a `<picture>`, so phones download the mobile photo straight from the HTML, before any JavaScript runs.

## Performance

- Only the photo on screen and the one fading out are in the page. The next photo is downloaded and decoded before it starts to fade in, so a slow connection shows a longer pause instead of a half-loaded image.
- The zoom and fades run on the compositor through the Web Animations API, and the slideshow pauses while it is scrolled out of view or the tab is in the background (`pauseWhenHidden`).
- The first photo is loaded with high priority. Add `<link rel="preload" as="image">` for it in your page's head if it is your largest image.
- Give each photo a `srcSet` so phones download a smaller file, and compress them: a full-screen WebP or AVIF can usually be 200 to 400 KB.

## Styling

Add a `className` or `style`, or target these hooks in your CSS:

| Selector | What it is |
| --- | --- |
| `.izf`, `[data-izf]` | The outer box, which has `data-paused` while paused. |
| `.izf__image` | Each photo. `[data-izf-slide="current"]` is the newest one. |
| `.izf__overlay` | The color over the photos. |
| `.izf__children` | The box that holds your content. |

## For AI assistants

This package includes a [Model Context Protocol](https://modelcontextprotocol.io) server, so assistants such as Claude, ChatGPT, Cursor and VS Code can read these docs and write correct code with the component. Its three tools (`describe_component`, `generate_snippet` and `check_settings`) only read documentation and write code. They change nothing and send nothing anywhere.

Use the hosted server, with nothing to install:

```sh
claude mcp add --transport http infinite-zoom-fader https://infinite-zoom-fader.netlify.app/mcp
```

Or run it locally over stdio:

```json
{
  "mcpServers": {
    "infinite-zoom-fader": { "command": "npx", "args": ["-y", "infinite-zoom-fader"] }
  }
}
```

The package also ships:

- [`llms.txt`](./llms.txt), the whole documentation as one Markdown file, also at `https://infinite-zoom-fader.netlify.app/llms.txt`.
- `infinite-zoom-fader/schema.json`, a JSON Schema of the props.
- `infinite-zoom-fader/config`, the defaults, validation and a code generator with no React (`normalizeSettings`, `describeSettings`, `generateSnippet`).
- `infinite-zoom-fader/mcp`, the server itself, to host on your own site: `createFaderMcpServer().handle(request)`.

## Upgrading from version 3

Most code keeps working. See [CHANGELOG.md](./CHANGELOG.md) for the full list. In short:

- React 19 is supported. In version 3 every setting was ignored on React 19, because it dropped `defaultProps`.
- No stylesheet is injected. The `.izf__image--active`, `--zoom-in` and `--zoom-out` classes are gone; use `[data-izf-slide]` instead.
- The height is `100svh` instead of `100vh`. Pass `height="100vh"` for the old behavior.
- The overlay is its own layer (`.izf__overlay`) set by the `overlay` prop, and children no longer fade in on load.
- `transitionTime` now sets the length of the fade. In version 3 the fade always took 0.67 s.

## Development

```sh
npm install
npm test          # unit tests
npm run build     # builds dist/, schema.json, llms.txt and the README tables
npm run check     # types, tests, build and package checks, as CI runs them
```

The props are described once, in `src/docs.ts`. The README tables, `llms.txt`, the JSON schema, the MCP server's answers and the demo site's docs are all generated from it. The demo site lives in [infinite-zoom-fader-app](https://github.com/adivrskic/infinite-zoom-fader-app).

## License

MIT
