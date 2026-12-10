import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { imageFieldsTable, llmsTxt, propsJsonSchema, propsTable } from "../src/docs";
import { generateSnippet, previewUrl, settingsFromSearchParams } from "../src/snippet";

describe("generateSnippet", () => {
  it("writes only the settings that differ from the defaults", () => {
    const { code, warnings } = generateSnippet({ settings: { zoom: "in", zoomTime: 8 }, images: [{ src: "/a.webp", alt: "Coast" }] });
    expect(warnings).toEqual([]);
    expect(code).toContain('import { InfiniteZoomFader, type FaderImage } from "infinite-zoom-fader";');
    expect(code).toContain('{ src: "/a.webp", alt: "Coast" },');
    expect(code).toContain('<InfiniteZoomFader images={images} zoom="in" zoomTime={8} />');
    expect(code).not.toContain("zoomMax");
  });

  it("escapes text so it can't break out of the JSX", () => {
    const { code } = generateSnippet({ content: { heading: "Hi {there} <script>", text: 'He said "x" & left' } });
    expect(code).toContain("<h1>Hi &#123;there&#125; &lt;script&gt;</h1>");
    expect(code).toContain('<p>He said "x" &amp; left</p>');
    expect(code).toContain("</InfiniteZoomFader>");
  });

  it("escapes image fields as string literals", () => {
    const { code } = generateSnippet({ images: [{ src: '/a".jpg', alt: "x\ny" }] });
    expect(code).toContain('src: "/a\\".jpg", alt: "x\\ny"');
  });

  it("writes separate desktop and mobile lists, and plain JSX on request", () => {
    const { code } = generateSnippet({ images: [{ src: "/d.jpg" }], mobileImages: [{ src: "/m.jpg" }], language: "jsx", componentName: "Banner" });
    expect(code).toContain("desktop: [");
    expect(code).toContain("mobile: [");
    expect(code).not.toContain("FaderImage");
    expect(code).toContain("export function Banner()");
  });

  it("puts each attribute on its own line when there are several", () => {
    const { code } = generateSnippet({ settings: { zoom: "in", zoomTime: 6, transitionTime: 2 }, overlay: false });
    expect(code).toContain('    <InfiniteZoomFader\n      images={images}\n      zoom="in"\n      zoomTime={6}\n      transitionTime={2}\n      overlay={false}\n    />');
  });

  it("corrects settings and says so", () => {
    const { settings, warnings } = generateSnippet({ settings: { zoomMax: 5 } });
    expect(settings.zoomMax).toBe(1);
    expect(warnings).toHaveLength(1);
  });
});

describe("previewUrl", () => {
  it("links to the playground with the settings that differ from the defaults", () => {
    const url = new URL(previewUrl({ zoom: "in", zoomTime: 6, zoomMax: 0.25 }));
    expect(url.hash).toBe("#playground");
    expect(Object.fromEntries(url.searchParams)).toEqual({ zoom: "in", zoomTime: "6" });
    expect(settingsFromSearchParams(url.searchParams)).toEqual({ zoom: "in", zoomTime: "6" });
  });
});

describe("generated files", () => {
  const file = (name: string) => readFileSync(join(process.cwd(), name), "utf8");
  it("keep the README tables in step with the props", () => {
    const readme = file("README.md");
    expect(readme).toContain(propsTable());
    expect(readme).toContain(imageFieldsTable());
  });
  it("keep llms.txt in step with the props", () => {
    expect(file("llms.txt")).toBe(llmsTxt());
  });
  it("describe every data prop in the JSON schema", () => {
    const schema = propsJsonSchema() as { properties: Record<string, { default?: unknown }>; required: string[] };
    expect(schema.required).toEqual(["images"]);
    expect(schema.properties.zoomTime?.default).toBe(10);
    expect(Object.keys(schema.properties)).not.toContain("children");
  });
});
