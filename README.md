# Fieldcut

Fieldcut is an agentic video studio built on an iteration loop. Generate video variations with your own fal.ai key, rank the openings, keep one, edit it with an AI agent in the browser, and feed those edits into the next generation. You pay fal.ai directly: no markup, no subscription.

## The loop

1. **Generate.** Write a prompt and get one to four variations from PixVerse V6, Wan 3.0 or Kling v3. FLUX 2 makes stills.
2. **Rank the openings.** Cut a three-second opening for each candidate, then let AttentionGrab compare the openings pairwise and rank them. The open model ranks them if AttentionGrab does not answer.
3. **Keep one.** Apply the winning opening to the timeline.
4. **Edit.** Tell the agent what to change. It states a plan and calls the editor tools: split, trim, delete, move, speed, zoom, grade, titles, fades, volume and aspect.
5. **Repeat.** The session saves the edit ledger, a reference frame and an edit summary. The next generation is prompted with the original prompt, that summary and the frame.

## How it works

- The FilmCraft WASM editor runs in the page. Clips are stored in IndexedDB; the open project, edit ledger and version tree live in the page. MP4 export encodes locally.
- The ledger is visible in the chat: each agent call, its arguments and its result. The version tree keeps every load, variant and edit, with parent links.
- Next.js route handlers proxy what needs a key: `/api/llm` for the edit agent, `/api/hooks` for AttentionGrab and `/api/fal` for fal.ai. They are internal, same-origin routes for the web app, not a public REST API.
- `/mcp/<session>` is the public machine API. The server queues each call in an in-memory relay; the tab runs it in FilmCraft and posts back the result. See [`docs/mcp-api.md`](docs/mcp-api.md).

## Models

- Video: PixVerse V6, Wan 3.0 and Kling v3, in the text-to-video and image-to-video modes each one supports.
- Images: FLUX 2.
- The studio shows each model's durations, aspect ratios and resolutions.

## Quick start

```
pnpm install
cp .env.example .env.local   # fill in OPENCODE_API_KEY
pnpm dev                     # http://localhost:3210
```

Needs Node 22 and pnpm 10 or newer. `OPENCODE_API_KEY` runs the edit agent through OpenCode Go (DeepSeek V4.1 Flash, falling back to GLM 5.3 Flash). Generation is BYOK: paste your fal.ai key in the studio. The sample advert and the editor work without either. `.env.example` lists the optional variables.

## Agent access over MCP

Open `/edit`, click Connect an agent, and run the command it shows. Each editor tab has its own link:

```
claude mcp add --transport http fieldcut <origin>/mcp/<session>
```

The agent calls `editor_status` first. The other tools cover the timeline (`sequence_inspect`, `render_frame`), edits (`edit_*`), batches (`command_batch`), undo and jobs (`export_video`, `cut_hooks`, `apply_hook`, `jobs_wait`).

The server supports MCP `2026-07-28` (stateless `server/discover`) and `2025-11-25` (the `initialize` handshake). The link token is a password: anyone with it can read frames, edit and start an export in that tab. Each connected link is limited to 600 editor tool calls per UTC day; an account can hold 8 links and create 100 new links per day. The full contract is in [`docs/mcp-api.md`](docs/mcp-api.md).

## Testing

```
pnpm typecheck
pnpm lint
pnpm test       # no dev server
pnpm test:ui    # needs the dev server on 3210
pnpm test:mcp   # needs the dev server on 3210
pnpm test:e2e   # real model calls
```

`pnpm test` covers the proxies, the generation loop, versions, the edit agent and the editor tools. UI and MCP tests use headless Helium; set `BROWSER_PATH` for another Chromium. The e2e suite explains the fake fal setup in `tests/`.

## Deployment and auth

The hosted product is one Docker container on one VM behind Cloudflare. Sign-in is better-auth email/password in the same container; its SQLite database and the daily rate-limit database sit in `/data`, so mount that volume and pass the env from `.env.local`. Set `BETTER_AUTH_URL` to the public origin so MCP links and origin checks do not follow an `X-Forwarded-Host` header. Keep the container reachable only through Cloudflare: the daily limits trust `CF-Connecting-IP` and `X-Real-IP`, and a direct client can spoof either. The container holds auth and the proxies; clips, projects and version history stay in each visitor's browser.

## Limits

- The MCP relay lives in server memory, so more than one instance needs a shared store. The daily rate limits are SQLite-backed and survive a restart.
- Free model use is capped per visitor, per account and per day; hooks also have a site-wide daily cap. Generation is billed to the fal.ai key in use.
- FilmCraft is an alpha; its browser H.264 export does not work, so the page encodes MP4 itself.
- AttentionGrab ranking falls back to the open model when AttentionGrab does not answer.
- Regeneration carries one reference frame and a text summary, not the full timeline.
- Sign-up is open, email addresses are not verified, and password reset needs an email provider. Gate the instance if that matters.

## Credits

- Editor: [FilmCraft](https://github.com/storytold/filmcraft) by the ArtCraft team, MIT OR Apache-2.0. The v0.21.0 web build in `public/filmcraft/` is unmodified.
- Hook ranking: AttentionGrab by Conviction Labs.
- Design skills in `.agents/skills/`: emilkowalski (`emil-design-eng`, `animation-performance`), gustavo-fior (`craft-design-engineering`) and vercel-labs (`vercel-composition-patterns`, `vercel-react-best-practices`, `web-design-guidelines`), all MIT. Each folder has a `SOURCE` file.

## Licence

MIT. See `LICENSE`. FilmCraft keeps its own licences in `public/filmcraft/`.
