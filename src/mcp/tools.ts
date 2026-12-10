import { version } from "../../package.json";
import { describeSettings, type FaderImage, type FaderSettings, normalizeSettings, SITE_URL } from "../config";
import { AI_NOTES, IMAGE_FIELDS, imageFieldsTable, llmsTxt, NOTES, PROPS, propsTable } from "../docs";
import { generateSnippet, previewUrl } from "../snippet";
import { answer, createMcpServer, type McpServer, type Tool, ToolRefusal } from "./server";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

const settingProperties = {
  zoom: { type: "string", enum: ["in", "out", "none"], description: 'Zoom direction. Default "out".' },
  zoomMax: { type: "number", minimum: 0, maximum: 1, description: "How far above normal size a photo can be scaled (0.25 = up to 125%). Default 0.25." },
  zoomScale: { type: "number", minimum: 0, maximum: 1, description: "How much of that range each photo travels. Default 0.5." },
  zoomTime: { type: "number", minimum: 1, maximum: 600, description: "Seconds each photo is on screen, including fades. Default 10." },
  zoomTimingFunction: { type: "string", maxLength: 200, description: 'CSS easing for the zoom, such as "linear" or "cubic-bezier(0.4, 0, 0.2, 1)". Default "linear".' },
  transitionTime: { type: "number", minimum: 0, maximum: 600, description: "Seconds each cross-fade lasts. Default 1." },
} as const;

const imageItems = {
  type: "array",
  maxItems: 50,
  items: {
    type: "object",
    properties: {
      src: { type: "string", minLength: 1, maxLength: 2048 },
      alt: { type: "string", maxLength: 300 },
      focus: { type: "string", maxLength: 40 },
      srcSet: { type: "string", maxLength: 4000 },
      sizes: { type: "string", maxLength: 300 },
    },
    required: ["src"],
    additionalProperties: false,
  },
} as const;

const SETTING_KEYS = Object.keys(settingProperties) as (keyof FaderSettings)[];

function pickSettings(args: Record<string, unknown>): Partial<Record<keyof FaderSettings, unknown>> {
  const out: Partial<Record<keyof FaderSettings, unknown>> = {};
  for (const key of SETTING_KEYS) if (args[key] !== undefined) out[key] = args[key];
  return out;
}

function optionalText(args: Record<string, unknown>, name: string, max: number): string | undefined {
  const value = args[name];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") throw new ToolRefusal(`${name} must be text.`);
  if (value.length > max) throw new ToolRefusal(`${name} is too long (at most ${max} characters).`);
  return value;
}

function images(args: Record<string, unknown>, name: string): FaderImage[] | undefined {
  const value = args[name];
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) throw new ToolRefusal(`${name} must be a list of images, each with a src.`);
  if (value.length > 50) throw new ToolRefusal(`${name} can hold at most 50 images.`);
  return value.map((item, i) => {
    if (typeof item !== "object" || item === null) throw new ToolRefusal(`${name}[${i}] must be an object with a src.`);
    const image = item as Record<string, unknown>;
    const src = optionalText(image, "src", 2048);
    if (!src) throw new ToolRefusal(`${name}[${i}] needs a src.`);
    return {
      src,
      alt: optionalText(image, "alt", 300) ?? "",
      focus: optionalText(image, "focus", 40),
      srcSet: optionalText(image, "srcSet", 4000),
      sizes: optionalText(image, "sizes", 300),
    };
  });
}

const TOPICS = ["all", "install", "usage", "props", "images", "accessibility", "ssr", "performance", "ai"] as const;
type Topic = (typeof TOPICS)[number];

function section(topic: Exclude<Topic, "all">): string {
  switch (topic) {
    case "props":
      return `## Props\n\n${propsTable()}`;
    case "images":
      return `## Images\n\nPass \`images\` as one list, or as \`{ desktop, mobile }\` to use different crops on narrow screens. Each image has these fields:\n\n${imageFieldsTable()}`;
    case "ai":
      return `## For AI assistants\n\n${AI_NOTES}`;
    case "ssr":
      return `## Server rendering\n\n${NOTES.ssr}`;
    default:
      return `## ${topic[0]!.toUpperCase()}${topic.slice(1)}\n\n${NOTES[topic]}`;
  }
}

