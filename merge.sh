#!/bin/bash
# merge.sh NN : merges iNN into next-base (sw.js restamped), stops on any other conflict
cd /home/user/trees/next-base && git merge --no-edit i$1 2>&1 | tail -3
if git diff --name-only --diff-filter=U | grep -q .; then git diff --name-only --diff-filter=U | grep -vx sw.js && { echo CONFLICT; exit 1; }; git checkout --theirs sw.js; fi
node tools/stamp-build.mjs --dev | tail -1; git add -A; git diff --cached --quiet || git commit -q --no-edit -m "Merge item $1 into the thirty [skip ci]"; git log -1 --format='%h %s'
