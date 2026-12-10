/**
 * The component's props in one place. The README table, the JSON schema, `llms.txt`, the demo's docs and
 * the MCP server's answers are all generated from this list.
 */
import {
  DEFAULT_BREAKPOINT,
  DEFAULT_HEIGHT,
  DEFAULT_OVERLAY,
  DEFAULT_SETTINGS,
  EASING_KEYWORDS,
  LIMITS,
  SITE_URL,
  ZOOM_DIRECTIONS,
} from "./config";

export interface PropDoc {
  name: string;
  /** The TypeScript type, as people would write it. */
  type: string;
  /** The default, written as code, or undefined when there is none. */
  default?: string;
  required?: boolean;
  description: string;
  /** A JSON Schema for props that can be written as data (not callbacks or React nodes). */
  schema?: Record<string, unknown>;
}

export const IMAGE_FIELDS: PropDoc[] = [
  { name: "src", type: "string", required: true, description: "The image URL." },
  {
    name: "alt",
    type: "string",
    default: '""',
    description: "Describes the photo for screen readers. Leave it empty when the photos are only decoration.",
  },
  {
    name: "srcSet",
    type: "string",
    description: "Other sizes of the same photo, as in <img srcset>, so phones download a smaller file.",
  },
  { name: "sizes", type: "string", default: '"100vw"', description: "The width the photo is shown at, as in <img sizes>." },
  {
    name: "focus",
    type: "string",
    default: '"center"',
    description: 'The point the zoom moves toward and the crop keeps in view, as a CSS position such as "center" or "30% 60%".',
  },
];

const imageSchema = {
  type: "object",
  properties: {
    src: { type: "string", minLength: 1, maxLength: 2048, description: "The image URL." },
    alt: { type: "string", maxLength: 300, description: "Text for screen readers. Empty for decorative photos." },
    srcSet: { type: "string", maxLength: 4000 },
    sizes: { type: "string", maxLength: 300 },
    focus: { type: "string", maxLength: 40, description: 'A CSS position such as "center" or "30% 60%".' },
  },
  required: ["src"],
  additionalProperties: false,
} as const;

const imageList = { type: "array", items: imageSchema, maxItems: 100 } as const;

