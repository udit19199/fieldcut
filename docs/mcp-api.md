# Fieldcut MCP API

Fieldcut exposes its editor as a Model Context Protocol server. Every call runs in a FilmCraft editor: the person's open tab, or a headless one the server opens for a video made with `create_video`.

This is the public machine API. The HTTP endpoints under `/api/llm`, `/api/fal` and `/api/hooks` are internal, same-origin routes for the web app; they are not part of this contract.

## Status

- Protocol revisions: `2026-07-28` (stateless discovery) and `2025-11-25` (legacy `initialize`) down to `2025-03-26`.
- Transport: Streamable HTTP, `POST` only. No `GET`, SSE, sessions, batching or subscriptions.
- Server name: `fieldcut`, version `0.1.0`.

## Endpoints

| URL | Use |
|---|---|
| `POST /mcp` | Discovery without an editor link: `server/discover`, `tools/list`, `open_editor`, `create_video`. |
| `POST /mcp/<session>` | Tools for one open editor tab or generated project. `<session>` is the link token. |
| `GET /api/studio/<video>` | An MP4 exported from a generated project; each export gets its own URL. |

Send `content-type: application/json`. A request body is at most 256,000 bytes. A notification (no `id`) returns `202 Accepted` with an empty body.

## Authentication

`<session>` is a 43-character, 256-bit base64url token minted in the editor tab. It is a bearer credential:

- Treat the full URL as a password. Anyone with it can read frames, edit the open project and start an export.
- It is scoped to one editor tab, not to a person or account.
- Close the tab or use **Connect an agent → reset** to rotate it. The old link stops routing to the tab and its in-memory entry idles out within an hour.
- The server does not set cookies or OAuth for MCP. Do not send the web session cookie.

Browser-based MCP clients are not supported: the server rejects a foreign `Origin`, and it does not send CORS headers. Use a server-side client or a local CLI.

## Discovery

`server/discover` is required by `2026-07-28` and works on both URLs.

