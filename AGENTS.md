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
