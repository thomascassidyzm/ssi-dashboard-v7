# cs #572·AR — component S1276L02C02 'yn hirach' (cym_nv2_for_eng), 2026-12-08

Follow-on to #544·AR (event 422edea6), which turned the component into 'yn hirach'. Both of its Welsh slots
are empty: target1 for Catrin (human_catrinlliar_cym_n) and target2 for Aran (human_aran_cym_n).

- **Find:** neither voice has an exact 'yn hirach' take. tools/recording/fill-same-words-gaps.cjs was run
  unchanged as a dry run, and it searches each voice's takes by spoken words. Catrin: 9,609 takes, 0
  matches; Aran: 11,506 takes, 0 matches. Those runs are in same-words-*-dryrun.json. GET
  /api/production/cym_nv2_for_eng/audio/by-text?text=yn hirach returned 404 for both roles. 'hirach' alone
  (S1275L01) is not a match, and its clips were not touched.
- **Link/card:** nothing was written. There is no take to link. The pin door (audio.update with
  rerecord_wanted/pin_top) needs a course_audio row, and this slot has none. Component rows are never
  phrase-plan lines either, so PINNED_PHRASE_LINES cannot draw them. The only door that needs no clip is a
  WANTED_PHRASE_SLOTS entry in services/voice-engine/booth-wanted-phrases.cjs (cs #907). That is a code
  change, and nobody has checked that it shows on Aran's or Catrin's booth, so it has not been built.
- **Verify:** ops/aran-ychydig-bach-yn-hirach-1208/fix.cjs --taught --cards was run unchanged. Catrin has 13
  matching lines and Aran has 13 (11 phrases + seed 1276 + LEGO S1276L02). S1276L02C02 is on neither card.

## Follow-up (Tom Y, 12-08): carded via WANTED_PHRASE_SLOTS (f815ba507)

The component is now in booth-wanted-phrases.cjs with a `pinReason`. It goes on 'Record these first' with the reason
'yn hirach — needed for launch' while its slot is empty: target1 for Catrin, target2 for Aran. A take there fills
only the empty slot (linkPhraseTake). booth-check.sh reads both booths through Popty's booth route. When it ran
after the deploy, both voices were served `phrase:cym_nv2_for_eng:S1276L02C02:<role>` as kind 'pinned', unrecorded,
and each booth home listed a `pinned.cym_nv2_for_eng` card at 0/1. The raw reads are in booth-*.json.
