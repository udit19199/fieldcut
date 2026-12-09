# Fieldcut MCP API

Fieldcut exposes its editor as a Model Context Protocol server at `POST /mcp`. It acts for one signed-in account. Every editing call runs in a FilmCraft editor the server opens for a project made with `create_video`.

The `/api/llm`, `/api/fal` and `/api/hooks` routes are internal, same-origin routes for the web app. They are not part of this contract.

## Status

- Protocol revision: `2026-07-28` (stateless `server/discover`). Other revisions are rejected with `-32022`.
- Transport: Streamable HTTP, `POST` only. No `GET`, SSE, sessions, batching or subscriptions.
- Server name: `fieldcut`, version `0.1.0`.

## Endpoints

| URL | Use |
|---|---|
| `POST /mcp` | The account's server: every tool, authenticated with an OAuth access token or a personal API token. Editing tools take `project`. |
| `GET /.well-known/oauth-protected-resource[/mcp]` | RFC 9728 protected resource metadata. |
| `GET /.well-known/oauth-authorization-server/api/auth` | RFC 8414 authorization server metadata (issuer `<origin>/api/auth`). |
| `GET /api/media/<media>` | A file in the account's media library, exports included. The unguessable URL is the only key: anyone holding it can download the file until it is deleted. |

Send `content-type: application/json`. A request body is at most 256,000 bytes. A notification (no `id`) returns `202 Accepted` with an empty body.

## Setup

Connect with OAuth 2.1 (PKCE `S256`, RFC 8707 `resource=<origin>/mcp`, client ID metadata or dynamic registration). Access tokens last one hour; `offline_access` adds rotating refresh tokens. The person signs in and approves on `/consent`.

```bash
claude mcp add --transport http fieldcut https://<host>/mcp
```

Clients without OAuth use a personal token from Settings → API tokens, shown once, stored as a SHA-256 hash, sent as `Authorization: Bearer fc_…`:

```bash
claude mcp add --transport http fieldcut https://<host>/mcp --header "Authorization: Bearer $FIELDCUT_TOKEN"
```

Without a valid token `/mcp` returns `401` with `WWW-Authenticate: Bearer resource_metadata="<origin>/.well-known/oauth-protected-resource/mcp", scope="fieldcut:read fieldcut:edit fieldcut:spend"`.

Scopes: `fieldcut:read` (read tools, `render_frame`, ledger), `fieldcut:edit` (edits, undo, export, `cut_hooks`, `apply_hook`), `fieldcut:spend` (`create_video`, `generate_media`). A tool outside the granted scopes returns `403` with `error="insufficient_scope"` and the missing scope. Revoke a connection or token in Settings; it fails on its next call.

`cut_hooks` never uses a saved key: it runs on the site's free hook budget.

## Discovery

`server/discover` returns the one supported revision:

```http
POST /mcp
content-type: application/json
MCP-Protocol-Version: 2026-07-28
Mcp-Method: server/discover

{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
```

The protocol version must match in `params._meta["io.modelcontextprotocol/protocolVersion"]` and the `MCP-Protocol-Version` header. Every request also needs `Mcp-Method`, and `tools/call` needs `Mcp-Name` equal to the tool name. A mismatch returns `-32020` with HTTP 400.

`initialize` is still accepted and answers `protocolVersion: "2026-07-28"` whatever version the client asks for.

`tools/list` returns the exact JSON Schemas and is cacheable for 60 s (`ttlMs: 60000`, `cacheScope: "public"`).

## Tools