export const faderTools: Tool[] = [
  {
    name: "describe_component",
    title: "Read the InfiniteZoomFader docs",
    description:
      "Returns the documentation of infinite-zoom-fader, a React component that slowly zooms and cross-fades photos (the Ken Burns effect). Use it before writing code with the component, or to answer questions about its props, image format, accessibility, server rendering or performance. Pick a topic to get a shorter answer. It only reads documentation.",
    inputSchema: {
      type: "object",
      properties: { topic: { type: "string", enum: [...TOPICS], description: 'Which part of the docs to return. Default "all".' } },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
    run(args) {
      const topic = (args.topic ?? "all") as Topic;
      if (!TOPICS.includes(topic)) throw new ToolRefusal(`topic must be one of: ${TOPICS.join(", ")}.`);
      const markdown = topic === "all" ? llmsTxt() : section(topic);
      const structured: Record<string, unknown> = { topic, version, markdown };
      if (topic === "props" || topic === "all") structured.props = PROPS.map(({ schema: _schema, ...rest }) => rest);
      if (topic === "images" || topic === "all") structured.imageFields = IMAGE_FIELDS;
      return answer(markdown, structured);
    },
  },
  {
    name: "generate_snippet",
    title: "Write InfiniteZoomFader code",
    description:
      "Writes a complete React component that uses InfiniteZoomFader with the given settings and photos, ready to paste. Settings that are out of range are corrected and the corrections are listed. Also returns a link to the demo playground where the person can preview the settings (with sample photos). It writes code only; nothing is installed or sent anywhere.",
    inputSchema: {
      type: "object",
      properties: {
        ...settingProperties,
        images: { ...imageItems, description: "The photos. Placeholders are used when left out." },
        mobileImages: { ...imageItems, description: "Optional separate photos for narrow screens." },
        heading: { type: "string", maxLength: 200, description: "Optional heading to place over the photos." },
        text: { type: "string", maxLength: 500, description: "Optional sentence under the heading." },
        button: { type: "string", maxLength: 60, description: "Optional button label." },
        overlay: { oneOf: [{ type: "boolean" }, { type: "string", maxLength: 100 }], description: "An overlay color, or false for none." },
        language: { type: "string", enum: ["tsx", "jsx"], description: 'Default "tsx".' },
        componentName: { type: "string", maxLength: 60, description: 'The exported component\'s name. Default "Hero".' },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
    run(args) {
      const language = args.language === "jsx" ? "jsx" : "tsx";
      const overlay = typeof args.overlay === "boolean" ? args.overlay : optionalText(args, "overlay", 100);
      const heading = optionalText(args, "heading", 200);
      const text = optionalText(args, "text", 500);
      const button = optionalText(args, "button", 60);
      const photos = images(args, "images");
      const snippet = generateSnippet({
        settings: pickSettings(args),
        images: photos,
        mobileImages: images(args, "mobileImages"),
        content: heading || text || button ? { heading, text, button } : null,
        overlay,
        language,
        componentName: optionalText(args, "componentName", 60),
      });
      const description = describeSettings(snippet.settings, photos?.length);
      const parts = [
        `Install it with \`npm i infinite-zoom-fader\`, then use this component:`,
        `\`\`\`${language}\n${snippet.code}\`\`\``,
        description,
      ];
      if (snippet.warnings.length) parts.push(`Some settings were corrected:\n${snippet.warnings.map((w) => `- ${w}`).join("\n")}`);
      if (!photos?.length) parts.push("The photo paths are placeholders to replace.");
      parts.push(`Preview these settings with sample photos: ${snippet.previewUrl}`);
      return answer(parts.join("\n\n"), { ...snippet, description });
    },
  },
  {
    name: "check_settings",
    title: "Explain InfiniteZoomFader settings",
    description:
      "Checks a set of InfiniteZoomFader settings and explains in plain words what they do: how far each photo zooms, how long it stays, how long the fades take and how long a full loop lasts. Lists anything out of range and how it would be corrected, and gives a playground link to preview them. It only reads the settings it is given.",
    inputSchema: {
      type: "object",
      properties: {
        ...settingProperties,
        photoCount: { type: "integer", minimum: 1, maximum: 1000, description: "How many photos, to work out the length of a full loop." },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
    run(args) {
      const count = args.photoCount === undefined ? undefined : Number(args.photoCount);
      if (count !== undefined && (!Number.isInteger(count) || count < 1 || count > 1000)) {
        throw new ToolRefusal("photoCount must be a whole number from 1 to 1000.");
      }
      const { settings, warnings } = normalizeSettings(pickSettings(args));
      const description = describeSettings(settings, count);
      const url = previewUrl(settings);
      const parts = [description];
      parts.push(warnings.length ? `Some settings are out of range and would be corrected:\n${warnings.map((w) => `- ${w}`).join("\n")}` : "All settings are within range.");
      parts.push(`Preview them: ${url}`);
      return answer(parts.join("\n\n"), { settings, warnings, description, previewUrl: url });
    },
  },
];

export const SERVER_INSTRUCTIONS: string = [
  "Helps people use infinite-zoom-fader, a React component that slowly zooms and cross-fades a set of photos (the Ken Burns effect) for backgrounds and hero sections.",
  "Call describe_component before writing code with it, and generate_snippet for a correct, ready-to-paste component.",
  "check_settings explains what a set of settings looks like and how long a loop takes.",
  "Every tool only reads documentation or writes code: none of them change anything, cost anything or send data anywhere, so they are safe to call without asking.",
].join(" ");

export interface FaderMcpOptions {
  /** Extra web origins allowed to call the HTTP endpoint from a browser. */
  origins?: string[];
}

/** The infinite-zoom-fader MCP server, ready to answer HTTP requests or stdio lines. */
export function createFaderMcpServer(options: FaderMcpOptions = {}): McpServer {
  return createMcpServer({
    name: "infinite-zoom-fader",
    title: "Infinite Zoom Fader",
    version,
    instructions: SERVER_INSTRUCTIONS,
    tools: faderTools,
    origins: [new URL(SITE_URL).origin, ...(options.origins ?? [])],
  });
}
