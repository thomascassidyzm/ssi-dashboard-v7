# Built-in-mic take cleanup (cs #5·AO, amended by #6·AO)

Catrin's 24 Nov session (1,754 takes, `catrin-2026-11-24-takes.tsv`, from `tools/audio/take-capture-record.cjs --rows`)
and Aran's 12 takes on 1 Dec were captured on "Default - Internal Mic" instead of the Blue Snowball (#969·AN).
Tom ruled post-process, not re-record. Nothing live is replaced until Tom picks a variant on the listening page:
https://watson.saysomethingin.app/k/ejIro_SZG_wgXGg2nMXnBb/d/9fd5ee52

## Chain (ffmpeg, applied to the untouched raw `raw/<uuid>.webm` in `ssi-audio-stage`, mono)
- gentle: `chain-gentle.txt` — highpass 80 Hz; afftdn with its noise profile learned from 0.02–0.35 s of lead-in
  silence (nr 24, nf −50, tracking); EQ towards the Snowball (+2.5 dB @800 Hz, −2 dB @2.6 kHz, +2 dB shelf >6 kHz).
- strong: `chain-full.txt` — gentle plus a second tracking pass (nr 12, nf −60).
- then Popty's own take mastering, unchanged: `services/audio-processor.cjs` `processRecordingBuffer` (`master.cjs`).

EQ came from octave-band speech levels, 20 Snowball takes (17 Nov) vs 20 built-in takes (24 Nov), same browser settings.
Aran's noise sits at 125–250 Hz, ~15 dB above Catrin's — a fixed noise floor (first attempt) barely touched it; the
lead-in noise profile fixes both.

## Measured (speech-to-noise, 50 ms frames, loud 30% vs quiet 10%, on the mastered mp3)
| | as served | gentle | strong |
|---|---|---|---|
| Catrin Snowball reference (17 Nov) | 48.6 | | |
| Catrin 24 Nov, 5 takes | 39–43 | 48–59 | 51–61 |
| Aran Snowball reference (9 Nov) | 51.6 | | |
| Aran 1 Dec, 4 takes | 33–40 | 46–54 | 48–57 |

## Bulk run, once Tom picks (not built yet)
- Guard: 1 of 45 sampled raws had a loud lead-in (−25 dB, 9027B218…); a take whose 0.02–0.35 s peak frame is above
  −45 dB must skip the profile and use tracking-only `afftdn=nr=20:nf=-60:tn=1`, else the profile eats the voice.
- Replacement: a fresh `mastered/<new uuid>.mp3` per take, old object kept; repoint the clip row through Popty's
  regeneration path (the same make-before-break the booth's re-record uses), through the load governor. No raw writes.
