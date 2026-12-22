#!/bin/bash
# start.sh NN... : a worktree for each item, from next-base
cd /home/user/gdex; for n in "$@"; do git worktree add -q -b i$n /home/user/trees/i$n next-base && ln -s /home/user/gdex/cloudflare/node_modules /home/user/trees/i$n/cloudflare/node_modules && echo i$n; done
