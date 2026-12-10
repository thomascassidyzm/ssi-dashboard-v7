#!/usr/bin/env bash
# Run on Watson as Tom, after install.sh has succeeded on the selected Mac.
# Transfers only runtime code and a forced-command SSH public key; no DB secrets.
# Rollback: remove $HOME/.local/share/popty/resemble-enhance/0.0.1-cpu-v1/remote.json.
set -euo pipefail
host=${1:?usage: activate-remote.sh holmes|camberley}
case "$host" in
  holmes) address=100.84.15.13 ;;
  camberley) address=100.66.204.84 ;;
  *) exit 64 ;;
esac
src=$(cd -- "$(dirname -- "$0")" && pwd)
root="$HOME/.local/share/popty/resemble-enhance/0.0.1-cpu-v1"
keys=/var/lib/popty/resemble-ssh
test -x "$root/venv/bin/python"
ssh -o BatchMode=yes "$host" 'test -x ~/.local/share/popty/resemble-enhance/0.0.1-cpu-v1/venv/bin/python'
scp "$src/remote.py" "$src/run.py" "$host:.local/share/popty/resemble-enhance/0.0.1-cpu-v1/"
sudo -n install -d -o popty -g popty -m 700 "$keys"
if ! sudo -n test -f "$keys/id_ed25519"; then
  sudo -n -u popty ssh-keygen -q -t ed25519 -N '' -f "$keys/id_ed25519"
fi
public=$(sudo -n cat "$keys/id_ed25519.pub")
forced='command="/Users/tomcassidy/.local/share/popty/resemble-enhance/0.0.1-cpu-v1/venv/bin/python /Users/tomcassidy/.local/share/popty/resemble-enhance/0.0.1-cpu-v1/remote.py --worker",restrict'
printf '%s %s\n' "$forced" "$public" | ssh "$host" 'umask 077; mkdir -p ~/.ssh; line=$(cat); touch ~/.ssh/authorized_keys; grep -Fxq "$line" ~/.ssh/authorized_keys || printf "%s\n" "$line" >> ~/.ssh/authorized_keys'
# Reuse the operator's already trusted host keys, rather than trusting a scan.
ssh-keygen -F "$address" -f "$HOME/.ssh/known_hosts" >/dev/null
sudo -n install -o popty -g popty -m 600 "$HOME/.ssh/known_hosts" "$keys/known_hosts"
config=$(mktemp)
trap 'rm -f "$config"' EXIT
cat > "$config" <<EOF
Host $host
  HostName $address
  User tomcassidy
  IdentityFile $keys/id_ed25519
  IdentitiesOnly yes
  UserKnownHostsFile $keys/known_hosts
  StrictHostKeyChecking yes
EOF
sudo -n install -o popty -g popty -m 600 "$config" "$keys/config"
# Install before activation; ongoing local takes already loaded their Python code.
install -m 644 "$src/remote.py" "$root/remote.py"
install -m 644 "$src/run.py" "$root/run.py.next"
mv "$root/run.py.next" "$root/run.py"
printf '{"host":"%s","ssh_config":"%s/config"}\n' "$host" "$keys" > "$root/remote.json.next"
chmod 644 "$root/remote.json.next"
mv "$root/remote.json.next" "$root/remote.json"
# The lightweight API coordinator can ship without restarting the booth server.
# Its complete dependency set is built-ins plus these committed shared modules.
repo=$(cd "$src/../../.." && pwd)
controller="$HOME/.local/share/popty/resemble-controller"
for file in tools/audio/enhance-human-nightly.cjs tools/agent-admin/call.cjs tools/agent-admin/sign.cjs \
  services/shared/enhancement-headroom.cjs services/shared/human-enhancement-options.cjs \
  services/shared/work-stamp.cjs services/shared/agent-admin-identity.cjs; do
  mkdir -p "$controller/$(dirname "$file")"
  install -m 644 "$repo/$file" "$controller/$file.next"
  mv "$controller/$file.next" "$controller/$file"
done
mkdir -p "$HOME/.config/systemd/user/popty-enhance-nightly.service.d"
printf '[Service]\nWorkingDirectory=%%h/.local/share/popty/resemble-controller\n' \
  > "$HOME/.config/systemd/user/popty-enhance-nightly.service.d/remote-controller.conf"
systemctl --user daemon-reload
systemctl --user enable popty-enhance-nightly.timer
printf 'Background Resemble inference: %s (one worker). Foreground stays local.\n' "$host"
