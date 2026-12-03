# ops/326-spa-mx-seed653 — spa_mx_for_eng S0653L01 English → polite usted (cs #326, Kai YES 3 Dec 11:29Z)

Live read 3 Dec ~11:30Z (`live-653.json`, script-view, presentation route). Seed "Do you mind madam?" / "¿Le importa, señora?".
**Clash found:** "does it matter to you?" already prompts "¿te importa?" (S0190L02B02) and "do you mind if…" prompts "te importa" (S0190, S0281), so bare "to you" would break one-prompt-one-form.
The course marks usted in the English with sir/madam (S0642L02 "you feel, madam"→se siente, S0643L01 "do you want, sir"→quiere usted, S0645 "to help you, madam"→ayudarle). So the LEGO is **"does it matter to you, madam"** (Kai said "to you"; ", madam" added by that convention).

## Applied (Kai-signed edit door, agent kai-326-seed653)
- text batch **6eb4ec4b**: LEGO + components JSON, tile C01 "to her"→"to you, madam", B01 (and the debut row, which follows the LEGO), U03 "does it matter to you today, madam?".
- links batch **d3985602**: known clips for LEGO/B01 (library 02cfb769), C01 (6ec9f375), U03 (864a208c), intro presentation (d8593a10).
- Intro text was "The Spanish for: 'does it matter to her', is:" → now 'does it matter to you, madam'.
- Renders: 143 chars (13+35+95); 'does it matter to you, madam' came from the library. Edit events 059eb6d8, 89d27e3d, 807de481 (18dea7f9 = library bind). The render answer does not name the voice, so Tom-006 is NOT confirmed.
- KEPT as "her": B02 "it doesn't matter to her", B03 "yes, it matters to her", U01, U02 (third-person statements, Spanish gives no usted cue). U05 "do you mind, madam?" already right. No later seed reuses "le importa" except S0176 "it matters to him" (distinct prompt).

## Read-back
10/10 rows planned text, all 3 slots present (0 silent); components JSON + presentation text match. Listening page (UNHEARD): https://watson.saysomethingin.app/k/aCEVmwcx6bKxSn8_AsMYkX/d/536f8598
## Undo
`edit-batch {"undo_file":"<name>","apply":true}` newest first: 2026-12-03T11-36-23-525Z-d3985602….json then 2026-12-03T11-36-15-033Z-6eb4ec4b….json (`applied/`).
