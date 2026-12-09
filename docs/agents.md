# Make and edit a video with Fieldcut (for agents)

Fieldcut is an MCP server over plain HTTP. No browser, cookie or MCP session is needed: every call is one JSON-RPC `POST`.

```bash
mcp() { curl -s "$1" -H 'content-type: application/json' \
  -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"$2\",\"arguments\":$3}}"; }
```

Read results from `result.structuredContent`. A failed call has `result.isError: true` and a sentence in `result.content[0].text`.

## 1. Create

```bash
mcp https://fieldcut.uditagarwal.me/mcp create_video '{"idea":"<idea, or the full text of a post>","seconds":20}'
```

Returns `{project_url, job_id}`. `seconds` is 15–30. Keep `project_url` private: it is the edit password for this video.

## 2. Wait for the video

```bash
mcp "$PROJECT_URL" jobs_wait '{"jobs":["<job_id>"]}'
```

Each call waits up to 15 s. Repeat until `all_terminal` is true (a few minutes). The job's `result` has `video_url`, `duration_s`, `title`, `voiceover`, `shots` (caption, start_s, end_s) and `fal_cost_usd`. If `status` is `failed`, `error` says why.

```bash
curl -s -o video.mp4 "$VIDEO_URL"
```

`video_url` is safe to share; it gives no access to the project.

## 3. Edit

All on `$PROJECT_URL`:

1. `sequence_inspect` `{}`: clips with ids and times, titles, effects, and `revision`.
2. Any `edit_*` tool or `command_batch` (several edits as one step), passing `expected_revision` from the last result. Examples: `edit_trim_clip`, `edit_delete_clip`, `edit_move_clip`, `edit_add_text`, `edit_grade`, `edit_zoom`, `edit_fade`, `edit_set_volume`.
3. `render_frame` `{"seconds":2}`: returns a JPEG to check the change. `undo` `{}` reverts the last edit.

Clip ids change after a split; use the ids from the latest result. `tools/list` gives every tool's schema.

## 4. Export

```bash
mcp "$PROJECT_URL" export_video '{}'
```

Then `jobs_wait` on its `job_id`. The result has a new `video_url`; earlier ones keep their file.

## Limits

A project stays open for an hour after the last call, and a server restart closes it, so finish edits in one sitting. 20 new videos per IP per day, within the server's daily fal.ai budget. When a limit is hit, the error says so in plain words. Full reference: [mcp-api.md](mcp-api.md).
