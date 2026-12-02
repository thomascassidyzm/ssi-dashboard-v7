# Gender-prep calibration set (cs #974)

`set.json` is a fixed set of model answers gender prep already produced (original text + the female reading it
stored or proposed), each with a verdict an earlier job made. `build.py` regenerates it (sources are listed in its
header: #933's 44 wrong + 5 unsure ita rows, #142's judged spa/por/fra rows, #241's fra plan, and the ita_for_eng rows
#933's census left as speaker-correct, read through Popty's `gender-expansions?contains=` route).

`node ops/gender-prep-calibration/run.cjs [--rows]` replays every row through the old rule (accept the model's
reading as given) and through `services/shared/speaker-agreement-guard.cjs`. It writes nothing.

Groups: N* = must stay unchanged, P* = must still be feminised, U933 = #933's unsure rows (reported, not scored).
The guard was tuned on this set, so treat its numbers as fit. `holdout.json` (cs #983) is 100 fra_ca/spa_mx rows drawn by
`holdout_fetch.py` and judged by hand before the #983 rule was run on them: `node run.cjs --set holdout.json`.
`--guard <file>` replays an older guard (`git show <sha>:services/shared/speaker-agreement-guard.cjs > file`).
