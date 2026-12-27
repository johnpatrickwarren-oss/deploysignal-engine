# Plan H — the twin's tick floor: state it, test it, plan with it

- **Date:** 2026-12-26. **Repo:** deploysignal-engine, `main` = `81da9af` (`v0.16.0-pre` + ADR 0042's
  rejected module). Independent of DeploySignal Plans N, E, F; Plan G quotes this plan's numbers.
- **Branch:** `wt/twin-tick-floor`. PR against `main`, not merged.
- **Changes no detector, no null, no threshold.** Two planning helpers, their tests, a docstring, and
  a wiki concept page.
- **Build and test:** `npm test` (= `tsc && node --test dist/test/*.test.js`). Measured 2026-12-26 at
  `81da9af` on Node 22.24 in a cloud sandbox: 516 tests, 514 pass, 0 fail, 2 skipped (the two Tessera
  lockstep tests). `dist/` is committed in this repo: rebuild it and commit it with the change.

## The finding

Every twin kind feeds `updatePairedBet` one observation in [0, 1] per tick. The bet is capped at
`PAIRED_BET_MAX_FRACTION / (nullMean − lo)` (`detectors/_paired-bet.ts:38,44-51`), so one tick
multiplies the rollback wealth by at most `1 + ½·(1 − m)/m`: 1.5 at the equal split's null mean ½.
Three consequences follow from the code alone.

1. **A hard floor.** No session rolls back before tick `⌈ln(threshold) / ln 1.5⌉` at m = ½:
   8, 10 and 11 ticks at thresholds 20, 40 and 60 (one, two and three metrics at α 0.05). The bet
   starts at λ = 0 (`pairedBetLambda`, `:54`, with no past), so at m = ½ exactly the first reachable
   tick is one later. For the `sign` kind m is ½ on every tick. For the `rate` kind m is the tick's
   observed traffic share, so the bound is a product over ticks and moves by a tick when the split
   wobbles. The real-service cells sit on it: `AB-lat30` 20/20 at tick 11 (`sign`, threshold 40),
   `AB-reset-nr` at ticks 11–12 (`rate`, threshold 60).
2. **A traffic limit.** `growthPerTick` (`per-shard/twin-planning.ts:29-33`, called at `:59`) is
   `λ·μ − λ²·m2/2` with `m2 = share·(1 − share)/e + μ²`. As bad events per tick `e` grow, `m2 → μ²`
   and λ pins at the cap, so ticks-to-detect falls to `ln(1/α) / (λmax·μ − λmax²·μ²/2)` and no
   further. At the equal split: 83, 39 and 24 ticks for ×1.2, ×1.5 and ×2 at threshold 40. The
   real-service cells sit near it: ×1.5 at median tick 40 (planner 44), ×2 at ticks 25–26, both at
   about 6 bad events per arm per tick. Ten and a hundred times that traffic move the exploratory
   medians below by at most 4 ticks.
3. **Hence a smallest detectable regression per bake.** Inside 60 ticks the rate kind cannot be
   planned to reject below an odds ratio of 1.23, 1.29 or 1.33 at thresholds 20, 40 and 60, at any
   traffic. More requests do not shorten a twin bake; more ticks do.

Exploratory run, **unregistered**, 2026-12-26, engine `81da9af` through `dist/`: median rollback tick
for the rate kind's rollback side at threshold 40 and 6 / 60 / 600 bad events per arm per tick —
×1.2: 108 / 87 / 85; ×1.5: 44 / 41 / 40; ×2: 26 / 26 / 25; a canary failing every request: 11 / 11 / 11.
Script and output in the appendix. These numbers are disclosed, not cited: Task 2's tests are
deterministic and carry the claim.

Not a defect to repair here. The cap is what bounds the damage of one bad tick, which is why a
within-tick burst on one arm cannot roll a deploy back alone. The appendix script also feeds the same
primitive one observation per bad event: ×1.5 in 2 ticks at 60 events per arm per tick, and no such
bound. Whether DeploySignal wants shorter ticks is a consumer decision (Plan G records it as open).

## Task 1 — two helpers in `per-shard/twin-planning.ts`