export const PROPS: PropDoc[] = [
  {
    name: "images",
    type: "FaderImage[] | { desktop?: FaderImage[]; mobile?: FaderImage[] }",
    required: true,
    description:
      "The photos to show, in order. Pass one list for every screen, or separate desktop and mobile lists; if one of the two is missing, the other is used.",
    schema: {
      oneOf: [
        imageList,
        {
          type: "object",
          properties: { desktop: imageList, mobile: imageList },
          additionalProperties: false,
        },
      ],
    },
  },
  {
    name: "zoom",
    type: '"in" | "out" | "none"',
    default: JSON.stringify(DEFAULT_SETTINGS.zoom),
    description: 'Whether each photo slowly zooms in, zooms out, or stays still and only cross-fades ("none").',
    schema: { type: "string", enum: [...ZOOM_DIRECTIONS] },
  },
  {
    name: "zoomMax",
    type: "number",
    default: String(DEFAULT_SETTINGS.zoomMax),
    description: "How far above its normal size a photo can be scaled, from 0 to 1. 0.25 means up to 125%.",
    schema: { type: "number", minimum: 0, maximum: 1 },
  },
  {
    name: "zoomScale",
    type: "number",
    default: String(DEFAULT_SETTINGS.zoomScale),
    description: "How much of that range each photo travels while it is on screen, from 0 to 1. 0.5 travels half of it.",
    schema: { type: "number", minimum: 0, maximum: 1 },
  },
  {
    name: "zoomTime",
    type: "number",
    default: String(DEFAULT_SETTINGS.zoomTime),
    description: `How many seconds each photo is on screen, including its fades, from ${LIMITS.zoomTime.min} to ${LIMITS.zoomTime.max}.`,
    schema: { type: "number", minimum: LIMITS.zoomTime.min, maximum: LIMITS.zoomTime.max },
  },
  {
    name: "zoomTimingFunction",
    type: "string",
    default: JSON.stringify(DEFAULT_SETTINGS.zoomTimingFunction),
    description: `The CSS easing for the zoom: ${EASING_KEYWORDS.slice(0, 5).join(", ")}, cubic-bezier(...), steps(...) or linear(...).`,
    schema: { type: "string", maxLength: 200 },
  },
  {
    name: "transitionTime",
    type: "number",
    default: String(DEFAULT_SETTINGS.transitionTime),
    description: `How many seconds one photo takes to cross-fade into the next. It is kept at least ${LIMITS.minHold} s shorter than zoomTime.`,
    schema: { type: "number", minimum: 0, maximum: LIMITS.zoomTime.max },
  },
  {
    name: "children",
    type: "ReactNode",
    description: "Content to place over the photos, such as a heading and a button. It fills the component and sits above the overlay.",
  },
  {
    name: "overlay",
    type: "boolean | string",
    default: "true when there are children",
    description: `A color laid over the photos so text on top stays readable. true uses ${DEFAULT_OVERLAY}, a string sets any CSS color, and false removes it.`,
    schema: { oneOf: [{ type: "boolean" }, { type: "string", maxLength: 200 }] },
  },
  {
    name: "height",
    type: "string | number | null",
    default: JSON.stringify(DEFAULT_HEIGHT),
    description: "The component's height. A number is read as pixels. Pass null to size it with your own CSS instead.",
    schema: { oneOf: [{ type: "string", maxLength: 100 }, { type: "number", minimum: 0 }, { type: "null" }] },
  },
  {
    name: "breakpoint",
    type: "number",
    default: String(DEFAULT_BREAKPOINT),
    description: "The widest viewport, in pixels, that uses the mobile list.",
    schema: { type: "number", minimum: 0 },
  },
  {
    name: "paused",
    type: "boolean",
    default: "false",
    description: "Freezes the zoom and the timer where they are. Use it to build a pause button.",
    schema: { type: "boolean" },
  },
  {
    name: "pauseWhenHidden",
    type: "boolean",
    default: "true",
    description: "Pauses while the component is scrolled out of view or the browser tab is in the background, which saves battery.",
    schema: { type: "boolean" },
  },
  {
    name: "reducedMotion",
    type: '"user" | "always" | "never"',
    default: '"user"',
    description:
      'With "user", people who have asked their system for less motion see the cross-fades without the zoom. "always" never zooms, and "never" ignores the setting.',
    schema: { type: "string", enum: ["user", "always", "never"] },
  },
  {
    name: "startIndex",
    type: "number",
    default: "0",
    description:
      "Which photo to show first, counting from 0. It is read once, when the slideshow mounts; give the component a new `key` to start again from another photo.",
    schema: { type: "integer", minimum: 0 },
  },
  {
    name: "priority",
    type: "boolean",
    default: "true",
    description:
      "Loads the first photo at high priority, which suits a slideshow at the top of the page. Set it to false for one further down, so its first photo loads lazily.",
    schema: { type: "boolean" },
  },
  {
    name: "onChange",
    type: "(index: number, image: FaderImage) => void",
    description: "Called each time a new photo starts to appear.",
  },
  {
    name: "className, style, ...",
    type: "HTMLAttributes<HTMLDivElement>",
    description: "Any other attribute is passed to the outer <div>, so you can add a class, an id or an aria-label.",
  },
];

/** A JSON Schema (draft 2020-12) for the props that can be written as data. */
export function propsJsonSchema(): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const p of PROPS) {
    if (!p.schema) continue;
    properties[p.name] = { ...p.schema, description: p.description, ...(p.default && !p.default.includes(" ") ? { default: JSON.parse(p.default) } : {}) };
  }
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://unpkg.com/infinite-zoom-fader/dist/schema.json",
    title: "InfiniteZoomFader props",
    description: "The props of the InfiniteZoomFader React component that can be written as data.",
    type: "object",
    properties,
    required: PROPS.filter((p) => p.required).map((p) => p.name),
  };
}

const escapeCell = (s: string): string => s.replace(/\|/g, "\\|");

