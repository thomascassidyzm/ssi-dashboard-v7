# cs #328 — spa_for_zho 2 silent intros → Cartesia zh f9a4b3a6 (Kai YES 3 Dec 11:31Z)

Pre-check (live, /api/production/spa_for_zho/seeds): both LEGOs had presentation_audio_id null. 32 chars total, 2 renders, 0 refusals.
Course-wide intro voice setting NOT changed; voiceId passed on these 2 calls only.

| LEGO | known|target | intro text | clip id | chars |
|---|---|---|---|---|
| S0051L03 | 朋友 / amigo | 西班牙语里。「朋友」。是： | 21c75a2a-b573-471b-bb4d-66370070cb89 | 13 |
| S0122L02 | 好 / buena | 西班牙语里。「好」。如「好主意」。是： | 303b8d91-b824-4944-a05a-40384d7632c6 | 19 |

Render route bound the slots (legoLinked true; events b94c79d0, dc608dd5); read-back confirms both presentation_audio_id are those clips.
Voice read-back via clip-voices not run; voice is the explicit f9a4b3a6 passed and accepted. Listening (UNHEARD): https://watson.saysomethingin.app/k/8RNIwGiBGMvlWxfW3bqEwX/d/cbc6a06a