| Tool | Arguments | Notes |
|---|---|---|
| `account_status` | none | Saved keys (last 4 characters), daily cap, spent today, permissions, limits. |
| `spend_ledger` | `days?` (1–30) | Every paid call with reserved and actual USD, and the total. |
| `create_video` | `idea`, `seconds?` (15–30) | Scope `fieldcut:spend`. Returns `project` and `job_id`. |
| `list_models` | none | Generation models with durations, aspects, resolutions, camera moves and worst-case price. |
| `generate_media` | `model`, `prompt`, `duration_s?`, `aspect?`, `resolution?`, `camera?`, `start_image?`, `variations?` | Scope `fieldcut:spend`. Returns a `job_id`; `jobs_wait` with no `project` returns the new media. |
| `cancel_job` | `job` | Cancels a running `generate_media`; finished takes stay. |
| `list_media` / `get_media` | `kind?` / `media` | The account's library with download URLs. |
| `import_media` | `url` | Public https image, video or audio up to 200 MB. |
| `delete_media` | `media` | |
| `create_project` | `media?` or `sample?`, `name?` | Returns `project`, `job_id` and `watch_url`. |
| `list_projects` / `get_project` | none / `project` | Name, source, open or closed, exports, `watch_url`. |
| `rename_project` / `delete_project` | `project`, `name` / `project` | Deleting keeps exported video URLs. |
| `project_history` | `project`, `after?` | Every call on the project: who, what, revision. |
| `list_gallery` | none | Explore examples to reuse with `generate_media`. |
| `open_editor` | `instruction?`, `sample?` | Returns the editor URL, with the assistant pre-filled if `instruction` is set. |
| `editor_status` | `project` | Clip, length, revision and whether the current revision was checked with a frame. |
| `sequence_inspect` | `project` | Timeline, clip ids, effects, transitions, revision. |
| `edit_*` | `project`, tool arguments, `expected_revision?` | Each editor tool as `edit_<name>`; the names and arguments come from `tools/list`. |
| `command_batch` | `project`, `steps` (1–20 `{tool, args}`), `stop_on_error?`, `expected_revision?` | One undo step. A failing step rolls the batch back by default. |
| `undo` | `project`, `expected_revision?` | Reverts the last edit or batch. |
| `render_frame` | `project`, `seconds` | Returns a JPEG image block, at most 960 px wide. |
| `export_video` | `project`, `start_s?`, `end_s?` | Starts a job; the result has a new `video_url`. |
| `cut_hooks` | `project`, `brief?` | Starts the Hook Lab job: three openings, ranked. |
| `apply_hook` | `project`, `id` (`hook-1`–`hook-3`), `expected_revision?` | Replaces the timeline with one opening. |
| `jobs_wait` | `project`, `jobs`, `timeout_seconds?` (≤15) | Waits for jobs; repeat until `all_terminal`. |

Every edit accepts `expected_revision`. A stale call fails before changing anything. Clip ids change after a split, so read them from the latest result.

## Generated projects

`create_video` makes a 15–30 s vertical video from an idea or post. The server plans a title, voiceover and shots with the site's chat model (or the account's own OpenCode Go key if saved), generates them on fal.ai with the account's fal.ai key, builds a 720×1280 timeline and exports it. The worst-case price is reserved against the daily cap before it starts, settles to the actual `fal_cost_usd`, and is refunded if planning fails.

Projects are saved per account: source media, every edit and every export. The server holds at most 2 projects open in a headless editor and closes one after an hour idle. A tool call on a closed project reopens it by replaying its edits and returns a `job_id` to wait on.

## Watch along

Every project has a `watch_url` (`/projects/<project>`). The signed-in owner sees the latest frame and each agent call as it happens, streamed from `/api/projects/<project>/events` (at most 4 open streams per account). `/projects` lists the account's projects.

## Results

Results use the MCP `CallToolResult` shape: `content` with a JSON text block, plus `structuredContent`, `isError` and `resultType: "complete"`. `render_frame` prepends an `image` block. Tool failures are `isError: true`; protocol failures are JSON-RPC `error`s.

| Code / status | Meaning |
|---|---|
| `-32600` | Invalid request envelope or batch. |
| `-32700` | The body is not JSON. |
| `-32601` | Unknown method (HTTP 404). |
| `-32602` | Unknown tool or malformed `tools/call`. |
| `-32020` | Transport header does not match the body (HTTP 400). |
| `-32022` | Unsupported protocol version; `data.supported` lists `2026-07-28`. |
| `-32603` | Internal error. |
| `401` | Missing, invalid, expired or revoked token. |
| `403` | Foreign `Origin`, or a tool outside the token's scopes. |
| `413` | Body over 256,000 bytes. |
| `415` | Missing `application/json`. |
| `429` | More than 120 calls a minute on one account. |

## Limits

- Per account: 120 calls a minute, 10 paid jobs a minute, 30 `create_video` a UTC day, and the account's daily spend cap (default $2).
- Tool timeouts: 15–18 s for reads and edits, 60 s for `jobs_wait`, 120 s for `command_batch`, `export_video` and `cut_hooks`.
- `cut_hooks` also uses the site's free hook budget (20 per account per day, 500 per day site-wide).

## Data

- Projects, media, frames and exports are stored under `$DATA_DIR`. Open projects run in a headless browser on the server.
- `render_frame` sends a JPEG of the open video to the MCP client; the client's model vendor may receive it.
- The rate-limit database keeps the visitor IP or /64 prefix, the account id or a hash of the token, and a daily count.

## Versioning

The tool list is generated from the editor's built-in tools, so new tools are additive. Removing or renaming a tool is a breaking change. Call `tools/list` rather than hard-coding the list.
