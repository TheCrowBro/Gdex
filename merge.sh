#!/bin/bash
# merge.sh NN : merges iNN into next-base (sw.js restamped, js/plus.js line by line), stops on any other conflict
cd /home/user/trees/next-base || exit 1
git rev-parse -q --verify MERGE_HEAD >/dev/null || git merge --no-edit i$1 2>&1 | grep -i "conflict\|fatal\|error"
U=$(git diff --name-only --diff-filter=U)
echo "$U" | grep -qx js/plus.js && { python3 /home/user/notes/plusline.py $((10#$1)) && git add js/plus.js || exit 1; }
echo "$U" | grep -qx sw.js && git checkout --theirs sw.js
L=$(echo "$U" | grep -vx "js/plus.js\|sw.js\|"); [ -n "$L" ] && { echo "CONFLICT: $L"; exit 1; }
node tools/stamp-build.mjs --dev | tail -1; git add -A
if git rev-parse -q --verify MERGE_HEAD >/dev/null || ! git diff --cached --quiet; then git commit -q -m "Merge item $1 into the thirty [skip ci]"; fi
git log -1 --format='%h %s'
