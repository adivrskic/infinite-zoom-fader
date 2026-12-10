/** Writes code and playground links for a set of settings. Used by the demo's playground and the MCP server. */
import { DEFAULT_SETTINGS, type FaderImage, type FaderSettings, normalizeSettings, SITE_URL } from "./config";

export interface SnippetOptions {
  settings?: Partial<Record<keyof FaderSettings, unknown>>;
  /** The photos, or one list for wide screens when `mobileImages` is given too. */
  images?: FaderImage[];
  /** A separate list for narrow screens. */
  mobileImages?: FaderImage[];
  /** Content to place over the photos. */
  content?: { heading?: string; text?: string; button?: string } | null;
  /** An overlay color, or false for none. Left out, the component's own default applies. */
  overlay?: string | boolean;
  /** "tsx" (the default) or "jsx". */
  language?: "tsx" | "jsx";
  /** The name of the component the snippet exports. */
  componentName?: string;
}

export interface Snippet {
  code: string;
  settings: FaderSettings;
  warnings: string[];
  previewUrl: string;
}

const PLACEHOLDER_IMAGES: FaderImage[] = [
  { src: "/photos/photo-1.webp", alt: "" },
  { src: "/photos/photo-2.webp", alt: "" },
  { src: "/photos/photo-3.webp", alt: "" },
];

/** Text placed between JSX tags, with the characters JSX would read as code escaped. */
function jsxText(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\{/g, "&#123;")
    .replace(/\}/g, "&#125;")
    .replace(/\s+/g, " ")
    .trim();
}

function imageLiteral(image: FaderImage, indent: string): string {
  const fields: string[] = [`src: ${JSON.stringify(image.src)}`, `alt: ${JSON.stringify(image.alt ?? "")}`];
  if (image.srcSet) fields.push(`srcSet: ${JSON.stringify(image.srcSet)}`);
  if (image.sizes) fields.push(`sizes: ${JSON.stringify(image.sizes)}`);
  if (image.focus) fields.push(`focus: ${JSON.stringify(image.focus)}`);
  return `${indent}{ ${fields.join(", ")} },`;
}

function imageList(images: FaderImage[], indent: string): string {
  return images.map((img) => imageLiteral(img, indent)).join("\n");
}

function identifier(name: string | undefined): string {
  const cleaned = (name ?? "").replace(/[^A-Za-z0-9_$]/g, "");
  return /^[A-Z][A-Za-z0-9_$]*$/.test(cleaned) ? cleaned : "Hero";
}

/** Settings that differ from the defaults, as JSX attributes. */
function settingAttributes(settings: FaderSettings): string[] {
  const attrs: string[] = [];
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof FaderSettings)[]) {
    const value = settings[key];
    if (value === DEFAULT_SETTINGS[key]) continue;
    attrs.push(typeof value === "string" ? `${key}=${JSON.stringify(value)}` : `${key}={${value}}`);
  }
  return attrs;
}

/** A complete, ready-to-paste component that uses InfiniteZoomFader with these settings. */
export function generateSnippet(options: SnippetOptions = {}): Snippet {
  const { settings, warnings } = normalizeSettings(options.settings);
  const ts = options.language !== "jsx";
  const name = identifier(options.componentName);
  const desktop = options.images?.length ? options.images : PLACEHOLDER_IMAGES;
  const mobile = options.mobileImages?.length ? options.mobileImages : null;

  const lines: string[] = [];
  lines.push(
    ts && !mobile
      ? 'import { InfiniteZoomFader, type FaderImage } from "infinite-zoom-fader";'
      : 'import { InfiniteZoomFader } from "infinite-zoom-fader";',
  );
  lines.push("");
  if (mobile) {
    lines.push("const images = {");
    lines.push("  desktop: [");
    lines.push(imageList(desktop, "    "));
    lines.push("  ],");
    lines.push("  mobile: [");
    lines.push(imageList(mobile, "    "));
    lines.push("  ],");
    lines.push("};");
  } else {
    lines.push(ts ? "const images: FaderImage[] = [" : "const images = [");
    lines.push(imageList(desktop, "  "));
    lines.push("];");
  }
  if (!options.images?.length) {
    lines.splice(2, 0, "// Replace these with your own photos.");
  }
  lines.push("");

  const attrs = ["images={images}", ...settingAttributes(settings)];
  if (options.overlay === false) attrs.push("overlay={false}");
  else if (typeof options.overlay === "string") attrs.push(`overlay=${JSON.stringify(options.overlay)}`);

  const content = options.content;
  const hasContent = !!content && !!(content.heading || content.text || content.button);

  lines.push(`export function ${name}() {`);
  lines.push("  return (");
  const close = hasContent ? ">" : "/>";
  if (attrs.length <= 3) {
    lines.push(`    <InfiniteZoomFader ${attrs.join(" ")}${hasContent ? "" : " "}${close}`);
  } else {
    lines.push("    <InfiniteZoomFader", ...attrs.map((a) => `      ${a}`), `    ${close}`);
  }
  if (hasContent) {
    lines.push('      <div className="hero">');
    if (content?.heading) lines.push(`        <h1>${jsxText(content.heading)}</h1>`);
    if (content?.text) lines.push(`        <p>${jsxText(content.text)}</p>`);
    if (content?.button) lines.push(`        <button type="button">${jsxText(content.button)}</button>`);
    lines.push("      </div>");
    lines.push("    </InfiniteZoomFader>");
  }
  lines.push("  );");
  lines.push("}");

  return { code: lines.join("\n") + "\n", settings, warnings, previewUrl: previewUrl(settings) };
}

/** A link to the demo's playground with these settings filled in. */
export function previewUrl(settings: Partial<Record<keyof FaderSettings, unknown>>, base: string = SITE_URL): string {
  const { settings: s } = normalizeSettings(settings);
  const url = new URL(base);
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof FaderSettings)[]) {
    if (s[key] !== DEFAULT_SETTINGS[key]) url.searchParams.set(key, String(s[key]));
  }
  url.hash = "playground";
  return url.href;
}

/** Reads settings from a playground link's query string. Unknown parameters are ignored. */
export function settingsFromSearchParams(params: URLSearchParams): Partial<Record<keyof FaderSettings, unknown>> {
  const out: Partial<Record<keyof FaderSettings, unknown>> = {};
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof FaderSettings)[]) {
    const value = params.get(key);
    if (value !== null) out[key] = value;
  }
  return out;
}
