#!/usr/bin/env bash
# Builds a copy of this project that is safe to publish: no git history, no .env, and this project's own
# backend and app identifiers replaced with placeholders. The working project itself is left untouched.
# Usage: bash scripts/make-public-copy.sh <empty-output-folder>
set -euo pipefail

out="${1:?Usage: bash scripts/make-public-copy.sh <empty-output-folder>}"
root="$(git rev-parse --show-toplevel)"
cd "$root"

if [ -e "$out" ] && [ -n "$(ls -A "$out" 2>/dev/null)" ]; then
  echo "Output folder $out is not empty" >&2
  exit 1
fi
mkdir -p "$out"

# Committed files only: no node_modules, build output or .git.
git archive HEAD | tar -x -C "$out"

# This project's own settings, notes and private planning files.
rm -rf "$out/.env" "$out/.lovable" "$out/roadmap.md"
printf '\n# Your own backend settings: never commit them\n.env\n.env.*\n!.env.example\n' >> "$out/.gitignore"

# The platform's own notes for this working project do not belong in a public copy.
sed -i '/<!-- LOVABLE:BEGIN -->/,/<!-- LOVABLE:END -->/d' "$out/AGENTS.md"
sed -i '/./,$!d' "$out/AGENTS.md"

sed -i -E 's/^project_id *=.*/project_id = "your-project-ref"/' "$out/supabase/config.toml"

python3 - "$out/expo/app.json" <<'PY'
import json, sys
path = sys.argv[1]
with open(path) as f:
    config = json.load(f)
expo = config["expo"]
expo["slug"] = "thar-scorpio-detector"
expo["scheme"] = "tharscorpiodetector"
expo["ios"]["bundleIdentifier"] = "com.example.tharscorpiodetector"
expo["android"]["package"] = "com.example.tharscorpiodetector"
with open(path, "w") as f:
    json.dump(config, f, indent=2)
    f.write("\n")
PY

# Refuse to hand over a copy that still names this project's backend or app.
leaks=0
check() {
  local label="$1" value="$2"
  [ -n "$value" ] || return 0
  if grep -rIlF -- "$value" "$out" >/dev/null 2>&1; then
    echo "Still present in the copy: $label" >&2
    grep -rIlF -- "$value" "$out" >&2
    leaks=1
  fi
}
if [ -f .env ]; then
  while IFS='=' read -r key value; do
    case "$key" in ''|\#*) continue ;; esac
    value="${value%\"}"; value="${value#\"}"
    check "$key" "$value"
  done < .env
fi
check "app slug" "$(python3 -c 'import json;print(json.load(open("expo/app.json"))["expo"]["slug"])')"
check "app package" "$(python3 -c 'import json;print(json.load(open("expo/app.json"))["expo"]["android"]["package"])')"
[ "$leaks" -eq 0 ] || exit 1

echo "Public copy written to $out"
