#!/bin/bash
# ci.sh RUN : waits for a test run, then prints each part's result and every FAIL
R=repos/TheCrowBro/Gdex/actions/runs/$1; until [ "$(gh api $R --jq .status 2>/dev/null)" = completed ]; do sleep 30; done
gh api $R --jq .conclusion; gh api "$R/jobs?per_page=30" --jq '.jobs[]|[.name,.conclusion]|@tsv'
for j in $(gh api "$R/jobs?per_page=30" --jq '.jobs[]|select(.conclusion!="success")|.id'); do gh api repos/TheCrowBro/Gdex/actions/jobs/$j/logs 2>/dev/null | grep -E "Z (FAIL |=== )" | cut -c30-520 | grep -B1 FAIL; done | sort -u; true
