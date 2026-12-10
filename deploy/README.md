# Deploy

The live box runs the app on `127.0.0.1:3300` and `cloudflared` dialing out to Cloudflare Tunnel `fieldcut`, both as one non-root user. Nothing here holds a secret: the env stays in `~/.config/fieldcut/env` and the tunnel token in `~/.config/fieldcut/tunnel-token`, both mode 600 on the box.

## Layout on the box

- `~/fieldcut-deploy/`: a copy of this folder.
- `~/fieldcut-releases/<sha>/`: one built checkout per release; `current` and `previous` are symlinks to release names.
- `~/bin/cloudflared`: the cloudflared binary.

## Commands

| Command | Does |
|---|---|
| `deploy.sh build <sha>` | Skips a sha that is already built. Otherwise clones into `releases/<sha>`, `pnpm install --frozen-lockfile`, then `pnpm build` with the env loaded. The live app keeps serving. |
| `deploy.sh switch <sha>` | Points `current` at a built release, moves the old one to `previous`, restarts the app and waits for `127.0.0.1:3300` to answer. |
| `deploy.sh rollback` | `switch` to `previous`. A second rollback goes back to the release you left. |
| `deploy.sh smoke` | `pnpm test:smoke` from the current release against `FIELDCUT_URL` (default `https://fieldcut.uditagarwal.me`). Needs a release built from fieldcut#9 or later. No accounts are created. |
| `deploy.sh install` | Starts the app and tunnel at boot and restarts them when they crash. With a systemd user manager it stops any tmux session `fieldcut`, installs `fieldcut.service` and `fieldcut-tunnel.service` and enables linger; without one it adds a crontab `@reboot` entry that runs `deploy.sh boot`, a tmux session `fieldcut` whose `app` and `tunnel` windows rerun the process when it exits. |
| `deploy.sh uninstall` | Removes whichever of the two `install` set up. |

`FIELDCUT_INIT=systemd` or `FIELDCUT_INIT=tmux` forces the mode for `install`. Paths can be moved with `FIELDCUT_RELEASES`, `FIELDCUT_ENV`, `FIELDCUT_TUNNEL_TOKEN` and `CLOUDFLARED`.

A redeploy is `deploy.sh build <sha> && deploy.sh switch <sha> && deploy.sh smoke`.

## One-time migration from tmux

Run on the box as the app user once this folder is on `main`. `<live>` is the release tmux serves now and `<prev>` the release to roll back to. `install` kills the tmux session before starting the units, so the site is down for the few seconds between the two.

```sh
cp -a ~/fieldcut-deploy ~/fieldcut-deploy.tmux
git clone -q --depth 1 https://github.com/udit19199/fieldcut /tmp/fieldcut-src && cp /tmp/fieldcut-src/deploy/* ~/fieldcut-deploy/ && rm -rf /tmp/fieldcut-src
(set -a; . ~/.config/fieldcut/env) && echo env ok
ln -sfn <live> ~/fieldcut-releases/current && ln -sfn <prev> ~/fieldcut-releases/previous
systemctl --user show-environment >/dev/null && echo systemd || echo tmux
~/fieldcut-deploy/deploy.sh install
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3300
sha=$(git ls-remote https://github.com/udit19199/fieldcut main | cut -f1)
~/fieldcut-deploy/deploy.sh build $sha && ~/fieldcut-deploy/deploy.sh switch $sha && ~/fieldcut-deploy/deploy.sh smoke
```

The last two lines ship current `main` through the new tooling, which is also the first release with `pnpm test:smoke`.

Then restart the box and check the same `curl` and `smoke` answer without anyone logging in. In systemd mode, `systemctl --user status fieldcut fieldcut-tunnel` and `journalctl --user -u fieldcut` show the processes and logs. If `install` prints `run as root: loginctl enable-linger <user>`, the units will not start at boot until someone with root runs that.

## Rolling the migration back

```sh
~/fieldcut-deploy/deploy.sh uninstall
rm -rf ~/fieldcut-deploy && mv ~/fieldcut-deploy.tmux ~/fieldcut-deploy
rm ~/fieldcut-releases/current ~/fieldcut-releases/previous
tmux new-session -d -s fieldcut \; new-window -t fieldcut:1 \; new-window -t fieldcut -n tunnel
~/fieldcut-deploy/deploy.sh switch <live>
tmux send-keys -t fieldcut:tunnel 'TUNNEL_TOKEN=$(cat ~/.config/fieldcut/tunnel-token) ~/bin/cloudflared tunnel --no-autoupdate --protocol http2 run' Enter
```

The old `deploy.sh switch` respawns `fieldcut:1` in the release directory, as before the migration.
