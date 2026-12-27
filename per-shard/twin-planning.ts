// per-shard/twin-planning.ts — ADR 0036: how many ticks a twin bake needs to catch a given
// regression. A POWER figure: the second-order growth rate of the paired-bet wealth at the capped
// Kelly bet, ln(1/α) / growth. Inputs may be estimated from history (traffic, bad-event rate);
// nothing here is read by the rollback or proceed tests. The adaptive λ pays a learning cost the
// figure omits; study 2026-09-twin-null records the measured ratio.
//
// Two facts follow from the cap on the bet (PAIRED_BET_MAX_FRACTION, detectors/_paired-bet.ts), and
// both are about power, never validity:
//   The tick floor. One tick multiplies the rollback wealth by at most 1 + FRACTION·(1 − m)/m for an
//   observation in [0, 1] with null mean m (1.5 at m = ½), so no session rolls back before tick
//   ⌈ln(threshold) / ln(that factor)⌉ whatever the canary does: `rollbackTickFloor`.
//   The traffic limit. As bad events per tick grow, a rate metric's per-tick variance vanishes and λ
//   pins at the cap, so `ticksToDetect` falls to a positive limit and no further:
//   `ticksToDetectLimit`. More requests per tick do not shorten a twin bake past it; more ticks do.

import { PAIRED_BET_MAX_FRACTION } from '../detectors/_paired-bet';

export interface RatePlanInput {
  kind: 'rate';
  /** Canary traffic share within the experiment, in (0, 1). */
  canaryShare: number;
  /** Odds ratio of the regression to detect, > 0 (1.2 = 20% more bad events per request). */
  oddsRatio: number;
  /** Expected bad events per tick across both arms, > 0. */
  badEventsPerTick: number;
  alpha: number;
  /** ADR 0038: the rollback null's odds ratio, 1 + margin.relative. Default 1 (ADR 0036). */
  marginOddsRatio?: number;
}

export interface SignPlanInput {
  kind: 'sign';
  /** P(canary tick worse) − 1/2 to detect, in [0, 0.5). */
  excessProbability: number;
  /** Fraction of ticks that tie, in [0, 1). */
  tieRate: number;
  alpha: number;
}

function growthPerTick(mu: number, m2: number, lamMax: number): number {
  if (mu <= 0) return 0;
  const lam = Math.min(mu / m2, lamMax);
  return lam * mu - (lam * lam * m2) / 2;
}

export function ticksToDetect(input: RatePlanInput | SignPlanInput): number {
  if (!(input.alpha > 0 && input.alpha < 1)) throw new RangeError(`twin-planning: alpha ${input.alpha}`);
  const target = Math.log(1 / input.alpha);
  if (input.kind === 'sign') {
    if (!(input.excessProbability >= 0 && input.excessProbability < 0.5)) {
      throw new RangeError(`twin-planning: excessProbability ${input.excessProbability}`);
    }
    if (!(input.tieRate >= 0 && input.tieRate < 1)) throw new RangeError(`twin-planning: tieRate ${input.tieRate}`);
    // X ∈ {0, 1}, null 1/2: E[(X − ½)²] = ¼ exactly; λmax = FRACTION / (½ − 0) = 1.
    const g = growthPerTick(input.excessProbability, 0.25, PAIRED_BET_MAX_FRACTION / 0.5);
    return g > 0 ? target / g / (1 - input.tieRate) : Infinity;
  }
  const { canaryShare: pi, oddsRatio, badEventsPerTick: e } = input;
  if (!(pi > 0 && pi < 1)) throw new RangeError(`twin-planning: canaryShare ${pi}`);
  if (!(oddsRatio > 0)) throw new RangeError(`twin-planning: oddsRatio ${oddsRatio}`);
  if (!(e > 0)) throw new RangeError(`twin-planning: badEventsPerTick ${e}`);
  const psi0 = input.marginOddsRatio ?? 1;
  if (!(psi0 >= 1 && psi0 <= oddsRatio)) throw new RangeError(`twin-planning: marginOddsRatio ${psi0} must lie in [1, oddsRatio ${oddsRatio}]`);
  // Rare-event limit: the canary's share of bad events under the alternative, against the null's
  // share at ψ = marginOddsRatio (ADR 0038; the traffic share pi when the margin is 1).
  const share = (pi * oddsRatio) / (pi * oddsRatio + 1 - pi);
  const nullShare = (pi * psi0) / (pi * psi0 + 1 - pi);
  const mu = share - nullShare;
  const m2 = (share * (1 - share)) / e + mu * mu;
  const g = growthPerTick(mu, m2, PAIRED_BET_MAX_FRACTION / nullShare);
  return g > 0 ? target / g : Infinity;
}

