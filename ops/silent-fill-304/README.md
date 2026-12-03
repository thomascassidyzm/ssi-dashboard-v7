# ops/silent-fill-304 — cs #304·AO, 3 Dec 2026

Card 1 of #301·AO's decision cards (d/4555de7f), Kai YES 3 Dec 10:01Z: fill silent practice slots in deu/ara/zho/spa_for_eng.
Library first, else one render in each role's live Cartesia cast voice (Popty `voice-config/resolved`: deu Viktoria/Nico,
ara Maryam/Hassan, zho Shuwen/Hao, spa Maite/Thiago, English Tom-006). No text written, nothing deleted, no xAI.

- `plan.py plan|precheck|hold` → `live/slots.json` from fresh `../silent-fill-694/dump-course.py` dumps (files only). Own planner
  because `../silent-fill-694/plan.py` has a fixed course list without deu/zho/spa. Holds: deu seeds >300 (brief), known-only rows,
  S0057L02U08 + S0095L01U10 (card 3 rewords them, Kai 3 Dec).
- `run.sh`: ara then deu through `../silent-fill-694/fill.cjs` unchanged, 60 slots/role a batch, fresh dump + precheck + 3-writer cap each batch.
- `rerecord.sh`: slots refused EXISTS_IN_LANGUAGE (words only in Azure, other courses) recorded once in the Cartesia voice with
  Kai's approval (seat-verified), Kai's room 3 Dec; Azure clips stay. spa S0182L02U15 the same way (results/rerecord-spa_for_eng.jsonl).
- `results/*.jsonl`: one record per slot — the ONLY record of clip ids and characters (not regenerable). `relink-*`: two links that
  hit a DB statement timeout, re-linked once fill-only with the same clip.
- `readback.py <dumps>` → `live/readback.json`; `listen_spec.py` → the sample page.

Live BEFORE (target rows silent, played rows): deu 246 (244 in seeds 1-300), ara 62, zho 2, spa 1.
Outcome: 616 slots filled, every one MATCH on a fresh read-back — 610 rendered, 6 library; 24,516 Cartesia chars.
AFTER on the original rows: 0 silent target slots in card scope. Held/listed: deu 2 rows >300 + 3 known >300, ara 1 known
(S0345L02B01), spa 1 known (S0108L01B05). The card-3 rows were filled meanwhile by another job.
22 deu rows silent on the AFTER read are NEW rows (not in the pre-list) written today by the card 3 / card 7 jobs; theirs to record.
Listening page (41 clips, UNHEARD): https://watson.saysomethingin.app/k/nvUdJiHIkkI-dY96GCX9j3/d/4056777a
