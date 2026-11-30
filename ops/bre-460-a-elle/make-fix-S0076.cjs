#!/usr/bin/env node
'use strict';
// cs #464: Kai 30 Nov 10:38Z put seed 244 in scope ("fix whichever side is cleaner"). Seed 244 'Desket em eus kalz
// dija.' | 'J'ai déjà beaucoup appris.' ZUT-clashed with the live S0076L03 BUILD row 'kalz am eus desket dija' (same
// French). The cleaner side is S0076's: a third build line of a LEGO that keeps 2 builds + 6 uses, whereas 244 is a
// backbone seed sentence. So this one op deletes that build row; the expect is the live pre-check (refused on drift).
const path = require('path');
const cs = require(path.join(__dirname, '..', '..', 'services', 'shared', 'changeset.cjs'));
cs.write(path.join(__dirname, '..', 'bre-rebuild-374', 'cs', 'fix-S0076L03B03-zut-244.changeset.jsonl'),
  { id: 'bre_for_fra-464-fix-S0076L03B03', course: 'bre_for_fra', job: '#464', why: 'delete S0076L03 build row "kalz am eus desket dija" | "j\'ai déjà beaucoup appris": same French as seed 244 with a different Breton (ZUT); Kai 30 Nov 10:38Z', source: 'live read 26 Nov 02:22Z, re-checked live before apply' },
  [cs.op('phrase.delete', { phrase_id: 'bre_for_fra:S0076L03B03', expect: { known_text: "j'ai déjà beaucoup appris", target_text: 'kalz am eus desket dija' } })]);
