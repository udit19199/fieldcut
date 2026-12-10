# Fieldcut

A Higgsfield-style video studio with one added feature: an open model edits your video in FilmCraft. Next.js app router, TypeScript strict, Tailwind 4, pnpm, port 3210. Biome owns linting and formatting: `pnpm fix` autofixes, `pnpm lint` checks. Run `pnpm typecheck`, `pnpm lint` and `pnpm test` before a commit.

## Folders

- `src/app/`: pages, plus `api/` (the only server code: `llm`, `hooks`, `fal` and `studio` routes) and `mcp/` (the MCP endpoint). Keys live in env.
- `src/components/`: UI, one folder per page.
- `src/lib/`: shared code. `contract.ts` holds every shared type; `filmcraft/` drives the editor through `window.filmcraft` in a same-origin iframe; `server/` is server-only; `mcp-tools.ts` lists the MCP tools.
- `public/filmcraft/`: the unmodified FilmCraft v0.21.0 web build (MIT OR Apache-2.0). Never edit it.
- `tests/`: Node test runner with headless Helium through playwright-core. `*.e2e.mjs` tests make real model calls and run only with `E2E=1`. `tests/.out/` is generated.
- `scripts/`: `fake-fal.mjs`, a fake fal.ai upstream for tests.
- `.agents/skills/`: third-party design skills. Do not edit them.

## Rules

- `contract.ts` changes only with the owner of the other side.
- MCP edit tools are generated from `editor.tools` (`toolSpecs` in `src/lib/filmcraft/tools.ts`): add an editor tool there, not in `mcp-tools.ts`.
- Browser tests take their launch options from `tests/browser.mjs` (`BROWSER_PATH` overrides the browser).
- `pnpm test:ui` needs the dev server on port 3210.
- No comments, no defensive code, no `any`. Commit by named path. No `Co-Authored-By` lines.
- When removing unused code, check its callers against the committed tree as well as local edits. Run the unused-code scan in a clean worktree if another session is changing those callers.
- No `useEffect` or `useLayoutEffect`: use event handlers, derived state, server components, a `key` reset, or `useSyncExternalStore` for subscriptions.
- No one-off components: use `@ui-sdk/react` controls and the existing components in `src/components/ui` and their helpers; a new component must be reused or folded into an existing one.

## Interface work

- Direction: load `fieldcut-design` before any UI change or UI review, and name it in every subagent brief that touches UI.
- Polish: load `emil-design-eng` or `craft-design-engineering` when styling or reviewing a component's interaction, motion, type or colour.
- Jank: load `animation-performance` when an animation drops frames.
- Audit: load `web-design-guidelines` when reviewing UI for accessibility, forms or focus.
- React: load `vercel-react-best-practices` for data fetching or bundle size, `vercel-composition-patterns` when a component's props multiply.
- Controls: use the components from ui-sdk.dev (`@ui-sdk/react`) instead of custom code. Load `ui-sdk` before building or changing any menu, popover, dialog, tabs, list or other interactive control.

### Craft

- Geometry: one radius system everywhere (inner = outer − padding); never mix sharp and rounded on one surface. Fewer elements, not smaller ones. Optical alignment over math.
- Detail: images get a 1px inset outline at ~10% opacity, not a border; `-webkit-font-smoothing: antialiased` on dark; `tabular-nums` for changing numbers and right-aligned numeric columns.
- Colour: monochrome plus exactly one accent (`#d1fe17`): primary action, active state, one data emphasis. Nothing else.
- Motion: animate only `transform` and `opacity`, never `width`, `height`, `padding` or `margin`. UI motion under 300ms: press 100–160ms, tooltips 125–200ms, dropdowns 150–250ms, modals 200–500ms. Custom easings only, never `ease-in`; `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`.
- Press: every pressable gets `:active { transform: scale(0.97) }` (disabled excluded). Entrances start at `scale(0.95)` + opacity 0, never `scale(0)`. Popovers scale from their trigger; modals stay centred.
- Hover: styles only inside `@media (hover: hover) and (pointer: fine)`. Transitions, not keyframes, for anything toggleable; never block input mid-animation. Respect `prefers-reduced-motion`: drop movement, keep opacity.
- Review: report UI findings as a markdown table `| Before | After | Why |`, never prose lists. Reuse existing easings, radii and shadows before inventing values.
- System over asset: define the visual language as rules (geometry, density, spacing) and generate variations from it; tune until one converges. Reference existing components of the same kind before inventing a new one.
- Sketch before code: settle the concept in plain words or on paper first. Never ask an agent to invent the concept from scratch; the designer owns taste and the final pick.
- Iterate comparatively: each pass says what is wrong and in which direction ("too wide", "denser", "less angular"), never "make it better".
- Static first, then motion: get the still composition right, then animate the shortest seamless loop with smooth timing and quick fades; optimize the final asset (fps, duration, size).

## Product surface

From the 6 Dec design brief; tokens live in `src/app/globals.css`.

