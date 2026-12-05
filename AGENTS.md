# Fieldcut

A Higgsfield-style video studio with one added feature: an open model edits your video in FilmCraft.

- Next.js app router, TypeScript strict, Tailwind 4, pnpm. Port 3210.
- `public/filmcraft/` is the unmodified FilmCraft v0.21.0 web build (MIT OR Apache-2.0). Never edit it.
- `src/lib/contract.ts` holds every shared type. Change it only with the owner of the other side.
- `src/lib/filmcraft/` drives the editor through `window.filmcraft` in a same-origin iframe.
- `src/app/api/` holds the only server code: model proxy, hook ranking proxy, fal proxy. Keys live in env.
- Tests live in `tests/` and run with `pnpm test` (Node test runner, headless Chrome through playwright-core).
- Checks before a commit: `pnpm typecheck`, `pnpm lint`, `pnpm test`.
- No comments, no defensive code, no `any`. Commit by named path. No `Co-Authored-By` lines.

## Interface work
- Polish: load `emil-design-eng` or `craft-design-engineering` when styling or reviewing a component's interaction, motion, type or colour.
- Jank: load `animation-performance` when an animation drops frames.
- Audit: load `web-design-guidelines` when reviewing UI for accessibility, forms or focus.
- React: load `vercel-react-best-practices` for data fetching or bundle size, `vercel-composition-patterns` when a component's props multiply.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
