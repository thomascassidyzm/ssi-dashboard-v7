# Pod-1 Welsh cuts, job #963 (27 Dec 2026)

Hand-written pieces for the South and North pod-1 turns that played as one long clip: `|` is a sentence break,
`/` a break inside a long sentence. Each cut sits in the middle of a measured silence in the recording itself, on
both the Welsh and the English side; a turn with no silence on one side stays whole. Nothing was recorded.
`@w`/`@e` name the second a pause sits at, where the text alone would have picked the wrong one.

`<course>.plan` is what was written, `<course>.json` the spans it became. They are folded into the course's span
file by `node tools/pods/pod-drill/merge-turn-cuts.cjs <course> <this dir>/<course>.json`, then wired with
`pieces/wire-staging.cjs --course=<course>`.
