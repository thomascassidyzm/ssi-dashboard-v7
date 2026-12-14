# deu_at_for_eng target-2 Sascha clone fill (Kai GO 2026-12-14 11:25Z)

Shared scratch for the chain of jobs doing this fill.

- `slots-2026-12-14.json` — every target2 slot as read from Popty `GET /api/production/deu_at_for_eng/seeds?status=all`
  (13:44Z): `[kind, id (seed number | lego id | phrase id), target_text, target2_audio_id|null]`. Component phrases excluded.
  13,755 slots, 84 empty, 12,425 distinct texts, 302,530 characters if every text rendered.
- Done by link 1: course voice_config target2 → `elevenlabs_LdBQdW1Js3e0AfHdfPRf` (eleven_v4_turbo, stability 1, speed 1;
  Hermann kept as previousVoice); Voice Lab cast deu_at/phrase/m rank 0 → the clone (displaced cartesia_57a3a9e0…);
  one real render: seed 108 target2, audio 00ff81ff-7e5b-404b-af94-5a651576a5d8, 60 chars (the route linked the empty slot itself).
