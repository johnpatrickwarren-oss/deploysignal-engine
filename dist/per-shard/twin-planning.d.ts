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
export declare function ticksToDetect(input: RatePlanInput | SignPlanInput): number;
/** A rate plan without its traffic input: what `ticksToDetectLimit` takes. */
export type RatePlanLimitInput = Omit<RatePlanInput, 'badEventsPerTick'>;
/** `ticksToDetect` as bad events per tick grow without bound. For a rate metric the per-tick second
 *  moment share·(1 − share)/e + μ² falls to μ², the Kelly ratio μ/m2 rises to 1/μ, and the bet pins at
 *  min(1/μ, λmax); the growth rate is then λ·μ − λ²·μ²/2 and does not depend on traffic. A sign metric
 *  has no traffic input, so its limit is its plan. At the equal split and α 0.025: 83.0, 38.8 and
 *  24.1 ticks for odds ratios 1.2, 1.5 and 2 (test/twin-planning.test.ts). */
export declare function ticksToDetectLimit(input: RatePlanLimitInput | SignPlanInput): number;
/** The first tick at which a paired-bet wealth on observations in [0, 1] can reach `threshold`, were
 *  every bet at its cap and every observation at 1: ⌈ln(threshold) / ln(1 + FRACTION·(1 − m)/m)⌉.
 *  No twin session rolls back before it. The bet starts at 0 (no past), so at a constant null mean
 *  the first reachable tick is one later. For the `sign` kind m is ½ on every tick; for the `rate`
 *  kind m is the tick's observed traffic share (or the Fisher noncentral mean under a rate margin),
 *  so pass the smallest null mean the session can see. `threshold` is the gate's per-metric rollback
 *  threshold, metrics / alphaRollback. */
export declare function rollbackTickFloor(input: {
    threshold: number;
    nullMean: number;
}): number;
//# sourceMappingURL=twin-planning.d.ts.map