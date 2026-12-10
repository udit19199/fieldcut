# Make and edit a video with Fieldcut (for agents)

Fieldcut is an MCP server at one URL, `https://fieldcut.uditagarwal.me/mcp`, that acts for one Fieldcut account.

## Quickstart

**Claude Code**: one command installs the MCP connection and the `fieldcut-director` skill (a plugin from this repo's marketplace):

```bash
claude plugin install fieldcut --marketplace udit19199/fieldcut
```

Same thing in two steps: `claude plugin marketplace add udit19199/fieldcut`, then `claude plugin install fieldcut@fieldcut`. Start `claude`, run `/mcp`, pick `plugin:fieldcut:fieldcut` and sign in once in the browser (MCP OAuth 2.1). Then ask: "Use fieldcut-director to make a 15 second video about <idea>".

**Codex**: add the server, sign in, and copy the skill from `main` to `~/.agents/skills`, where Codex reads personal skills:

```bash
codex mcp add fieldcut --url https://fieldcut.uditagarwal.me/mcp && codex mcp login fieldcut && mkdir -p ~/.agents/skills/fieldcut-director && curl -fsSL https://raw.githubusercontent.com/udit19199/fieldcut/main/plugins/fieldcut/skills/fieldcut-director/SKILL.md -o ~/.agents/skills/fieldcut-director/SKILL.md
```

The same server in `~/.codex/config.toml`, for OAuth:

```toml
[mcp_servers.fieldcut]
url = "https://fieldcut.uditagarwal.me/mcp"
```

To make Codex direct every video in a repo, add to that repo's `AGENTS.md`: "For any video request, follow the fieldcut-director skill and use the fieldcut MCP tools."

The skill teaches the craft: a hook in the first 2 seconds, one subject, one action and one camera move per shot, cheapest drafts first, 2–3 takes for the person to pick, words like "warmer" or "punchier" turned into `edit_*` calls, a `render_frame` look before export, and the daily spend cap. Source: [plugins/fieldcut/skills/fieldcut-director/SKILL.md](../plugins/fieldcut/skills/fieldcut-director/SKILL.md).

## Connect without the plugin

```bash
claude mcp add --transport http fieldcut https://fieldcut.uditagarwal.me/mcp
```

A client without OAuth uses a personal token made in Fieldcut **Settings → API tokens**, sent as `Authorization: Bearer fc_…`:

```bash
claude mcp add --transport http fieldcut https://fieldcut.uditagarwal.me/mcp --header "Authorization: Bearer $FIELDCUT_TOKEN"
```

```toml
# ~/.codex/config.toml
[mcp_servers.fieldcut]
url = "https://fieldcut.uditagarwal.me/mcp"
bearer_token_env_var = "FIELDCUT_TOKEN"
```

Fieldcut pays fal.ai with the person's own key, saved in **Settings → Keys**. Never ask the person for a key in chat: no tool takes one, and keys are entered on the site only.

## 1. Check the account

`account_status` `{}` says whether a fal.ai key is saved (last 4 characters only), the daily spend cap and what is left today. If no key is saved, send the person to `/settings`.

## 2. Create

From an idea in one call: `create_video` `{"idea":"<idea, or the full text of a post>","seconds":20}` returns `{project, job_id}`. `seconds` is 15–30. A video costs about $0.20 and is reserved against the daily cap before it starts.

Or step by step: `list_models`, then `generate_media` `{"model":"…","prompt":"…"}` and `jobs_wait` `{"jobs":["<job_id>"]}` for the media ids, then `create_project` `{"media":"<id>"}`. `import_media` adds a public file by URL; `list_media` reads the library.

Every project result has a `watch_url`: give it to the person so they can watch your edits live.

## 3. Wait

`jobs_wait` `{"project":"<project>","jobs":["<job_id>"]}` waits up to 15 s; repeat until `all_terminal`. The job `result` has `video_url`, `duration_s`, `title`, `voiceover`, `shots` and `fal_cost_usd`. `video_url` is safe to share.

## 4. Edit

Every editing tool takes `project`:

1. `sequence_inspect`: clips with ids and times, titles, effects, and `revision`.
2. Any `edit_*` tool or `command_batch`, passing `expected_revision` from the last result.
3. `render_frame` `{"project":"…","seconds":2}` returns a JPEG; `undo` reverts the last edit.

## 5. Export

`export_video` `{"project":"…"}`, then `jobs_wait` on its `job_id`; the result has a new `video_url`.

## Spending and limits

`spend_ledger` `{"days":7}` lists every paid call. A call that would pass the daily cap fails with the cap, what was used and when it resets; only the person can raise the cap. Per account: 120 calls a minute, 10 paid jobs a minute, 30 videos a day. A project stays open an hour after its last call; calling it later reopens it from its saved edits (wait on the returned `job_id`). `list_projects`, `get_project` and `project_history` find earlier work. Full reference: [mcp-api.md](mcp-api.md).
