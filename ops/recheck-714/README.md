cs #714 re-check of the 7 Dec fix plans (hin, then pol) against the nightly copy. Read-only.
Dump: DATABASE_URL from ~/ssi-restore/qa-copy.env (ssi_copy_*) + tools/course-optimization/course-dump-readonly-2026-10-14.cjs unchanged -> <course>_full.json in $CS_SCRATCH.
Then: recheck.py (offline, on the dump file; plan text scraped from the published 7 Dec doc), chk2.py from branch cs/545 ops/fix-plans-545/tools.
Note: chk2's W() splits Devanagari at vowel signs; its UNTAUGHT tokens are fragments — split on whitespace instead.
