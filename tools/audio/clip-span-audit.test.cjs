const { describe, it, expect } = require('vitest');
const { spanFact } = require('./clip-span-audit.cjs');
describe('provider spans compared with stored duration', () => {
  it('keeps absent and malformed timing evidence unmeasured', () => {
    for (const word_timings of [null, {}, { ends: [] }, { ends: [null] }]) {
      expect(spanFact({ duration_ms: 2000, word_timings }).spanStatus).toBe('unmeasured');
    }
  });
  it('allows one timestamp frame but reports a larger overrun without claiming a confirmed cut', () => {
    expect(spanFact({ duration_ms: 2000, word_timings: { ends: [2.08] } }).spanStatus).toBe('within-file');
    const fact = spanFact({ duration_ms: 2000, word_timings: { ends: [0.2, 2.4] } });
    expect(fact.spanStatus).toBe('span-past-file');
    expect(fact.overrunMs).toBe(400);
  });
});
