# ara_eg_for_eng fix d/39e905a4: audio passes (cs #316)

The audio for the applied rows went through POST :3470/api/audio/render, then each answered clip was linked with
/api/production/ara_eg_for_eng/link-clip.

- **The asks:** asks.all.json holds 235 asks. Eight came back EXISTS_IN_LANGUAGE (409), which is final, so
  asks.pass1.json holds the remaining 227.
- **Ledgers:** real.passN.jsonl has one line per ask: role, text, slots, status, source (rendered or library),
  audioId, charsSpent and the link result. A link result of `linked:0` with `ok:true` means the slot already held
  that clip.
- **Unanswered asks:** a POPTY_RESTARTING (503) answer is "try later", not a refusal. The next pass re-asks only
  those (asks.pass4-left.json).
- **Scripts:** run.cjs is the runner and reports.cjs builds the held list and the P10 floor (p10-floor.json, one
  level up).
- **Pass 6 (9 Dec, 04:33-04:41Z):** the 82 asks in asks.pass4-left.json were sent once after the deploy drain cleared.
  76 were answered (55 rendered, 21 from the library), every answer was linked or already held, and 6 known asks came
  back EXISTS_IN_LANGUAGE, which is final. Spend: 1,016 Azure ar-EG characters and 0 Cartesia. real.pass6a-503.jsonl
  is an earlier attempt at 02:24Z that got 503 on all 82 asks and spent nothing: its wait loop misread the drain
  check under systemd. Listen page of all 141 rendered clips (passes 1, 4 and 6): d/78a284df.
