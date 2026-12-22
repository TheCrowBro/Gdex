#!/bin/bash
# took.sh NN "Name for the base list" : after merge.sh, records the merge and pushes both branches (words.md is appended by hand first)
cd /home/user/notes; sed -i "s/^\*\*Already in the base\*\* (merged): /&$2, /" thirty.md; git add -A; git commit -qm "Item $1 merged"; git push -q origin rebuild-notes 2>&1 | grep -i "error\|reject"
cd /home/user/trees/next-base; git status --short | head -4; git push -q origin next-base 2>&1 | grep -i "error\|reject"