- `rollbackTickFloor({ threshold, nullMean })`: `⌈ln(threshold) / ln(1 + PAIRED_BET_MAX_FRACTION·(1 − nullMean)/nullMean)⌉`.
  Import the constant from `detectors/_paired-bet`; do not restate 0.5. `ticksToDetect` restates it
  today (`:59`, `0.5 / nullShare`): replace that literal with the constant in the same commit.
- `ticksToDetectLimit(input)`: `ticksToDetect` at `badEventsPerTick → ∞` in closed form (rate), and
  `ticksToDetect` itself (sign, which has no traffic input).
- File docstring: the two consequences above, in two sentences each. Library boundary (ADR 0033)
  unchanged: both are pure functions of their arguments.

## Task 2 — tests first (`test/twin-planning.test.ts`, `test/twin-gate.test.ts`)

- **Floor, deterministic.** For thresholds 20, 40, 60 at `canaryWeight` 0.5: a session fed the most
  adverse sign observations (canary worse on every tick) returns `extend` on every tick before
  `rollbackTickFloor` and `rollback` by `rollbackTickFloor + 1`. Same for a rate metric fed
  `canaryEvents = e, controlEvents = 0`.
- **Limit.** `ticksToDetect` is non-increasing in `badEventsPerTick` over 1 … 1e9 and at 1e9 is within
  1% of `ticksToDetectLimit`. At odds ratio 1.2, share 0.5, α 0.025 the limit exceeds 60.
- **Floor ≤ planner.** For every planned cell in the two tests above, `rollbackTickFloor ≤
  ticksToDetectLimit`.

## Task 3 — CHANGELOG and wiki

