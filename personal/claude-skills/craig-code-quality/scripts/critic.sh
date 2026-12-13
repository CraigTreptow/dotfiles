#!/usr/bin/env bash
# Runs RubyCritic on a project and prints a ranked Markdown summary.
# Usage: critic.sh [full|changed] [project_dir] [extra summarize.rb args...]
#   full    - analyse app/ and lib/ (or the whole repo if neither exists)
#   changed - analyse Ruby files changed on this branch vs the default branch
# Reports are written outside the repo, to $TMPDIR/rubycritic/<project>-<mode>/.
set -euo pipefail

mode=${1:-full}
dir=${2:-.}
shift $(($# < 2 ? $# : 2))
here="$(cd "$(dirname "$0")" && pwd)"

command -v rubycritic >/dev/null || { echo "rubycritic is not installed. Run: gem install rubycritic" >&2; exit 2; }

cd "$dir"
root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
cd "$root"
tmp=${TMPDIR:-/tmp}
out="${tmp%/}/rubycritic/$(basename "$root")-$mode"
rm -rf "$out"
mkdir -p "$out"

paths=()
if [ "$mode" = changed ]; then
  base=$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null || echo origin/main)
  merge_base=$(git merge-base "$base" HEAD)
  while IFS= read -r file; do
    [ -f "$file" ] && paths+=("$file")
  done < <(git diff --name-only --diff-filter=ACMR "$merge_base" HEAD -- '*.rb' '*.rake' \
    | grep -Ev '^(spec|test|db|config|vendor)/' || true)
  echo "Mode: changed files on $(git branch --show-current) vs $base (${#paths[@]} files)"
  if [ ${#paths[@]} -eq 0 ]; then
    echo "No changed application Ruby files to analyse."
    exit 3
  fi
else
  for candidate in app lib; do
    [ -d "$candidate" ] && paths+=("$candidate")
  done
  [ ${#paths[@]} -eq 0 ] && paths=(.)
  echo "Mode: full project ($(basename "$root"): ${paths[*]})"
fi

if ! rubycritic -f json -f html --no-browser -p "$out" "${paths[@]}" >"$out.log" 2>&1; then
  echo "rubycritic failed; last lines of $out.log:" >&2
  grep -v 'warning:' "$out.log" | tail -20 >&2
  exit 1
fi

echo
ruby "$here/summarize.rb" "$out/report.json" "$@"
echo
echo "HTML report: $out/overview.html"
echo "JSON report: $out/report.json"
