# Fieldcut

A Higgsfield-style video studio with one added feature: an open model edits your video in FilmCraft. Next.js app router, TypeScript strict, Tailwind 4, pnpm, port 3210. Run `pnpm typecheck`, `pnpm lint` and `pnpm test` before a commit.

## Folders
- `src/app/`: pages, plus `api/` (the only server code: `llm`, `hooks` and `fal` proxies, `relay`) and `mcp/` (the MCP endpoint). Keys live in env.
- `src/components/`: UI, one folder per page.
- `src/lib/`: shared code. `contract.ts` holds every shared type; `filmcraft/` drives the editor through `window.filmcraft` in a same-origin iframe; `server/` is server-only; `mcp-tools.ts` lists the MCP tools.
- `public/filmcraft/`: the unmodified FilmCraft v0.21.0 web build (MIT OR Apache-2.0). Never edit it.
- `tests/`: Node test runner with headless Helium through playwright-core. `tests/e2e/` makes real model calls and runs only with `E2E=1`. `tests/.out/` is generated.
- `scripts/`: `fake-fal.mjs`, a fake fal.ai upstream for tests.
- `.agents/skills/`: third-party design skills. Do not edit them.

## Rules
- `contract.ts` changes only with the owner of the other side.
- MCP edit tools are generated from `editor.tools` (`toolSpecs` in `src/lib/filmcraft/tools.ts`): add an editor tool there, not in `mcp-tools.ts`.
- Browser tests take their launch options from `tests/browser.mjs` (`BROWSER_PATH` overrides the browser).
- `pnpm test:ui` and `pnpm test:mcp` need the dev server on port 3210.
- No comments, no defensive code, no `any`. Commit by named path. No `Co-Authored-By` lines.

## Interface work
- Direction: load `fieldcut-design` before any UI change or UI review, and name it in every subagent brief that touches UI.
- Polish: load `emil-design-eng` or `craft-design-engineering` when styling or reviewing a component's interaction, motion, type or colour.
- Jank: load `animation-performance` when an animation drops frames.
- Audit: load `web-design-guidelines` when reviewing UI for accessibility, forms or focus.
- React: load `vercel-react-best-practices` for data fetching or bundle size, `vercel-composition-patterns` when a component's props multiply.
- Controls: use the components from ui-sdk.dev (`@ui-sdk/react`) instead of custom code. Load `ui-sdk` before building or changing any menu, popover, dialog, tabs, list or other interactive control.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