```http
POST /mcp
content-type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
Mcp-Method: server/discover

{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
```

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "resultType": "complete",
    "supportedVersions": ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26"],
    "capabilities": { "tools": { "listChanged": false } },
    "ttlMs": 3600000,
    "cacheScope": "public",
    "_meta": {
      "io.modelcontextprotocol/serverInfo": { "name": "fieldcut", "title": "Fieldcut", "version": "0.1.0" }
    },
    "instructions": "Fieldcut edits a video in the person's open FilmCraft editor tab; ..."
  }
}
```

For `2026-07-28`, send the protocol version in both `params._meta["io.modelcontextprotocol/protocolVersion"]` and the `MCP-Protocol-Version` header; they must match. Every 2026 request also needs `Mcp-Method`, and `tools/call` needs `Mcp-Name` equal to the tool name. A mismatch returns `-32020` with HTTP 400. An unsupported version returns `-32022` with `data.supported`.

Legacy clients may call `initialize`; the server answers with `2025-11-25` or the requested older revision.

## Tools

Call `tools/list` for the exact JSON Schemas; its result is cacheable for 60 s (`ttlMs: 60000`, `cacheScope: "public"`). The names and arguments are:

| Tool | Arguments | Notes |
|---|---|---|
| `editor_status` | none | Call first. Tells you whether a tab is connected. |
| `open_editor` | `instruction?`, `sample?: "car-fragrance"` | Works without a link. Returns the URL to open. The instruction pre-fills the assistant; the person sends it. |
| `create_video` | `idea`, `seconds?` (15–30, default 20) | Works without a link. Returns `project_url` and a `job_id` for `jobs_wait` on that URL. See [Generated projects](#generated-projects). |
| `sequence_inspect` | none | Timeline, clip ids, effects, transitions, revision. |
| `edit_split_at` | `seconds`, `expected_revision?` | Splits every clip at a time. |
| `edit_trim_clip` | `clip`, `source_in_s?`, `source_out_s?`, `expected_revision?` | Trims inside the source media. |
| `edit_delete_clip` | `clip`, `expected_revision?` | Removes a clip or title. |
| `edit_move_clip` | `clip`, `to_index`, `expected_revision?` | Reorders the main video track. |
| `edit_set_speed` | `clip`, `speed`, `expected_revision?` | Speed multiplier; above 0. |
| `edit_zoom` | `clip`, `zoom`, `end_zoom?`, `focus_x?`, `focus_y?`, `expected_revision?` | Zoom percent; 100 is none. |
| `edit_grade` | `clip?`, `preset?`, `exposure?`, `contrast?`, `saturation?`, `temperature?`, `tint?`, `expected_revision?` | Preset, manual grade, or both. |
| `edit_add_text` | `text`, `start_s`, `end_s`, `position?`, `size?`, `color?`, `expected_revision?` | On-screen title. |
| `edit_fade` | `clip`, `type: "in"\|"out"\|"cross_dissolve"`, `seconds?`, `expected_revision?` | Fade or dissolve. |
| `edit_set_volume` | `clip`, `volume_percent?`, `mute?`, `expected_revision?` | 100 is unchanged. |
| `edit_set_aspect` | `aspect: "16:9"\|"9:16"\|"1:1"\|"4:5"`, `expected_revision?` | Do this before titles and zoom. |
| `undo` | `expected_revision?` | A whole `command_batch` is one undo. |
| `command_batch` | `steps`, `stop_on_error?`, `expected_revision?` | 1–20 steps; each is `{tool, args}` with a raw editor tool name. |
| `render_frame` | `seconds` | Returns a JPEG image block, at most 960 px wide. |
| `export_video` | `start_s?`, `end_s?` | Starts a job; use `jobs_wait`. The MP4 stays in the tab; on a generated project the result has a new `video_url`. |
| `jobs_wait` | `jobs`, `timeout_seconds?` | Wait up to 15 s; 0 for a snapshot. |
| `cut_hooks` | `brief?` | Starts the Hook Lab job; uses the site's hook budget. |
| `apply_hook` | `id: "hook-1"\|"hook-2"\|"hook-3"`, `expected_revision?` | Replaces the timeline with one opening. |

Every edit tool also accepts `expected_revision`. When you pass the revision you last saw, a stale call fails before changing anything. Read ids from the latest result: they change after a split.

## Generated projects

`create_video` makes a 15–30 s vertical video with no tab open. The server plans a title, voiceover and shots with the site's chat model, generates them on fal.ai with the server's `FAL_KEY` (one FLUX schnell still per shot, a 5 s PixVerse v6 540p clip of the first still, a Kokoro voiceover), builds a 720×1280 FilmCraft timeline (clip, stills with slow push-ins, voiceover, one caption per shot), and exports it. A video costs about $0.20 on fal.ai; the job result reports the estimate as `fal_cost_usd`, and the server stops making videos for the day once `FAL_DAILY_BUDGET_USD` (default $5) could be exceeded.

```bash
curl -s https://<host>/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"create_video","arguments":{"idea":"<idea or post>"}}}'
# -> structuredContent: {project_url, job_id}
curl -s <project_url> -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"jobs_wait","arguments":{"jobs":["<job_id>"]}}}'
# repeat until all_terminal; the job result is
# {video_url, size_bytes, duration_s, revision, title, voiceover, shots: [{caption, start_s, end_s}], fal_cost_usd}
curl -s -o video.mp4 <video_url>
```

`project_url` is an editor link like a tab's and a bearer credential: every tool on it works (`sequence_inspect`, `edit_*`, `command_batch`, `undo`, `render_frame`, `export_video`, `jobs_wait`), except `cut_hooks`, which fails on generated projects. Each `export_video` returns a new `video_url`; earlier URLs keep serving their file. A `video_url` is safe to share: it gives no access to the project. While a project is being made or exported, other calls on it get a busy error.

The server holds at most 2 generated projects open. It closes one after an hour idle, or the oldest idle one when a third is created; when both are busy, `create_video` asks you to try again in a few minutes. A restart closes them all; exported MP4s stay on disk. 20 `create_video` calls per IP address per UTC day, within the daily fal.ai budget. [agents.md](agents.md) is the short version for an agent.

## Results

Tool results use the MCP `CallToolResult` shape:

```json
{
  "resultType": "complete",
  "content": [{ "type": "text", "text": "{\"ok\":true,...}" }],
  "structuredContent": { "ok": true, "revision": 4, "timeline": {} },
  "isError": false,
  "_meta": { "io.modelcontextprotocol/serverInfo": { "name": "fieldcut", "version": "0.1.0" } }
}
```

`render_frame` prepends an `image` content block. Tool failures use `isError: true` with a text explanation; protocol failures use a JSON-RPC `error`.

Invalid tool arguments are tool execution errors, so the model can correct them:

```json
{"jsonrpc":"2.0","id":7,"result":{"resultType":"complete","content":[{"type":"text","text":"render_frame: arguments.seconds must be a number"}],"isError":true}}
```

| Code / status | Meaning |
|---|---|
| `-32600` | Invalid request envelope or batch. |
| `-32700` | The body is not JSON. |
| `-32601` | Unknown method; the HTTP status is 404. |
| `-32602` | Unknown tool or malformed `tools/call` request. |
| `-32020` | Transport header does not match the body; HTTP 400. |
| `-32022` | Unsupported protocol version; `data.supported` lists the revisions. |
| `-32603` | Internal error. |
| `403` | Foreign `Origin`. |
| `404` | Unknown method or malformed editor link. |
| `413` | Body over 256,000 bytes. |
| `415` | Missing `application/json`. |

## Limits

- 600 editor tool calls per connected link per UTC day. Calls made while no tab is connected return help and are not counted; `open_editor`, `server/discover` and `tools/list` are not counted.
- 8 open links per account; the oldest idle link is replaced. An account can create 100 new links per UTC day.
- 256,000-byte request body.
- Tool timeouts: 15–18 s for reads and edits, 60 s for `jobs_wait`, 120 s for `command_batch`, `export_video` and `cut_hooks`.
- The relay is per process: a restart drops connected tabs, which reconnect. The daily counters are SQLite-backed and survive a restart.
- `cut_hooks` also uses the site's free hook budget (20 per visitor/account per day, 500 per day site-wide).

## Data

- Commands and results pass through an in-memory relay. The server does not store the project, clips or frames. For a generated project the server holds the project in a headless browser and stores each exported MP4 under `$DATA_DIR/studio/`.
- `render_frame` sends a JPEG of the open video to the MCP client; the client's model vendor may receive it.
- `export_video` writes the MP4 in the browser tab; it is not uploaded. On a generated project it is saved on the server.
- The relay drops idle links after one hour.
- The rate-limit database keeps the visitor IP or /64 prefix, the account id or a hash of the link token, and a daily count.

## Versioning

The tool list is generated from the editor's built-in tools, so new tools are additive. Removing or renaming a tool is a breaking change. Pin the protocol revision you use, and call `tools/list` rather than hard-coding the list. `2026-07-28` clients should call `server/discover` first; `2025-11-25` clients use `initialize` and the returned `protocolVersion`.

## Quick start

```bash
# In the editor: Connect an agent → copy the command
claude mcp add --transport http fieldcut https://<host>/mcp/<session>

# Or call it directly
curl -s https://<host>/mcp/<session> \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"editor_status","arguments":{}}}'
```
