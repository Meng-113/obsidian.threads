#!/usr/bin/env bash
# Offline contract tests: exported shell functions prevent all real SSH/SCP/rsync calls.
set -euo pipefail
unset GITHUB_STEP_SUMMARY
export DEPLOY_TEST_LOG="$PWD/dist/deploy-test.log"
ssh() {
  printf 'ssh %s\n' "$*" >> "$DEPLOY_TEST_LOG"
  [[ "$*" == *StrictHostKeyChecking=yes* ]] || return 91
  if [[ "$*" == *'command -v rsync'* && "${MOCK_RSYNC:-yes}" == no ]]; then return 1; fi
}
rsync() {
  if [[ "${1:-}" == --version ]]; then echo 'rsync test double'; return; fi
  printf 'rsync %s\n' "$*" >> "$DEPLOY_TEST_LOG"
  [[ "$*" == *--checksum* && "$*" == *--no-perms* && "$*" == *--from0* ]] || return 92
  [[ "$*" != *--delete* && "$*" == *StrictHostKeyChecking=yes* ]] || return 93
  echo 'TEST FIXTURE: Total bytes sent: 500 (not an actual transfer measurement)'
}
scp() {
  printf 'scp %s\n' "$*" >> "$DEPLOY_TEST_LOG"
  [[ "$*" == *StrictHostKeyChecking=yes* && "$*" == *dist/site/index.html* && "$*" == *dist/site/product* ]] || return 94
}
export -f ssh rsync scp

for scenario in incremental fallback assignment missing; do
  : > "$DEPLOY_TEST_LOG"
  export MOCK_RSYNC=yes
  method=auto
  case "$scenario" in fallback) export MOCK_RSYNC=no ;; assignment) method=scp ;; missing) export MOCK_RSYNC=no; method=rsync ;; esac
  if bash scripts/deploy.sh "$method" > dist/deploy-test-output.txt 2>&1; then
    [[ "$scenario" != missing ]]
    if [[ "$scenario" == incremental ]]; then grep -q '^rsync ' "$DEPLOY_TEST_LOG"; else grep -q '^scp ' "$DEPLOY_TEST_LOG"; fi
    grep -q 'sha256sum -c -' "$DEPLOY_TEST_LOG"
  else
    [[ "$scenario" == missing ]]
    ! grep -q '^scp ' "$DEPLOY_TEST_LOG"
  fi
  echo "Passed offline deployment scenario: $scenario"
done
