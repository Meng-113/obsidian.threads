#!/usr/bin/env bash
set -euo pipefail

method="${1:-auto}"
case "$method" in auto|rsync|scp) ;; *) echo 'Expected auto, rsync or scp' >&2; exit 1 ;; esac
remote='Meng@139.180.153.97'
destination='/var/www/obsidian.threads'
ssh_options=(-p 22 -i "$HOME/.ssh/id_rsa" -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15)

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
    -e "ssh -p 22 -i $HOME/.ssh/id_rsa -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15" \
    dist/site/ "$remote:$destination/" | tee dist/transfer-stats.txt
else
  scp -r -P 22 -i "$HOME/.ssh/id_rsa" \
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
