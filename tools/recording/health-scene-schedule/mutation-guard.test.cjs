// mutation-guard.test.cjs (cs #973): Aran's rule — a mutated word needs its trigger in the same item.
//   node --test tools/recording/health-scene-schedule/mutation-guard.test.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const g = require("./mutation-guard.cjs");

const lex = g.lexiconOf(["gofyn cymaint pob dydd galw gweld torchi'ch llawes"]);

test("a mutated opener with a known radical is found", () => {
  assert.deepStrictEqual(g.mutatedOpener("Ofyn", lex), { word: "ofyn", radical: "gofyn", kind: "soft" });
  assert.strictEqual(g.mutatedOpener("Bob dydd", lex).radical, "pob");
  assert.strictEqual(g.mutatedOpener("Gofyn", lex), null);
});

test("KEEP_AS_SPOKEN openers are never flagged", () => {
  assert.strictEqual(g.mutatedOpener("ddim yn siŵr", g.lexiconOf(["dim"])), null);
  assert.strictEqual(g.mutatedOpener("Faint ydy o?", g.lexiconOf(["maint"])), null);
});

test("standaloneCy: the radical introCy is the piece said alone; other introCy uses are not", () => {
  assert.strictEqual(g.standaloneCy({ cy: "ofyn", introCy: "gofyn" }), "gofyn");
  assert.strictEqual(g.standaloneCy({ cy: "dorchi'ch llawes", introCy: "torchi'ch llawes" }), "torchi'ch llawes");
  assert.strictEqual(g.standaloneCy({ cy: "fedra i", introCy: "mi fedra i" }), "mi fedra i");
  assert.strictEqual(g.standaloneCy({ cy: "wneith", introCy: "mi fydd" }), "wneith"); // a different word: Aran's call
  assert.strictEqual(g.standaloneCy({ cy: "gweld" }), "gweld");
});

test("MUTATED-STANDALONE refuses a mutated piece said alone, passes one with its radical as introCy", () => {
  const S = [{ builds: [
    { id: "x1", cy: "isio ofyn", pieces: [{ cy: "isio" }, { cy: "ofyn" }] },
    { id: "x2", cy: "isio ofyn", pieces: [{ cy: "isio" }, { cy: "ofyn", introCy: "gofyn" }] },
    { id: "x3", cy: "Wna i ddim", pieces: [{ cy: "Wna i ddim" }] }, // ARAN_KEPT_1204: said as spoken
  ] }];
  const errs = g.mutatedStandaloneErrors(S, ["gofyn isio"]);
  assert.strictEqual(errs.length, 1);
  assert.match(errs[0], /^MUTATED-STANDALONE x1#2 /);
});

test("Aran 2026-12-04: his kept spoken forms pass alone; 'fwya un' and 'ddofn' are refused alone", () => {
  const lexT = ["gwna gwnewch medrwch cynta pob amser dwywaith dydd mwya dofn dwfn cymrwch anadl buddugoliaeth y i mewn mi"];
  const alone = (id, cy, introCy) => ({ id, cy: "x " + cy, pieces: [{ cy: "x" }, { cy, ...(introCy ? { introCy } : {}) }] });
  const kept = ["bob amser", "ddwywaith y dydd", "Wna i ddim", "Fedrwch chi?", "Gynta", "Bob cam", "ddydd neu nos", "Wnewch chi"];
  assert.deepStrictEqual(g.mutatedStandaloneErrors([{ builds: kept.map((k, i) => alone("k" + i, k)) }], lexT), []);
  for (const k of kept) assert.strictEqual(g.mutatedStandaloneErrors([{ builds: [{ id: "b", cy: k, pieces: [{ cy: k }] }] }], lexT).length, 0, k);
  const errs = g.mutatedStandaloneErrors([{ builds: [alone("f", "fwya un"), alone("d", "ddofn")] }], lexT);
  assert.strictEqual(errs.length, 2);
  assert.match(errs[0], /f#2 .*'fwya'/);
  assert.match(errs[1], /d#2 .*'ddofn'/);
  assert.ok(!g.ARAN_KEPT_1204.has("fwya") && !g.ARAN_KEPT_1204.has("ddofn"));
});

test("Aran 2026-12-04: 'fwya un' -> 'mwya un' and 'ddofn' -> 'dofn' when said alone, and then pass", () => {
  assert.strictEqual(g.standaloneCy({ cy: "fwya un", introCy: "mwya un" }), "mwya un");
  assert.strictEqual(g.standaloneCy({ cy: "ddofn", introCy: "dofn" }), "dofn");
  const S = [{ builds: [
    { id: "f", cy: "x fwya un", pieces: [{ cy: "x" }, { cy: "fwya un", introCy: "mwya un" }] },
    { id: "d", cy: "x ddofn", pieces: [{ cy: "x" }, { cy: "ddofn", introCy: "dofn" }] },
  ] }];
  assert.deepStrictEqual(g.mutatedStandaloneErrors(S, ["mwya dofn"]), []);
});