- Shell: one 48px top nav (`top-nav.tsx`) over a full-bleed canvas; no sidebar or rail.
- Composer: docked bottom centre, max 760px, inline chips for model, duration, aspect, resolution, count and audio; the credit cost sits on the Generate button; settings persist in the URL; ⌘/Ctrl+Enter submits.
- Cards: poster at rest; hover plays and scrubs the clip muted (fine pointers only); title and model meta below the card; actions on hover; pending tiles keep a finished card's footprint and morph in place (queued, generating, done, failed with retry).
- States: skeletons mirror the card and appear after 200ms; empty states teach one next action; errors say how to fix; every action answers within a frame (pending, toast).
- Keyboard: ⌘K command menu; shortcuts shown next to actions; a visible `:focus-visible` ring.
- Never: `transition: all`, `scale(0)` entrances, `ease-in`, centred spinners as a loading state, placeholder copy, taglines that explain a confusing layout.

## Positioning

From Reddit and X research on Higgsfield and AI video, 8 Dec 2026. User claims are anecdotes, not verified.

- Niche: "never start over". Generate cheap drafts, pick one, fix it by asking in words; regenerate only a broken span. Compete on ease of use, not on model count, camera presets, AI actors or a CapCut-style timeline.
- Who: anyone making short videos (social posts, ads, product and launch clips), including non-creative solo builders who want an idea done for them.
- Pain we answer: rerolling 3–5+ times per usable clip, credits burned on failed or near-miss takes, expiring credits and fake "unlimited" queues, and Higgsfield's 39–267% markup over source model prices.
- Edit-by-prompt tools (Runway Aleph, Higgsfield Editing Room, Luma Modify) are seen as unreliable on camera and motion changes, faces, hands and small text. Reliability is the gap.
- Cost-effective without saying so: low-res drafts, full quality only for the keeper; the agent writes the shot prompt; hook ranking helps pick; plain edits (trim, speed, zoom, text, grade, fade, aspect) never call a video model.
- Editable generation: short 3–6s shots on the timeline; store each shot's prompt, model, seed and first and last frames; no text baked into pixels (titles and captions are editor layers); audio on its own track; reference images for consistent subjects; generate wide, reframe to 9:16 and 1:1.
- Models: video models only make footage that cannot be filmed (hooks, mood shots). Product UI comes from real screenshots or recordings, never generated. Edits are planned by cheap LLMs (`deepseek-v4.1-flash`, `glm-5.3-flash`) calling editor tools.
- Build order: cheap drafts, then free edits, then partial regenerate of a short span with matched boundary frames, shipped only once it is seamless.
- Competitors for "point at a URL or repo, get a video": Creatify, Topview, Higgsfield Click to Ad, HeyGen, Pippit (shop ads); cizle, iArt, ngram, Poko, saasclips, ClickCast (SaaS launches). A local mode that captures `localhost` or a screen recording is an open gap.
- What people make with AI video (Arcade survey of 243 US marketers, July 2026): social posts 87%, brand story 67%, product demo 58%, paid ads 49%; 52% say editing and fixing details is hard. Edits that recur across types: captions, a shorter cut, punch-in, aspect change.
- Higgsfield's draw: camera and lens presets instead of prompt craft, realistic people (Soul), many models in one app, an MCP. Its pain: billing, retries, queues, UI clutter, paid hype. Do not fight it on its strengths.
- What a user may ask for and still get honestly: only edits the editor really performs, and only content a video model can make from text or a reference image. Never promise product research or reading a site until it exists.
- Candidate v1 (undecided): local capture or a URL, then three short concepts to pick from, then a draft built from real screenshots plus one or two generated shots, then change by asking, then export 9:16 and 16:9.

### Landing page

- Rules live in the `fieldcut-design` skill ("Landing page"): dark only, flat illustration, no gradients, photos or device mock-ups, angular, scroll-driven, never a headline plus a text box.
- Story to tell: a prompt gives several options with hook scores, the user picks one, it opens in the editor, the user asks for changes, the agent applies real edits visibly in the player and on the timeline, the user can also drag a handle by hand, then export.
- Tagline candidates: "Generate it. Then just say what to change." and "Get it right without starting over."

### Open questions

- Prices: "Product surface" puts the credit cost on Generate, a 7 Dec decision removed prices from the UI, and research favours showing cost and wait before a run. Undecided; settle it before changing either.
- ⌘K: "Product surface" and the code keep a command menu, but the design skill says no command palette, and nothing on screen opens it since the rail was dropped. Keep it hidden, add a trigger, or remove it.
- A side-by-side test of Higgsfield's Editing Room against Fieldcut on the same request is proposed; it spends Higgsfield credits, so it needs the owner's yes.

## MCP notes

`docs/mcp-api.md` is the contract. When changing it:

- Every edit takes `expected_revision`; `command_batch` is one undo; `jobs_wait` long-polls at most 15 s and returns `poll_after_seconds`.
- Each MCP call runs in a headless FilmCraft editor in the server process (`src/lib/studio-run.ts` is the one command runner).
- Reference points: Higgsfield MCP (`https://mcp.higgsfield.ai/mcp`), FilmCraft MCP (`filmcraft-cli mcp`), BeatDesign (revisions plus idempotency keys), davinci-mcp (read-back verification, `dry_run`).
- AttentionGrab ranks text descriptions of the openings, not the video or frames.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
