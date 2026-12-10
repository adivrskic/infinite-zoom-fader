# Working on infinite-zoom-fader

A React component that slowly zooms and cross-fades photos (the Ken Burns effect), published to npm as `infinite-zoom-fader`, with an MCP server for AI assistants. The demo and playground site is a separate repository, `infinite-zoom-fader-app`.

## Commands

- `npm test` runs the unit tests (Vitest, jsdom).
- `npm run typecheck` checks types (TypeScript 7, strict, `isolatedDeclarations`).
- `npm run build` builds `dist/` with tsdown, then `scripts/generate.mjs` writes `dist/schema.json`, `llms.txt` and the tables in `README.md`.
- `npm run check` runs all of the above plus publint and Are the Types Wrong, as CI does. Run it before saying a change is done.

## Layout

- `src/config.ts`: settings, defaults, limits and validation, with no React. Every default and limit is written here once.
- `src/docs.ts`: the list of props (`PROPS`) and the text of the docs. The README tables, `llms.txt`, the JSON schema, the MCP answers and the demo's docs are generated from it, so change a prop's description here, never in the README.
- `src/snippet.ts`: writes example code and playground links from settings.
- `src/InfiniteZoomFader.tsx`: the component. Slides are keyed by a counter `n`, so the list can change size safely; only the current and outgoing slides are rendered. Animations use the Web Animations API; the timer that moves to the next slide is JavaScript, so a CSS reset that shortens animations can't make it race.
- `src/hooks.ts`: media queries, page visibility and in-view detection, all safe on the server.
- `src/mcp/server.ts`: a dependency-free MCP server (Streamable HTTP and stdio). `src/mcp/tools.ts`: the three read-only tools.
- `src/cli.ts`: `npx infinite-zoom-fader`, the MCP server over stdio.
- Entry points: `.` (component), `./config`, `./mcp`, `./schema.json`, `./llms.txt`.

## Rules

- The component must render on the server: never read `window` or `document` while rendering, only in effects or behind `typeof window` checks.
- Keep it working on React 18.2 and 19. CI runs the tests on both.
- No runtime dependencies. The component ships no stylesheet; styles are inline.
- Any prop change needs: the type in `InfiniteZoomFader.tsx` or `config.ts`, an entry in `PROPS` in `docs.ts`, a test, a CHANGELOG line, then `npm run build` to update the generated files. A test fails if the README or `llms.txt` is out of date.
- MCP tools stay read-only, with `readOnlyHint: true`. Once released, a tool's name is a promise: keep answering a removed one with `hidden: true`.
- Writing for people (docs, warnings, tool answers): whole sentences in sentence case, no em dashes, say what happens and what to do. Warnings must be safe for a model to repeat word for word.

## Releasing

Bump `version` in `package.json`, add the CHANGELOG entry, run `npm run check`, then publish a GitHub release. `.github/workflows/release.yml` publishes to npm with provenance through npm trusted publishing.
