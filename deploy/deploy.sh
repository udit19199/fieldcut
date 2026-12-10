#!/usr/bin/env bash
set -euo pipefail

dir=$(cd "$(dirname "$0")" && pwd)
releases=${FIELDCUT_RELEASES:-$HOME/fieldcut-releases}
env_file=${FIELDCUT_ENV:-$HOME/.config/fieldcut/env}
token_file=${FIELDCUT_TUNNEL_TOKEN:-$HOME/.config/fieldcut/tunnel-token}
cloudflared=${CLOUDFLARED:-$HOME/bin/cloudflared}
repo=${FIELDCUT_REPO:-https://github.com/udit19199/fieldcut}
url=${FIELDCUT_URL:-https://fieldcut.uditagarwal.me}
units=$HOME/.config/systemd/user
pnpm=(npx -y pnpm@11.5.0)
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}

systemd() {
  case ${FIELDCUT_INIT:-auto} in
    systemd) return 0 ;;
    tmux) return 1 ;;
    *) systemctl --user show-environment >/dev/null 2>&1 ;;
  esac
}

load_env() {
  set -a
  . "$env_file"
  set +a
}

restart() {
  if [ -f "$units/fieldcut.service" ]; then
    systemctl --user restart fieldcut
  else
    tmux respawn-pane -k -t fieldcut:app
  fi
}

case ${1:-} in
  build)
    [[ $2 =~ ^[0-9a-f]{7,40}$ ]] || { echo "not a sha: $2" >&2; exit 1; }
    d=$releases/$2
    [ -f "$d/.next/BUILD_ID" ] && { echo "already built: $2"; exit 0; }
    [ -d "$d" ] || git clone -q "$repo" "$d"
    git -C "$d" fetch -q origin
    git -C "$d" checkout -q --detach "$2"
    cd "$d"
    "${pnpm[@]}" install --frozen-lockfile
    load_env
    "${pnpm[@]}" build
    ;;
  switch)
    [ -f "$releases/$2/.next/BUILD_ID" ] || { echo "not built: $2" >&2; exit 1; }
    cur=$(readlink "$releases/current" || true)
    [ -n "$cur" ] && [ "$cur" != "$2" ] && ln -sfn "$cur" "$releases/previous"
    ln -sfn "$2" "$releases/current"
    restart
    curl -sfo /dev/null --retry 60 --retry-delay 1 --retry-all-errors http://127.0.0.1:3300
    echo "live: $2"
    ;;
  rollback)
    exec "$0" switch "$(readlink "$releases/previous")"
    ;;
  smoke)
    cd "$releases/current"
    if grep -q '"test:smoke"' package.json; then
      FIELDCUT_URL=$url "${pnpm[@]}" test:smoke
    else
      curl -sfo /dev/null "$url"
      [ "$(curl -so /dev/null -w '%{http_code}' -X POST "$url/mcp")" = 401 ]
      echo "SMOKE OK"
    fi
    ;;
  start)
    cd "$releases/current"
    load_env
    exec node_modules/.bin/next start -H 127.0.0.1 -p 3300
    ;;
  tunnel)
    TUNNEL_TOKEN=$(cat "$token_file") exec "$cloudflared" tunnel --no-autoupdate --protocol http2 run
    ;;
  install)
    tmux kill-session -t fieldcut 2>/dev/null || true
    if systemd; then
      mkdir -p "$units" ~/.config/environment.d
      echo "PATH=$PATH" > ~/.config/environment.d/fieldcut.conf
      systemctl --user set-environment PATH="$PATH"
      for u in fieldcut fieldcut-tunnel; do sed "s|@DIR@|$dir|" "$dir/$u.service" > "$units/$u.service"; done
      systemctl --user daemon-reload
      systemctl --user enable --now fieldcut fieldcut-tunnel
      [ "$(loginctl show-user "$(id -un)" -p Linger --value)" = yes ] || loginctl enable-linger || echo "run as root: loginctl enable-linger $(id -un)" >&2
    else
      (crontab -l 2>/dev/null | grep -v "$dir/deploy.sh boot" || true; echo "@reboot PATH=$PATH $dir/deploy.sh boot") | crontab -
      "$0" boot
    fi
    ;;
  uninstall)
    if [ -f "$units/fieldcut.service" ]; then
      systemctl --user disable --now fieldcut fieldcut-tunnel
      rm -f "$units/fieldcut.service" "$units/fieldcut-tunnel.service" ~/.config/environment.d/fieldcut.conf
      systemctl --user daemon-reload
    else
      { crontab -l | grep -v "$dir/deploy.sh boot" || true; } | crontab -
      tmux kill-session -t fieldcut || true
    fi
    ;;
  boot)
    tmux new-session -d -s fieldcut -n app "while :; do '$dir/deploy.sh' start; sleep 2; done"
    tmux new-window -d -t fieldcut -n tunnel "while :; do '$dir/deploy.sh' tunnel; sleep 2; done"
    ;;
  *)
    echo "usage: $0 build|switch <sha> | rollback | smoke | start | tunnel | install | uninstall | boot" >&2
    exit 1
    ;;
esac
