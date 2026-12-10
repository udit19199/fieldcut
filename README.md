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
- `/mcp` is the public machine API. Each call runs in a headless FilmCraft editor for the signed-in account. See [`docs/mcp-api.md`](docs/mcp-api.md).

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

Claude Code gets the hosted server and the `fieldcut-director` skill in one command; Codex setup is in [`docs/agents.md`](docs/agents.md):

```
claude plugin install fieldcut --marketplace udit19199/fieldcut
```

Or connect an MCP client to `<origin>/mcp` with OAuth, or with a personal API token from Settings:

```
claude mcp add --transport http fieldcut <origin>/mcp
```

The agent calls `create_video` to make a project, then the timeline and edit tools take that project. The server supports MCP `2026-07-28`. The full contract is in [`docs/mcp-api.md`](docs/mcp-api.md).

## Testing

```
pnpm typecheck
pnpm lint
pnpm test       # no dev server
pnpm test:ui    # needs the dev server on 3210
pnpm test:e2e   # real model calls
```

`pnpm test` covers the proxies, the generation loop, versions, the edit agent and the editor tools. UI and MCP tests use headless Helium; set `BROWSER_PATH` for another Chromium. The e2e suite explains the fake fal setup in `tests/`.

## Deployment and auth

The hosted product is one Docker container on one VM behind Cloudflare. Sign-in is better-auth email/password in the same container; its SQLite database and the daily rate-limit database sit in `/data`, so mount that volume and pass the env from `.env.local`. Set `BETTER_AUTH_URL` to the public origin: it is the only source of the site's origin, for MCP links and origin checks alike. Keep the app reachable only through a Cloudflare Tunnel, listening on 127.0.0.1: sign-in, sign-up and client-registration limits key on `CF-Connecting-IP`, which only Cloudflare can vouch for. The server holds accounts, projects, media and exports; the editor runs in a sandboxed headless Chrome that gets none of the server's environment. The live box builds, switches, rolls back and runs the app and tunnel with `deploy/`; see `deploy/README.md`.

## Limits

- Generated MCP projects live in one server process's memory, so more than one instance needs a shared store. The daily rate limits are SQLite-backed and survive a restart.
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
