# English practise pronunciation — #411·AP

Scope: item 1, the three-variant listening page. The word rule and batch repair
are item 2 and will be dispatched as a separate job under #346·AO.

Assumption: the audio commission is the operative task; the quoted support-room
message contains no audio instruction.

## Prior work read

- #361·AP failed before producing an answer; no work to reuse.
- #359·AP reported the forum complaint but explicitly did not listen to a clip.
  Its 386 figure came from a nightly database copy, and its course subtotals
  (169 + 117 + 97) sum to 383. Treat these as leads, not a verified repair count.
- #466 checked 543 Welsh text rows on 27 October (211 north, 332 south), not
  543 independently verified faulty recordings.
- #273·AL provides the existing pattern: audition, per-word `since`, re-record
  through Popty, and check the served recordings. Preserve its Frisian rule.

## Progress

- Read the committed pronunciation rules and Popty trial-render client.
- Live Popty read of cym_nv2_for_eng: 211 matching seed/LEGO/phrase slots,
  211 distinct linked clip IDs. This is an inventory, not an audible diagnosis.
- Live Popty read of spa_for_eng: 422 matching slots, 419 distinct linked IDs,
  no silent matching slots. All three sample rows match their text and IDs.
- Current Spanish cast resolves to Tom-006 for known-side prompts and
  Charlotte for presentation; both voices are included in the audition.
- Rendered 18 successful trial clips through the unchanged committed Popty
  render client: 3 lines × 3 variants × 2 voices, 656 characters spent.
- Captured the three current linked takes. Published a nine-card listening
  page with the current recordings and six A/B/C comparisons:
  https://watson.saysomethingin.app/k/eAc-mzEeFQ5QqYPr1zxm_v/d/ad739241
- Verified all saved audio with ffprobe. The public page returned HTTP 200
  without authentication in a fresh browser; all nine audio players loaded
  and advanced during playback. No page errors or horizontal overflow at
  390 × 844. Inspected the saved phone screenshot.
- Listening choices checked at 14:04:40 UTC: no answers and no submission.
- No course text, clip links, production rules or live recordings changed.

## Remaining

Item 1 is complete. Commit and push these artefacts, then dispatch the exact
continuation in `next-job.md` as this job's final action. The dispatch receipt
and next job reference will be in #411·AP's final report and Command Surface.

Explicit gaps: no audible pronunciation judgement or chosen winner; no word
rule or batch re-record yet. Inventory remains incomplete for German,
Spanish Mexico and Welsh South (the initial multi-course read stopped when
Spanish Spain returned HTTP 500; Spain succeeded on retry). The current
baseline speakers were not identified by the API reads. None of these gaps
has been filled with assumptions or a nightly database copy.