/** The props as a Markdown table. */
export function propsTable(): string {
  const rows = PROPS.map(
    (p) => `| \`${p.name}\` | \`${escapeCell(p.type)}\` | ${p.required ? "required" : p.default ? `\`${escapeCell(p.default)}\`` : ""} | ${escapeCell(p.description)} |`,
  );
  return ["| Prop | Type | Default | Description |", "| --- | --- | --- | --- |", ...rows].join("\n");
}

/** The image fields as a Markdown table. */
export function imageFieldsTable(): string {
  const rows = IMAGE_FIELDS.map(
    (p) => `| \`${p.name}\` | \`${p.type}\` | ${p.required ? "required" : p.default ? `\`${p.default}\`` : ""} | ${escapeCell(p.description)} |`,
  );
  return ["| Field | Type | Default | Description |", "| --- | --- | --- | --- |", ...rows].join("\n");
}

export const NOTES: Record<"install" | "usage" | "accessibility" | "ssr" | "performance", string> = {
  install: [
    "Install with `npm i infinite-zoom-fader` (or pnpm, yarn, bun). It needs React 18.2 or later and has no other dependencies.",
    'Import it with `import { InfiniteZoomFader } from "infinite-zoom-fader"`. There is no stylesheet to import.',
  ].join("\n\n"),
  usage: [
    "Pass `images` and, optionally, content to show on top. By default the component fills the screen (100svh) and each photo zooms out slowly over 10 seconds, then fades into the next over 1 second.",
    "Use it as a full-screen background, a hero section or a smaller banner: set `height`, or pass `height={null}` and size it with your own CSS.",
  ].join("\n\n"),
  accessibility: [
    'People who ask their system for reduced motion see cross-fades without the zoom (`reducedMotion="user"`, the default).',
    "Moving content that starts on its own and lasts more than five seconds should have a way to pause it (WCAG 2.2.2). Add a button that toggles the `paused` prop.",
    "Give each photo an `alt` when it carries meaning. When the photos are only a background, leave `alt` empty so screen readers skip them.",
  ].join("\n\n"),
  ssr: [
    "The component renders on the server (Next.js, Remix, Astro) with the first photo already visible, which helps Largest Contentful Paint. It is marked \"use client\", so it can be used from a Next.js server component directly.",
    "With separate desktop and mobile lists, the first photo is rendered as a <picture>, so phones download the mobile photo straight from the HTML, before any JavaScript runs.",
  ].join("\n\n"),
  performance: [
    "Only the current photo and the one fading out are in the page. The next photo is downloaded and decoded before it starts to fade in, so a slow connection shows a longer pause instead of a half-loaded image.",
    "The zoom and fades run on the compositor with the Web Animations API, and everything pauses while the component is off screen or the tab is hidden.",
    "Give each photo a `srcSet` so phones download a smaller file, and compress them (WebP or AVIF around 200 to 400 KB for a full-screen photo).",
  ].join("\n\n"),
};

export const AI_NOTES: string = [
  "infinite-zoom-fader includes a Model Context Protocol (MCP) server, so assistants such as Claude, ChatGPT, Cursor and VS Code can read these docs and write correct code with the component.",
  `Remote, nothing to install: \`${new URL("mcp", SITE_URL).href}\` (Streamable HTTP, no sign-in).`,
  "Local, over stdio: `npx -y infinite-zoom-fader`.",
  `For Claude Code: \`claude mcp add --transport http infinite-zoom-fader ${new URL("mcp", SITE_URL).href}\`.`,
  "Its tools only read documentation and write code. They change nothing, cost nothing and send nothing anywhere.",
].join("\n\n");

/** The full documentation as Markdown, for `llms.txt` and assistants. */
export function llmsTxt(): string {
  return [
    "# infinite-zoom-fader",
    "",
    "> A React component that slowly zooms and cross-fades a set of photos (the Ken Burns effect), for full-screen backgrounds and hero sections. It works with React 18 and 19, renders on the server, respects reduced motion and has no dependencies.",
    "",
    `- Demo and playground: ${SITE_URL}`,
    "- npm: https://www.npmjs.com/package/infinite-zoom-fader",
    "- Source: https://github.com/adivrskic/infinite-zoom-fader",
    `- MCP server: ${new URL("mcp", SITE_URL).href}`,
    "",
    "## Install",
    "",
    NOTES.install,
    "",
    "## Usage",
    "",
    NOTES.usage,
    "",
    "```tsx",
    'import { InfiniteZoomFader } from "infinite-zoom-fader";',
    "",
    "const images = [",
    '  { src: "/photos/coast.webp", alt: "" },',
    '  { src: "/photos/forest.webp", alt: "" },',
    '  { src: "/photos/city.webp", alt: "", focus: "50% 30%" },',
    "];",
    "",
    "export function Hero() {",
    "  return (",
    '    <InfiniteZoomFader images={images} zoom="in" zoomTime={8}>',
    "      <h1>Your heading</h1>",
    "    </InfiniteZoomFader>",
    "  );",
    "}",
    "```",
    "",
    "## Props",
    "",
    propsTable(),
    "",
    "## Images",
    "",
    "Each image is an object with these fields:",
    "",
    imageFieldsTable(),
    "",
    "## Accessibility",
    "",
    NOTES.accessibility,
    "",
    "## Server rendering",
    "",
    NOTES.ssr,
    "",
    "## Performance",
    "",
    NOTES.performance,
    "",
    "## For AI assistants",
    "",
    AI_NOTES,
    "",
  ].join("\n");
}
