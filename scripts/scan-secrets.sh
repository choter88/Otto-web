#!/usr/bin/env bash
# scripts/scan-secrets.sh
#
# Greps for likely secret material and exits nonzero if any real match is
# found (zero otherwise). Never prints the matched secret value — only the
# file, line number, and pattern name.
#
# Usage:
#   scripts/scan-secrets.sh            # scans the TRACKED working tree
#                                       # (git ls-files), i.e. what would
#                                       # actually get committed.
#   scripts/scan-secrets.sh <path>     # scans a specific file or directory
#                                       # instead (used by tests to point at
#                                       # an isolated fixture dir).
#
# This intentionally does NOT scan untracked files (e.g. a local .env), so
# it will not read or print secrets that were never going to be committed.
# Untracked-file hygiene is handled by .gitignore.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SELF_PATH="scripts/scan-secrets.sh"

# Parallel arrays (pattern name <-> extended regex) for bash 3 compatibility.
PATTERN_NAMES=(
  "openai-secret-key"
  "openai-project-key"
  "stripe-live-key"
  "twilio-account-sid"
  "aws-access-key-id"
  "private-key-block"
  "generic-api-key"
)
PATTERN_REGEXES=(
  'sk-[A-Za-z0-9]{20,}'
  'sk-proj-[A-Za-z0-9_-]{20,}'
  '(sk_live_|rk_live_|pk_live_|whsec_)[A-Za-z0-9]{24,}'
  'AC[0-9a-f]{32}'
  'AKIA[0-9A-Z]{16}'
  'BEGIN [A-Z ]*PRIVATE KEY'
  "api[_-]?key['\"]?[[:space:]]*[:=][[:space:]]*['\"][A-Za-z0-9]{24,}['\"]"
)

target="${1:-}"

FILES=()
if [[ -n "$target" ]]; then
  # Explicit path (file or directory) — used by tests against a fixture dir.
  if [[ -f "$target" ]]; then
    FILES=("$target")
  elif [[ -d "$target" ]]; then
    while IFS= read -r -d '' f; do
      FILES+=("$f")
    done < <(find "$target" -type f -not -path '*/.git/*' -print0)
  else
    echo "scan-secrets: no such file or directory: $target" >&2
    exit 2
  fi
else
  # Default: scan exactly what's tracked by git (what could be committed),
  # excluding this script itself (its source embeds the patterns below).
  cd "$REPO_ROOT"
  while IFS= read -r -d '' f; do
    [[ "$f" == "$SELF_PATH" ]] && continue
    FILES+=("$f")
  done < <(git ls-files -z)
fi

hit_count=0

for file in "${FILES[@]}"; do
  [[ -f "$file" ]] || continue
  for i in "${!PATTERN_NAMES[@]}"; do
    name="${PATTERN_NAMES[$i]}"
    regex="${PATTERN_REGEXES[$i]}"
    while IFS=: read -r lineno _rest; do
      [[ -z "$lineno" ]] && continue
      echo "${file}:${lineno}: ${name}"
      hit_count=$((hit_count + 1))
    done < <(grep -noE "$regex" "$file" 2>/dev/null || true)
  done
done

if [[ "$hit_count" -gt 0 ]]; then
  echo "" >&2
  echo "scan-secrets: found ${hit_count} potential secret(s) above." >&2
  exit 1
fi

echo "scan-secrets: clean (no secrets found)."
exit 0