- `CHANGELOG.md` `## Unreleased`: the two helpers. No release tag unless DeploySignal consumes them.
- Wiki `stats/pages/twin-tick-floor.md` (type `concept`): what it is, what it is not (not a validity
  finding), when it applies (every twin kind; `m = ½` figures need the equal split), when it breaks
  (a rate margin raises the null mean and lowers the cap's reach). `checks:` on
  `PAIRED_BET_MAX_FRACTION = 0.5` and on `Math.min(mu / m2, lamMax)`. Sources: the two engine files,
  the two test files, `conversation 2026-12-26`. Index line, `log.md` entry, a WORKLIST row.
  Discuss before writing (SCHEMA §7).

## Task 4 — optional, John's call: register the control-source illustration

The post (option 3) states a mechanism: the same e-process holds its level against a concurrent
randomized control and loses it against the service's own past. The real-telemetry studies carry
that claim (0.909, 0.149, 0.000). The appendix's first script isolates it on one generator: the
engine's `stepTwinGate` with the control arm swapped for the previous hour or the same minute
yesterday. Three choices:

1. Register it as T1 study `2026-12-control-source` (registration alone first, the exploratory table
   disclosed in §0, then the harness, R = 10,000). The post may then cite it.
2. Leave it unregistered; the post labels it an illustration and links the script. **Recommended:**
   the claim already rests on three real substrates, and a synthetic study adds a fourth-tier point.
3. Drop it from the post.

## Report back

PR URL and number, suite counts, the floor and limit values the tests assert, and anything not done.

---

## Appendix A — exploratory script 2: detection floor (`sim2_detection_floor.cjs`)

Run as `node sim2_detection_floor.cjs <path to the engine repo>`.

```js
// Sim 2 — how fast can the twin's rate kind roll back, as traffic grows?
// Rollback side of the engine's rate kind (twinScore: x = b_c/(b_c+b_k), null = traffic share) through
// the engine's own updatePairedBet, threshold 2/0.05 = 40 (the T3 studies' two-metric Bonferroni).
// Beside it, the SAME primitive fed one observation per bad event (x = 1 if that bad event was the
// canary's, null = the tick's traffic share). The per-event feed is valid only if bad events land on
// arms independently of each other (no bursts); the per-tick feed needs no such premise.
'use strict';
const path = require('path');
const enginePath = process.argv[2];
const { initPairedBet, updatePairedBet } = require(path.join(enginePath, 'dist/detectors/_paired-bet.js'));
const { initTwinGate, stepTwinGate } = require(path.join(enginePath, 'dist/per-shard/twin-gate.js'));
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function normal(u) { let a = 0; while (a === 0) a = u(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * u()); }
function poisson(u, lam) { if (lam > 50) { const x = Math.round(lam + Math.sqrt(lam) * normal(u)); return x < 0 ? 0 : x; } const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= u(); } while (p > L); return k - 1; }
const LOG_THR = Math.log(40), MAXT = 240;
function median(a) { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }

// equivalence check: the direct feed reproduces stepTwinGate's rollbackE tick for tick
(function check() {
  const u = rng(7); const cfg = { metrics: [{ id: 'e', kind: 'rate', worse: 'higher', tolerance: 0.5 }], alphaRollback: 0.05, alphaProceed: 1e-12, alphaSrm: 1e-12, canaryWeight: 0.5, maxTicks: 60 };
  let g = initTwinGate(cfg), s = initPairedBet(), worst = 0;
  for (let t = 0; t < 30; t++) {
    const cT = 6000 + poisson(u, 20), kT = 6000 + poisson(u, 20), cE = poisson(u, 9), kE = poisson(u, 6);
    const r = stepTwinGate(cfg, g, { canaryRequests: cT, controlRequests: kT, observations: { e: { canaryEvents: cE, canaryTotal: cT, controlEvents: kE, controlTotal: kT } } }); g = r.state;
    if (cE + kE > 0) s = updatePairedBet(s, { lo: 0, hi: 1, nullMean: cT / (cT + kT) }, cE / (cE + kE));
    worst = Math.max(worst, Math.abs(Math.log(r.decision.metrics[0].rollbackE) - s.log_K));
  }
  console.log('equivalence check vs stepTwinGate: max |log wealth difference| over 30 ticks =', worst.toExponential(2));
})();

console.log('\nerr/arm/tick\todds\tper-tick: median tick (share by 60)\tper-event: median tick (share by 60)\toracle SPRT ticks');
for (const base of [0.6, 6, 60, 600]) for (const psi of [1.2, 1.5, 2, 5, 1e6]) {
  const R = base >= 600 ? 200 : base >= 60 ? 400 : 1000; const u = rng(42 + Math.round(base * 10) + Math.round(Math.min(psi, 99) * 100));
  const tickHit = [], evHit = []; let tick60 = 0, ev60 = 0;
  const lamC = psi >= 1e6 ? base * 1000 : base * psi; // "1e6": canary fails every request (1000x the base rate at 0.1% errors)
  for (let r = 0; r < R; r++) {
    let a = initPairedBet(), b = initPairedBet(), ta = Infinity, tb = Infinity;
    for (let t = 1; t <= MAXT && (ta === Infinity || tb === Infinity); t++) {
      const cE = poisson(u, lamC), kE = poisson(u, base), e = cE + kE; if (e === 0) continue;
      if (ta === Infinity) { a = updatePairedBet(a, { lo: 0, hi: 1, nullMean: 0.5 }, cE / e); if (a.log_K >= LOG_THR) ta = t; }
      if (tb === Infinity) {
        // feed events in random order within the tick
        let c = cE, k = kE;
        while (c + k > 0 && tb === Infinity) { const isC = u() < c / (c + k); if (isC) c--; else k--; b = updatePairedBet(b, { lo: 0, hi: 1, nullMean: 0.5 }, isC ? 1 : 0); if (b.log_K >= LOG_THR) tb = t; }
      }
    }
    tickHit.push(ta); evHit.push(tb); if (ta <= 60) tick60++; if (tb <= 60) ev60++;
  }
  const q = lamC / (lamC + base); const kl = q * Math.log(q / 0.5) + (1 - q) * Math.log((1 - q) / 0.5);
  const oracle = LOG_THR / ((lamC + base) * kl);
  const f = (x) => (x === Infinity ? '>240' : String(x));
  console.log([base, psi >= 1e6 ? 'all fail' : 'x' + psi, f(median(tickHit)) + ' (' + (tick60 / R).toFixed(2) + ')', f(median(evHit)) + ' (' + (ev60 / R).toFixed(2) + ')', oracle < 1 ? '<1' : oracle.toFixed(1)].join('\t'));
}
```

Output (2026-12-26, engine `81da9af`, Node 22.24):

```
equivalence check vs stepTwinGate: max |log wealth difference| over 30 ticks = 1.11e-16

err/arm/tick	odds	per-tick: median tick (share by 60)	per-event: median tick (share by 60)	oracle SPRT ticks
0.6	x1.2	>240 (0.03)	>240 (0.03)	675.4
0.6	x1.5	188 (0.14)	160 (0.16)	122.1
0.6	x2	53 (0.57)	42 (0.69)	36.2
0.6	x5	16 (1.00)	6 (1.00)	4.2
0.6	all fail	11 (1.00)	1 (1.00)	<1
6	x1.2	108 (0.06)	84 (0.32)	67.5
6	x1.5	44 (0.93)	17 (0.99)	12.2
6	x2	26 (1.00)	5 (1.00)	3.6
6	x5	14 (1.00)	1 (1.00)	<1
6	all fail	11 (1.00)	1 (1.00)	<1
60	x1.2	87 (0.00)	9 (1.00)	6.8
60	x1.5	41 (1.00)	2 (1.00)	1.2
60	x2	26 (1.00)	1 (1.00)	<1
60	x5	14 (1.00)	1 (1.00)	<1
60	all fail	11 (1.00)	1 (1.00)	<1
600	x1.2	85 (0.00)	2 (1.00)	<1
600	x1.5	40 (1.00)	1 (1.00)	<1
600	x2	25 (1.00)	1 (1.00)	<1
600	x5	14 (1.00)	1 (1.00)	<1
600	all fail	11 (1.00)	1 (1.00)	<1
```

## Appendix B — exploratory script 1: one e-process, three controls (`sim1_same_math_two_nulls.cjs`)

Run as `node sim1_same_math_two_nulls.cjs <path to the engine repo> 2000`. Deterministic seeds; two runs on
2026-12-26 gave identical tables. About two minutes.

```js
// Sim 1 — "same e-process, two sources of the null".
// The engine's own stepTwinGate (rate kind, canaryWeight 0.5, alpha 0.05, 60-tick bake) is run on a
// service with NO deploy effect at all. Only the control changes:
//   twin      : control = a concurrent arm, each request routed 50/50 at random
//   prev-hour : control = the same service, 60 ticks earlier        (before/after)
//   prev-day  : control = the same service, same minute yesterday   (seasonally matched before/after)
// World: request rate has a diurnal cycle; log error-probability = diurnal term + AR(1) drift with
// stationary sd `sigma` and one-tick autocorrelation `phi`. sigma = 0 is a perfectly stationary
// service (after the diurnal term is matched by prev-day).
'use strict';
const path = require('path');
const enginePath = process.argv[2];
const { initTwinGate, stepTwinGate } = require(path.join(enginePath, 'dist/per-shard/twin-gate.js'));

// --- deterministic RNG (mulberry32) + samplers
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function normal(u) { let a = 0, b = 0; while (a === 0) a = u(); b = u(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b); }
function poisson(u, lam) { if (lam > 50) { const x = Math.round(lam + Math.sqrt(lam) * normal(u)); return x < 0 ? 0 : x; } const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= u(); } while (p > L); return k - 1; }
function binom(u, n, p) { // exact for small n*p via poisson-thinning approx when n large & p small, else normal
  if (n <= 0) return 0; const m = n * p; if (m < 30 && p < 0.05) return Math.min(n, poisson(u, m));
  const x = Math.round(m + Math.sqrt(m * (1 - p)) * normal(u)); return Math.max(0, Math.min(n, x)); }

const DAY = 1440, BAKE = 60, R = Number(process.argv[3] || 2000);
function world(u, sigma, phi, reqPerTick, p0) {
  // two days + a bake; returns per-tick totals n[t], error prob p[t]
  const T = DAY + BAKE + 60; const n = new Array(T), p = new Array(T);
  let s = sigma * normal(u); const innov = sigma * Math.sqrt(1 - phi * phi);
  const phase = u() * DAY;
  for (let t = 0; t < T; t++) {
    const d = Math.sin(2 * Math.PI * (t + phase) / DAY);
    n[t] = reqPerTick * (1 + 0.4 * d);
    p[t] = Math.min(0.5, p0 * Math.exp(0.3 * d + s));   // error rate rises with load, plus drift
    s = phi * s + innov * normal(u);
  }
  return { n, p, T };
}
function run(design, sigma, phi, reqPerTick, p0, seed) {
  const u = rng(seed); let rb = 0;
  const cfg = { metrics: [{ id: 'err', kind: 'rate', worse: 'higher', tolerance: 0.5 }], alphaRollback: 0.05, alphaProceed: 1e-12, alphaSrm: 1e-12, canaryWeight: 0.5, maxTicks: BAKE };
  for (let r = 0; r < R; r++) {
    const w = world(u, sigma, phi, reqPerTick, p0); let st = initTwinGate(cfg); const t0 = w.T - BAKE;
    for (let i = 0; i < BAKE; i++) {
      const t = t0 + i; let cT, cE, kT, kE;
      if (design === 'twin') {
        const N = poisson(u, w.n[t]); cT = binom(u, N, 0.5); kT = N - cT;
        cE = binom(u, cT, w.p[t]); kE = binom(u, kT, w.p[t]);
      } else {
        const tb = design === 'prev-hour' ? t - BAKE : t - DAY;
        cT = poisson(u, w.n[t] / 2); kT = poisson(u, w.n[tb] / 2);       // same per-arm volume as the twin
        cE = binom(u, cT, w.p[t]); kE = binom(u, kT, w.p[tb]);
      }
      // before/after has no routing split to guard; give the guard the configured weight so only the metric decides
      const res = stepTwinGate(cfg, st, { canaryRequests: 1, controlRequests: 1, observations: { err: { canaryEvents: cE, canaryTotal: cT, controlEvents: kE, controlTotal: kT } } });
      st = res.state; if (res.decision.verdict === 'rollback') { rb++; break; }
    }
  }
  return rb / R;
}
const cells = [];
const p0 = 0.001;
for (const [phi, req] of [[0.99, 12000], [0.99, 120000], [0.99, 1200000], [0.999, 12000]]) for (const sigma of [0, 0.05, 0.1, 0.2, 0.4]) {
  const row = { phi, errorsPerArmPerTick: req / 2 * p0, sigma };
  for (const d of ['twin', 'prev-hour', 'prev-day']) row[d] = run(d, sigma, phi, req, p0, 1000 + Math.round(sigma * 100) + (phi > 0.995 ? 7 : 0) + Math.round(Math.log10(req)));
  cells.push(row);
}
console.log('phi\terr/arm/tick\tsigma\ttwin\tprev-hour\tprev-day   (R=' + R + ', 60-tick bake, alpha 0.05)');
for (const c of cells) console.log([c.phi, c.errorsPerArmPerTick, c.sigma, c.twin.toFixed(4), c['prev-hour'].toFixed(4), c['prev-day'].toFixed(4)].join('\t'));
```

Output (2026-12-26, engine `81da9af`, Node 22.24). Columns: AR(1) coefficient of the drift, bad events per
arm per tick, stationary sd of the log error rate, then the false-rollback rate with the control arm drawn
from a concurrent randomized split, from the previous hour, and from the same minute the day before.

```
phi	err/arm/tick	sigma	twin	prev-hour	prev-day   (R=2000, 60-tick bake, alpha 0.05)
0.99	6	0	0.0020	0.0050	0.0040
0.99	6	0.05	0.0020	0.0055	0.0095
0.99	6	0.1	0.0025	0.0155	0.0465
0.99	6	0.2	0.0020	0.0735	0.1700
0.99	6	0.4	0.0030	0.2015	0.2915
0.99	60	0	0.0000	0.0000	0.0000
0.99	60	0.05	0.0000	0.0000	0.0015
0.99	60	0.1	0.0000	0.0075	0.0515
0.99	60	0.2	0.0000	0.0815	0.2170
0.99	60	0.4	0.0000	0.2315	0.3485
0.99	600	0	0.0000	0.0000	0.0000
0.99	600	0.05	0.0000	0.0000	0.0000
0.99	600	0.1	0.0000	0.0095	0.0540
0.99	600	0.2	0.0000	0.0750	0.1870
0.99	600	0.4	0.0000	0.2370	0.3510
0.999	6	0	0.0020	0.0035	0.0005
0.999	6	0.05	0.0030	0.0040	0.0065
0.999	6	0.1	0.0045	0.0060	0.0400
0.999	6	0.2	0.0040	0.0120	0.1510
0.999	6	0.4	0.0025	0.0305	0.3015
```
