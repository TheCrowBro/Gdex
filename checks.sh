#!/bin/bash
# checks.sh <off|on> spec... : next-base as committed, in the check worktree (one batch at a time), prints a line per spec
exec 8>/tmp/tb-check; flock 8; L=$1; shift; cd /home/user/trees/check && git checkout -q --detach next-base && git log -1 --format='== %h'
for s in "$@"; do (echo "$s $L: $(/home/user/notes/spec $L $s 8>&- | grep -v '^full' | tr '\n' ' ' | cut -c1-900)") 8>&- & done; wait
