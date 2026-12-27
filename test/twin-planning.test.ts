// test/twin-planning.test.ts — ADR 0036: the bake-length planning figure. It is a POWER statement;
// validity never reads it.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ticksToDetect, ticksToDetectLimit, rollbackTickFloor } from '../per-shard/twin-planning';
import { initPairedBet, updatePairedBet, pairedBetWealth, PAIRED_BET_MAX_FRACTION } from '../detectors/_paired-bet';
import { lcg } from './_seeded';

test('sign: 0.2 excess at alpha 0.05 is ln(20) / 0.08 ticks', () => {
  const got = ticksToDetect({ kind: 'sign', excessProbability: 0.2, tieRate: 0, alpha: 0.05 });
  assert.ok(Math.abs(got - Math.log(20) / 0.08) < 1e-9, `${got}`);
});

test('sign: ties stretch the bake by 1 / (1 − tieRate)', () => {
  const a = ticksToDetect({ kind: 'sign', excessProbability: 0.2, tieRate: 0, alpha: 0.05 });
  const b = ticksToDetect({ kind: 'sign', excessProbability: 0.2, tieRate: 0.5, alpha: 0.05 });
  assert.ok(Math.abs(b - 2 * a) < 1e-9);
});

test('rate: share 0.5, odds 2, 20 bad events per tick at alpha 0.05 is ~20.35 ticks', () => {
  const got = ticksToDetect({ kind: 'rate', canaryShare: 0.5, oddsRatio: 2, badEventsPerTick: 20, alpha: 0.05 });
  assert.ok(Math.abs(got - 20.35) < 0.1, `${got}`);
});

test('no effect plans an infinite bake', () => {
  assert.equal(ticksToDetect({ kind: 'sign', excessProbability: 0, tieRate: 0, alpha: 0.05 }), Infinity);
  assert.equal(ticksToDetect({ kind: 'rate', canaryShare: 0.5, oddsRatio: 1, badEventsPerTick: 20, alpha: 0.05 }), Infinity);
});

test('sign: the simulated median crossing tick lies within [0.8x, 3x] of the plan', () => {
  const plan = ticksToDetect({ kind: 'sign', excessProbability: 0.2, tieRate: 0, alpha: 0.05 });
  const rng = lcg(31);
  const ticks: number[] = [];
  for (let r = 0; r < 400; r++) {
    let s = initPairedBet();
    for (let t = 1; t <= 2000; t++) {
      s = updatePairedBet(s, { lo: 0, hi: 1, nullMean: 0.5 }, rng() < 0.7 ? 1 : 0);
      if (pairedBetWealth(s) >= 20) { ticks.push(t); break; }
    }
  }
  ticks.sort((a, b) => a - b);
  const median = ticks[Math.floor(ticks.length / 2)];
  assert.ok(median >= 0.8 * plan && median <= 3 * plan, `median ${median}, plan ${plan}`);
});

test('inputs out of range throw', () => {
  assert.throws(() => ticksToDetect({ kind: 'sign', excessProbability: 0.6, tieRate: 0, alpha: 0.05 }), RangeError);
  assert.throws(() => ticksToDetect({ kind: 'rate', canaryShare: 0, oddsRatio: 2, badEventsPerTick: 20, alpha: 0.05 }), RangeError);
});

test('ADR 0038: marginOddsRatio moves the null share; 1 reproduces ADR 0036; it must lie in [1, oddsRatio)', async () => {
  const { ticksToDetect } = await import('../per-shard/twin-planning');
  const base = { kind: 'rate' as const, canaryShare: 0.5, oddsRatio: 2, badEventsPerTick: 12.2, alpha: 0.025 };
  assert.equal(ticksToDetect(base), ticksToDetect({ ...base, marginOddsRatio: 1 }));
  assert.ok(ticksToDetect({ ...base, marginOddsRatio: 1.2 }) > ticksToDetect(base));
  assert.equal(ticksToDetect({ ...base, marginOddsRatio: 2 }), Infinity); // no effect beyond the margin
  assert.throws(() => ticksToDetect({ ...base, marginOddsRatio: 2.5 }), /marginOddsRatio/);
  assert.throws(() => ticksToDetect({ ...base, marginOddsRatio: 0.9 }), /marginOddsRatio/);
});

// ── the tick floor and the traffic limit (plan 2026-12-26-twin-tick-floor-h) ─────────────────────────

test('floor: one tick multiplies the wealth by at most 1 + FRACTION·(1 − m)/m, whatever the observations', () => {
  const rng = lcg(7);
  for (const m of [0.5, 0.3, 0.7]) {
    const cap = 1 + (PAIRED_BET_MAX_FRACTION * (1 - m)) / m;
    for (const draw of [() => 1, () => rng(), () => (rng() < 0.9 ? 1 : 0)]) {
      let s = initPairedBet();
      for (let t = 1; t <= 60; t++) {
        s = updatePairedBet(s, { lo: 0, hi: 1, nullMean: m }, draw());
        assert.ok(s.log_K <= t * Math.log(cap) + 1e-9, `m ${m}, tick ${t}: log wealth ${s.log_K} over ${t * Math.log(cap)}`);
      }
    }
  }
});