/** A rate plan without its traffic input: what `ticksToDetectLimit` takes. */
export type RatePlanLimitInput = Omit<RatePlanInput, 'badEventsPerTick'>;

/** `ticksToDetect` as bad events per tick grow without bound. For a rate metric the per-tick second
 *  moment share·(1 − share)/e + μ² falls to μ², the Kelly ratio μ/m2 rises to 1/μ, and the bet pins at
 *  min(1/μ, λmax); the growth rate is then λ·μ − λ²·μ²/2 and does not depend on traffic. A sign metric
 *  has no traffic input, so its limit is its plan. At the equal split and α 0.025: 83.0, 38.8 and
 *  24.1 ticks for odds ratios 1.2, 1.5 and 2 (test/twin-planning.test.ts). */
export function ticksToDetectLimit(input: RatePlanLimitInput | SignPlanInput): number {
  if (input.kind === 'sign') return ticksToDetect(input);
  if (!(input.alpha > 0 && input.alpha < 1)) throw new RangeError(`twin-planning: alpha ${input.alpha}`);
  const { canaryShare: pi, oddsRatio } = input;
  if (!(pi > 0 && pi < 1)) throw new RangeError(`twin-planning: canaryShare ${pi}`);
  if (!(oddsRatio > 0)) throw new RangeError(`twin-planning: oddsRatio ${oddsRatio}`);
  const psi0 = input.marginOddsRatio ?? 1;
  if (!(psi0 >= 1 && psi0 <= oddsRatio)) throw new RangeError(`twin-planning: marginOddsRatio ${psi0} must lie in [1, oddsRatio ${oddsRatio}]`);
  const share = (pi * oddsRatio) / (pi * oddsRatio + 1 - pi);
  const nullShare = (pi * psi0) / (pi * psi0 + 1 - pi);
  const mu = share - nullShare;
  const g = growthPerTick(mu, mu * mu, PAIRED_BET_MAX_FRACTION / nullShare);
  return g > 0 ? Math.log(1 / input.alpha) / g : Infinity;
}

/** The first tick at which a paired-bet wealth on observations in [0, 1] can reach `threshold`, were
 *  every bet at its cap and every observation at 1: ⌈ln(threshold) / ln(1 + FRACTION·(1 − m)/m)⌉.
 *  No twin session rolls back before it. The bet starts at 0 (no past), so at a constant null mean
 *  the first reachable tick is one later. For the `sign` kind m is ½ on every tick; for the `rate`
 *  kind m is the tick's observed traffic share (or the Fisher noncentral mean under a rate margin),
 *  so pass the smallest null mean the session can see. `threshold` is the gate's per-metric rollback
 *  threshold, metrics / alphaRollback. */
export function rollbackTickFloor(input: { threshold: number; nullMean: number }): number {
  const { threshold, nullMean } = input;
  if (!(threshold > 1)) throw new RangeError(`twin-planning: threshold ${threshold} must exceed 1`);
  if (!(nullMean > 0 && nullMean <= 1)) throw new RangeError(`twin-planning: nullMean ${nullMean} must lie in (0, 1]`);
  const factor = 1 + (PAIRED_BET_MAX_FRACTION * (1 - nullMean)) / nullMean;
  return factor > 1 ? Math.ceil(Math.log(threshold) / Math.log(factor)) : Infinity;
}
