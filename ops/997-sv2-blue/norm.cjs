// cs #237: Welsh comparison keys. exact = case/punctuation/apostrophe-insensitive; near = also contraction- and
// mutation-insensitive (dw i'n == dw i yn; fy nhad == fy tad; i ddysgu == i dysgu). Deliberately loose: near
// is a flag for a human, not a verdict.
const exact = (t) => String(t || '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ')
  .replace(/\s+'/g, " '").replace(/'(?=\s|$)/g, '').replace(/\s+/g, ' ').trim();
const CONTR = { "'n": 'yn', "'r": 'y', "'m": 'fy', "'w": 'ei', "'i": 'ei', "'th": 'dy', "'u": 'eu', "'ch": 'eich', "'ma": 'yma', "'na": 'yna' };
function radical(w) {
  if (['y', 'yr', 'r'].includes(w)) return 'Y';
  const m = w.match(/^(ngh|mh|nh|ng|ph|th|ch|dd|ll|rh|c|g|p|b|t|d|m|f|l|r|h(?=[aeiouwyâêîôûŵŷ]))?(.*)$/);
  const C = { ngh: 'K', ng: 'K', ch: 'K', c: 'K', g: 'K', mh: 'P', ph: 'P', p: 'P', b: 'P', m: 'P', f: 'P',
    nh: 'T', th: 'T', t: 'T', d: 'T', dd: 'T', n: 'T', ll: 'L', l: 'L', rh: 'R', r: 'R', h: 'K' }[m[1]];
  // soft-mutated g (gwneud -> wneud) and h- before a vowel drop to the bare vowel: class K too
  return (C || (/^[aeiouwyâêîôûŵŷ]/.test(w) ? 'K' : '')) + (C ? m[2] : w);
}
const near = (t) => exact(t).replace(/\bdwi\b/g, 'dw i').replace(/(\S)'(n|r|m|w|i|th|u|ch|ma|na)\b/g, "$1 '$2").split(' ')
  .map((w) => CONTR[w] || w).join(' ').split(' ').map((w) => (w === "n" ? 'yn' : w)).map(radical).join(' ');
const tokens = (t) => exact(t).split(' ');
module.exports = { exact, near, tokens };