test('floor: rollbackTickFloor is ceil(ln threshold / ln 1.5) at the equal split: 8, 10, 11 at thresholds 20, 40, 60', () => {
  assert.equal(rollbackTickFloor({ threshold: 20, nullMean: 0.5 }), 8);
  assert.equal(rollbackTickFloor({ threshold: 40, nullMean: 0.5 }), 10);
  assert.equal(rollbackTickFloor({ threshold: 60, nullMean: 0.5 }), 11);
  // a larger null mean (a rate margin, ADR 0038) lowers the cap's reach and raises the floor
  assert.ok(rollbackTickFloor({ threshold: 40, nullMean: 0.55 }) > 10);
  // a null mean of 1 leaves nothing to bet on
  assert.equal(rollbackTickFloor({ threshold: 40, nullMean: 1 }), Infinity);
  assert.throws(() => rollbackTickFloor({ threshold: 1, nullMean: 0.5 }), RangeError);
  assert.throws(() => rollbackTickFloor({ threshold: 40, nullMean: 0 }), RangeError);
});

test('limit: ticksToDetect is non-increasing in bad events per tick and converges to ticksToDetectLimit', () => {
  for (const oddsRatio of [1.2, 1.5, 2, 5]) {
    const base = { kind: 'rate' as const, canaryShare: 0.5, oddsRatio, alpha: 0.025 };
    const limit = ticksToDetectLimit(base);
    let prev = Infinity;
    for (const e of [1, 3, 10, 30, 100, 1e3, 1e4, 1e6, 1e9]) {
      const got = ticksToDetect({ ...base, badEventsPerTick: e });
      assert.ok(got <= prev + 1e-9, `odds ${oddsRatio}: ${got} at e ${e} after ${prev}`);
      assert.ok(got >= limit - 1e-9, `odds ${oddsRatio}: ${got} at e ${e} under the limit ${limit}`);
      prev = got;
    }
    assert.ok(Math.abs(prev - limit) / limit < 0.01, `odds ${oddsRatio}: ${prev} at 1e9 against the limit ${limit}`);
  }
});

test('limit: at the equal split and threshold 40 the limit is 83.0, 38.8 and 24.1 ticks for x1.2, x1.5 and x2', () => {
  const at = (oddsRatio: number): number => ticksToDetectLimit({ kind: 'rate', canaryShare: 0.5, oddsRatio, alpha: 0.025 });
  assert.ok(Math.abs(at(1.2) - 83.0) < 0.1, `${at(1.2)}`);
  assert.ok(Math.abs(at(1.5) - 38.8) < 0.1, `${at(1.5)}`);
  assert.ok(Math.abs(at(2) - 24.1) < 0.1, `${at(2)}`);
  // so a x1.2 regression cannot be planned inside a 60-tick bake at any traffic
  assert.ok(at(1.2) > 60);
});

test('limit: the smallest odds ratio plannable inside 60 ticks is 1.23, 1.29 and 1.33 at thresholds 20, 40, 60', () => {
  const smallest = (threshold: number): number => {
    let lo = 1.0001, hi = 5;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (ticksToDetectLimit({ kind: 'rate', canaryShare: 0.5, oddsRatio: mid, alpha: 1 / threshold }) <= 60) hi = mid; else lo = mid;
    }
    return hi;
  };
  assert.ok(Math.abs(smallest(20) - 1.228) < 0.005, `${smallest(20)}`);
  assert.ok(Math.abs(smallest(40) - 1.291) < 0.005, `${smallest(40)}`);
  assert.ok(Math.abs(smallest(60) - 1.330) < 0.005, `${smallest(60)}`);
});

test('limit: a sign metric has no traffic input, so its limit is its plan; the margin argument carries through', () => {
  const sign = { kind: 'sign' as const, excessProbability: 0.2, tieRate: 0, alpha: 0.05 };
  assert.equal(ticksToDetectLimit(sign), ticksToDetect(sign));
  const rate = { kind: 'rate' as const, canaryShare: 0.5, oddsRatio: 2, alpha: 0.025 };
  assert.ok(ticksToDetectLimit({ ...rate, marginOddsRatio: 1.2 }) > ticksToDetectLimit(rate));
  assert.equal(ticksToDetectLimit({ ...rate, oddsRatio: 1 }), Infinity);
});

test('floor <= limit: no plan promises a rollback before the floor', () => {
  // x − x²/2 <= ln(1 + x), so the planner's growth never exceeds ln of the cap's factor
  for (const threshold of [20, 40, 60]) for (const oddsRatio of [1.2, 1.5, 2, 5, 1e6]) {
    const limit = ticksToDetectLimit({ kind: 'rate', canaryShare: 0.5, oddsRatio, alpha: 1 / threshold });
    assert.ok(rollbackTickFloor({ threshold, nullMean: 0.5 }) <= Math.ceil(limit), `threshold ${threshold}, odds ${oddsRatio}: floor over limit ${limit}`);
  }
});
