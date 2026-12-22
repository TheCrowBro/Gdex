#!/bin/bash
# spec <off|on> <spec name>: runs one spec in the current worktree, at most 6 at once on this computer; prints the last line and any FAIL.
L=$1; N=$2; W=$(basename "$PWD"); O=/tmp/claude-0/s/916419858681/scratchpad/runs; mkdir -p $O; F=$O/$W-$N-$L.txt
while :; do for i in 1 2 3 4 5 6; do exec 9>/tmp/tb-slot-$i; if flock -n 9; then
  TOURBOOK_LICENCE=$L timeout 1200 node tests/run.mjs "$N" > "$F" 2>&1 9>&-; grep '^FAIL\|exited with' "$F"; tail -1 "$F"; echo "full output: $F"; exit; fi; done; sleep 1; done
