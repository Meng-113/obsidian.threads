#!/usr/bin/env bash
set -euo pipefail

method="${1:-auto}"
case "$method" in auto|rsync|scp) ;; *) echo 'Expected auto, rsync or scp' >&2; exit 1 ;; esac
: "${SSH_HOST:?Set SSH_HOST to the deployment hostname or IPv4 address}"
: "${SSH_PORT:?Set SSH_PORT to the SSH port}"
: "${SSH_USER:?Set SSH_USER to the deployment account}"
: "${DEPLOY_PATH:?Set DEPLOY_PATH to the absolute deployment directory}"

[[ "$SSH_HOST" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]] || { echo 'Invalid SSH_HOST' >&2; exit 1; }
[[ "$SSH_USER" =~ ^[A-Za-z_][A-Za-z0-9_-]*$ ]] || { echo 'Invalid SSH_USER' >&2; exit 1; }
if [[ ! "$SSH_PORT" =~ ^[0-9]{1,5}$ ]] || (( 10#$SSH_PORT < 1 || 10#$SSH_PORT > 65535 )); then
  echo 'Invalid SSH_PORT' >&2
  exit 1
fi
if [[ ! "$DEPLOY_PATH" =~ ^(/[A-Za-z0-9._-]+)+$ || "$DEPLOY_PATH/" =~ /\.{1,2}/ ]]; then
  echo 'Invalid DEPLOY_PATH' >&2
  exit 1
fi

remote="$SSH_USER@$SSH_HOST"
destination="$DEPLOY_PATH"
ssh_options=(-p "$SSH_PORT" -i "$HOME/.ssh/id_rsa" -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15)

node scripts/deploy-manifest.mjs
ssh "${ssh_options[@]}" "$remote" "test -d '$destination' && test -w '$destination'"
if [[ "$method" != scp ]]; then
  if command -v rsync >/dev/null && ssh "${ssh_options[@]}" "$remote" 'command -v rsync >/dev/null'; then
    echo "Runner: $(rsync --version | head -n 1)"
    ssh "${ssh_options[@]}" "$remote" 'rsync --version | head -n 1'
    method=rsync
  elif [[ "$method" == rsync ]]; then
    echo 'rsync was requested but is unavailable on the runner or server.' >&2
    exit 1
  else
    echo 'rsync unavailable; retaining the working full SCP upload.'
    method=scp
  fi
fi

started=$SECONDS
if [[ "$method" == rsync ]]; then
  # Content checksums avoid checkout/build mtimes causing a complete upload.
  # Existing permissions/ownership are retained. New files respect remote umask 022.
  # No deletion, chown, chmod or unrelated-file synchronization is performed.
  rsync --recursive --checksum --compress --times --omit-dir-times \
    --no-perms --no-owner --no-group --itemize-changes --stats \
    --from0 --files-from=dist/deploy-files.txt \
    --rsync-path='umask 022 && rsync' \
    -e "ssh -p $SSH_PORT -i \"$HOME/.ssh/id_rsa\" -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15" \
    dist/site/ "$remote:$destination/" | tee dist/transfer-stats.txt
else
  scp -r -P "$SSH_PORT" -i "$HOME/.ssh/id_rsa" \
    -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15 \
    dist/site/index.html dist/site/assets dist/site/category \
    dist/site/item dist/site/product dist/site/image "$remote:$destination/"
  echo 'SCP transferred the full validated site. Wire bytes are not measured.' | tee dist/transfer-stats.txt
fi

echo "Transfer method: $method; elapsed: $((SECONDS - started)) seconds" | tee -a dist/transfer-stats.txt
# Verify exact bytes of every published file without executing any uploaded code.
ssh "${ssh_options[@]}" "$remote" "cd '$destination' && sha256sum -c -" < dist/deploy-sha256.txt
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  cat dist/transfer-stats.txt >> "$GITHUB_STEP_SUMMARY"
fi
