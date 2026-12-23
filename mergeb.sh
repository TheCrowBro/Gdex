#!/bin/bash
# mergeb.sh NN : merges bNN into next30; sw.js restamped, js/plus.js by line; stops on any other conflict
cd /home/user/trees/next-base || exit 1
[ "$(git branch --show-current)" = next30 ] || { echo "not on next30"; exit 1; }
git rev-parse -q --verify MERGE_HEAD >/dev/null || git merge -m "Merge item b$1 into the next thirty [skip ci]" b$1 2>&1 | grep -i "conflict\|fatal\|error"
U=$(git diff --name-only --diff-filter=U)
echo "$U" | grep -qx js/plus.js && { python3 /home/user/notes/plusline.py $((30+10#$1)) && git add js/plus.js || exit 1; }
echo "$U" | grep -qx sw.js && git checkout --theirs sw.js
L=$(echo "$U" | grep -vx "js/plus.js\|sw.js\|"); [ -n "$L" ] && { echo "CONFLICT: $L"; exit 1; }
node tools/stamp-build.mjs --dev | tail -1; git add -A
if git rev-parse -q --verify MERGE_HEAD >/dev/null || ! git diff --cached --quiet; then git commit -q -m "Merge item b$1 into the next thirty [skip ci]"; fi
git log -1 --format='%h %s'; git push -q origin next30 2>&1 | grep -i "error\|reject"
