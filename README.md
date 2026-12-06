# Fieldcut

Fieldcut is a Higgsfield-style AI video studio: write a prompt, get a clip, keep it in a local library. Its added feature is an open-weight model that edits your video in the FilmCraft editor, in the browser, from plain instructions. It also runs its own MCP server, so an outside agent such as Claude Code can drive the same open editor.

## How it works

```
Browser                                              Server (Next.js route handlers)
+--------------------------------------------+       +------------------------------+
| Next.js UI: create, library, edit          |       | /api/llm    -> OpenCode Go   |
|   |                                        | fetch | /api/hooks  -> AttentionGrab |
|   +- agent loop (src/lib/agent.ts)  -------+------>|              (open-model     |
|   |    calls editor tools, one at a time   |       |               fallback)      |
|   v                                        |       | /api/fal    -> fal.ai queue  |
| FilmCraft WASM editor (same-origin iframe, |       |                              |
|   window.filmcraft)                        |       | /mcp/<session>  MCP endpoint |
|   ^                                        | poll  | /api/relay/<session>/...     |
|   +- agent link: long-poll for commands  --+<----->|   in-memory relay to the tab |
+--------------------------------------------+       +------------------------------+
                                                             ^
                                                  outside agent (MCP over HTTP)
```

- The editor, the timeline and your clips stay in the browser. Clips are stored in IndexedDB.
- The three proxies (`llm`, `hooks`, `fal`) only forward requests and keep keys out of the page.
- An MCP call for the editor goes to `/mcp/<session>`. The server queues it for the open tab, the tab runs it in FilmCraft and posts the result back, and the server answers the agent.

## Features

- Create: text-to-video and image-to-video through fal.ai (PixVerse V6, Wan 3.0, Kling v3) and text-to-image (FLUX 2), with duration, aspect ratio and resolution, camera-move presets, an optional start image, and a price estimate.
- Library: clips and images saved in the browser, with upload.
- Edit chat: an open model (DeepSeek V4.1 Flash, with GLM 5.3 Flash as fallback on a 429 or 5xx) states a plan and calls editor tools: split, trim, delete, move, speed, zoom, colour grade, titles, fades, volume and aspect. You see each call, and can undo.
- Hook Lab: writes three different openings for an advert, cuts each into the first three seconds, exports a preview of each and ranks them. You can apply one to the timeline.
- Export: MP4 download with a before and after view.
- MCP server: the same editor, driven by an outside agent (below).
- Command menu on Cmd+K, a sample advert (`/edit?sample=car-fragrance`) and an about page.

## Quick start

```
pnpm install
cp .env.example .env.local   # fill in OPENCODE_API_KEY
pnpm dev                     # http://localhost:3210
```

Every variable is described in `.env.example`. Chat editing needs an OpenCode Go key, either in `.env.local` or pasted in the editor. Generation needs your own fal.ai key, saved in the browser and sent in the `x-fal-key` header. The sample advert and the editor work without either.

## Connect an agent over MCP

Open `/edit`, click Connect an agent, and run the command it shows. Each editor tab has its own link:

```
claude mcp add --transport http fieldcut <origin>/mcp/<session>
```

The agent then calls `editor_status` first. Tools:

- Editor: `editor_status`, `open_editor`, `sequence_inspect`, `render_frame`, `undo`, `command_batch`.
- Edits: `edit_split_at`, `edit_trim_clip`, `edit_delete_clip`, `edit_move_clip`, `edit_set_speed`, `edit_zoom`, `edit_grade`, `edit_add_text`, `edit_fade`, `edit_set_volume`, `edit_set_aspect`. They are generated from the editor's own tool list.
- Jobs: `export_video`, `cut_hooks`, `apply_hook`, `jobs_wait`.
- Generation: `models_explore`, `estimate_cost`, `list_presets`, `generate_video`, `generate_image`, `media_to_editor`.

## Testing

```
pnpm typecheck
pnpm lint
pnpm test       # no dev server needed
pnpm test:ui    # needs the dev server on port 3210
pnpm test:mcp   # needs the dev server on port 3210
pnpm test:e2e   # real model calls; see below
```

- `tests/api.test.mjs`: the three proxies (model fallback, rate limits, errors, hook-ranking fallback) against local fake upstreams.
- `tests/agent.test.mjs`: the edit agent loop against a scripted model.
- `tests/filmcraft.test.mjs`: the editor tools and MP4 export in FilmCraft.
- `tests/ui.test.mjs` (dev server): pages, layout at desktop and phone width, create and library flows.
- `tests/mcp.test.mjs` (dev server): the MCP protocol and tools against a live editor tab.
- `tests/e2e/` (dev server, `E2E=1`): generate, edit and export one clip, and a Hook Lab run. They call the real chat and ranking models. For the first, start the app with `FAL_BASE_URL=http://127.0.0.1:8790` (the test starts the fake fal itself; `pnpm fake-fal [port] [clip folder]` runs it by hand and serves the `.mp4` files in `tests/fixtures`).

Browser tests run headless Helium, set in `tests/browser.mjs`. To use another Chromium, set `BROWSER_PATH`. `FIELDCUT_URL` points `test:ui` and `test:e2e` at another origin.

## Performance

Measured locally on an Apple-silicon Mac in Helium:

- Editor ready after visiting home: about 0.7 s on a production build (the home page warms the 23 MB editor download in the background). Opened cold on a 50 Mbps link: about 6 s.
- Chat edit: about 17 to 21 s, on DeepSeek V4.1 Flash.
- Export of an 18.5 s 720p clip with four edits: about 25 s. It was 110 s before the colour grade moved to the GPU.

## Known limits

- Relay state is kept in server memory. A host that runs more than one instance needs a shared store.
- Generation needs the visitor's own fal.ai key.
- FilmCraft is an alpha, and its H.264 export does not work in the browser build, so the page encodes the MP4 itself.
- Hook ranking falls back to an open model when AttentionGrab does not answer.

## Credits

- Editor: [FilmCraft](https://github.com/storytold/filmcraft) by the ArtCraft team, MIT OR Apache-2.0. The v0.21.0 web build in `public/filmcraft/` is unmodified.
- Hook ranking: AttentionGrab by Conviction Labs.
- Design skills in `.agents/skills/`: emilkowalski (`emil-design-eng`, `animation-performance`), gustavo-fior (`craft-design-engineering`) and vercel-labs (`vercel-composition-patterns`, `vercel-react-best-practices`, `web-design-guidelines`), all MIT. Each folder has a `SOURCE` file.
- Not affiliated with Higgsfield.

## Licence

MIT. See `LICENSE`. FilmCraft keeps its own licences in `public/filmcraft/`.
