#!/usr/bin/env bash
# Weekly rebuild of the site data from the latest Bangumi dump.
# Usage: pipeline/run.sh [path-to-repo]   (env: SG_ROOT work dir, default /home/claude/sg; SG_ZIP to reuse a downloaded dump)
set -euo pipefail
REPO=$(cd "${1:-$(dirname "$0")/..}" && pwd)
ROOT=${SG_ROOT:-/home/claude/sg}
mkdir -p "$ROOT"/{work,data,site2}
pip install --quiet --break-system-packages igraph scikit-learn numpy pyyaml >/dev/null 2>&1 || true

# 1. latest dump index from the bangumi/Archive repo (GitHub)
rm -rf "$ROOT/arch" && git clone -q --depth 1 https://github.com/bangumi/Archive "$ROOT/arch"
URL=$(python3 -c "import json;print(json.load(open('$ROOT/arch/aux/latest.json'))['browser_download_url'])")
SHA=$(python3 -c "import json;print(json.load(open('$ROOT/arch/aux/latest.json'))['digest'].split(':')[1])")
NAME=$(basename "$URL" .zip); export SG_DUMP=${NAME%%.*}; export SG_TODAY=${SG_TODAY:-$(date -u +%F)}
OLD_DUMP=$(python3 -c "import json;print(json.load(open('$REPO/insights.json'))['meta'].get('dump',''))")
if [ "$SG_DUMP" = "$OLD_DUMP" ] && [ -z "${SG_FORCE:-}" ]; then echo "NO_NEW_DUMP $SG_DUMP"; exit 3; fi
ZIP=${SG_ZIP:-$ROOT/data/$NAME.zip}
[ -f "$ZIP" ] || curl -sSL -o "$ZIP" "$URL"
echo "$SHA  $ZIP" | sha256sum -c - >/dev/null
rm -rf "$ROOT/data/dump" && mkdir -p "$ROOT/data/dump" && unzip -q -o "$ZIP" -d "$ROOT/data/dump"

# 2. scripts use /home/claude/{work,data,site2}; point them at $ROOT
for f in "$REPO"/pipeline/*.py "$REPO"/pipeline/kfsl_delta.json "$REPO"/pipeline/kfsl_lists.json; do cp "$f" "$ROOT/work/"; done
sed -i "s#/home/claude/#$ROOT/#g" "$ROOT"/work/*.py
cd "$ROOT/work"
for step in step1 step2 build_base kfsl_apply analyze_m export_m upcoming works2_export tbd kfsl_works_export names_en comp teamname team_merge dept_export; do
  echo "== $step"; python3 "$step.py" > "$ROOT/work/$step.log" 2>&1 || { echo "STEP_FAILED $step"; tail -20 "$ROOT/work/$step.log"; exit 2; }
done

# 3. checks, then copy the data files into the repo (page code is untouched)
python3 "$REPO/pipeline/check.py" "$ROOT/site2" "$REPO"
python3 "$REPO/pipeline/summary.py" "$REPO" "$ROOT/site2" > "$ROOT/summary.txt" || echo "(summary failed)" > "$ROOT/summary.txt"
cat "$ROOT/summary.txt"
for f in insights.json people.json works.json studios.json pred.json works2.json comp.json names_en.json dept.json; do cp "$ROOT/site2/$f" "$REPO/$f"; done
rm -rf "$REPO/kfsl" && cp -r "$ROOT/site2/kfsl" "$REPO/kfsl"
echo "UPDATED $SG_DUMP"
