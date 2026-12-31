# Welsh cuts that touched speech, job #876 (31 Dec 2026)

71 cuts in 61 turns (North and South Pod 1, North health pod), found by measuring all 1,557 cuts against the recordings.
Aran's room said go for the list as given. Times and joins only: no word and no recording changed.

- 61 cuts moved later or earlier into the measured pause (30 dB under the loud speech of that recording), late enough
  that the app's 80 ms clearance (playback/sliceStop.ts) falls in silence where the pause is long enough.
- 7 English cuts in South Pod 1 had no usable pause, so those two pieces are one piece now, in both languages:
  SC04-S002, SC22-S001 (twice), S003, S005, S007, S011. Three of the 71, Welsh cuts in SC22-S001 and S005, went with them.
- `../size-reasons.json` says why the joined pieces may be over six syllables.
- North health SC13-F04-S05 is left alone: it may be in the wrong pause, and only an ear can say.

`<course>.json` is what was written; `<course>.undo.json` is what those turns held before. Apply or undo with:

    node tools/pods/pod-drill/merge-turn-cuts.cjs <course> ops/pod-drill/spans/cuts-876/<course>[.undo].json
    node tools/pods/pod-drill/pieces/wire-staging.cjs --app <ssi-learning-app checkout> --course=<course> --allow-shrink

then land the app checkout. (`--allow-shrink` is for the seven joins.)
