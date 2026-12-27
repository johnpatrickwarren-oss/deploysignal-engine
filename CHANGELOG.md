# Changelog

## Unreleased

- **`rollbackTickFloor` and `ticksToDetectLimit`** (`per-shard/twin-planning.ts`): two planning helpers that
  state what the cap on the paired bet (`PAIRED_BET_MAX_FRACTION`) implies. One tick multiplies the rollback
  wealth by at most 1 + FRACTION·(1 − m)/m (1.5 at the equal split), so no twin session rolls back before
  tick ⌈ln(threshold) / ln 1.5⌉: 8, 10 and 11 at thresholds 20, 40 and 60. And `ticksToDetect` has a positive
  limit in bad events per tick: 83.0, 38.8 and 24.1 ticks for odds ratios 1.2, 1.5 and 2 at the equal split
  and threshold 40, so no odds ratio below about 1.29 is plannable inside 60 ticks at any traffic. Both are
  power statements; no detector, null or threshold changes. `ticksToDetect` now reads the cap from the
  constant where it restated 0.5. Tests: `test/twin-planning.test.ts`, `test/twin-gate.test.ts` (the floor
  through `stepTwinGate` at one, two and three metrics). Plan: `docs/superpowers/plans/2026-12-26-twin-tick-floor-h.md`.

- **ADR 0042 REJECTED — the two-sample betting kind between the twin's arms** (`detectors/twin-two-sample.ts`,
  study `2026-10-twin-two-sample`, T1, ship rule NOT MET; DeploySignal replay `2026-10-twin-two-sample-replay`
  7/44 and 12/100 false rollbacks on real A/A runs). Under per-arm memory the predictable witness learns the
  arms' identities and the null fails (13.5% at σ 0.1 over 2,000 ticks); a sub-margin persistent offset
  rolls back every run; correlation patterns are caught in 3.4%. The module is retained as the study's
  instrument, header marked, and is not a kind of the gate. The designed-null programme's step 4 closes
  with a negative result; the May 2026 pattern-finding claim has no real-data support.

## v0.16.0-pre — 2026-10-03 — designed-null kinds, part 3: per-peer offsets and margin floors on the rank kind (ADRs 0040, 0041)

- **`PeerRankObservation.offsets`** (ADR 0040) and **`.margins`** (ADR 0041): one relative offset and one
  relative margin floor per peer, declared by the caller from a pre-change window in which unit and
  peers ran concurrently (offset = median of unit/peer − 1; floor = a declared quantile of its absolute
  deviation). Peer j's reference becomes `peer_j · (1 + offsets[j])`; the band uses
  `max(spec.margin.relative, margins[j])`. Absent or zero is ADR 0039. An unusable offset drops the peer
  for the tick. The engine estimates nothing; the premise the consumer states is "the gap after the
  change lies within the range it occupied before, up to the declared quantile".
- **ADR 0040 REJECTED as registered** (study `2026-10-peer-offsets`: a cell whose registered gaps scaled
  a peer to zero rolled back 0.3059; the report carries the correction that the generator, not the
  gap's wander, was the reason). **ADR 0041 ACCEPTED** (study `2026-10-peer-offsets-2`, ship rule MET;
  see its status line). `offsets` ships under ADR 0041's rule.
- Why: DeploySignal `2026-10-peer-rank-gwdg` — 26 of 44 healthy GPU windows rolled back against
  node-mates whose workloads differ two-fold; the companion `2026-10-peer-offsets-gwdg` replays the same
  windows with offsets and floors from each GPU's 96-hour pre-window.

## v0.15.0-pre — 2026-10-03 — designed-null kinds, part 2: the rank-among-peers kind (ADR 0039)

- **`detectors/peer-rank.ts`.** `PeerRankSpec { id, worse, tolerance, margin?, alpha }`, `initPeerRank`,
  `stepPeerRank(spec, state, { unit, peers })`: per tick x = (finite peers the unit is worse than,
  beyond ADR 0037's band) / (finite peers); two paired bets with null means ½ and ½ + τ, as the twin's
  `sign` kind, of which N = 2 is a wealth-for-wealth reproduction. Under exchangeability of the unit
  with its peers E[x] ≤ ½. No missingness penalty; unscoreable ticks are counted. The caller applies
  Bonferroni across signals.
- **Study `2026-10-peer-rank` (validation/peer-rank, T1): ship rule MET** (see the ADR's status line;
  Amendment 1 made the proceed side non-terminal in validity cells, and the report states the commit
  whose harness failed to carry it).
- Why: peers observed at the same time are a stronger null than a unit's own history (knowledge
  `stats/gwdg-gate-2026-09-29`: 0.909 false rollback against history). The DeploySignal companion
  study replays this kind on the same GWDG units with their node-mates as peers.

## v0.14.0-pre — 2026-10-03 — designed-null kinds, part 1 (ADR 0038)

- **ADR 0038 §1 — a rollback margin for the twin's `rate` kind.** `TwinMetricSpec.margin.relative` is
  accepted for `kind: 'rate'` as an excess odds ratio m in [0, tolerance); the rollback null becomes
  ψ ≤ 1 + m with the per-tick null mean `fisherNoncentralMean(canaryTotal, controlTotal, e, 1 + m) / e`
  (the proceed side's function at ψ = 1 + m). `margin.absolute` is refused for rates. m = 0 keeps ADR
  0036's closed form and reproduces it score for score. `RatePlanInput.marginOddsRatio` (default 1)
  lets `ticksToDetect` measure drift from the margined null.
- **ADR 0038 §2 — `detectors/invariant.ts`, an e-process on an identity.** `InvariantSpec { id,
  tolerance, alpha, ceiling? }`, `initInvariant`, `stepInvariant(spec, state, { total, accounted })`:
  the paired bet on the unaccounted fraction x = clamp((total − accounted)/total, 0, ceiling) against
  H0 "mean x ≤ tolerance", firing at wealth ≥ 1/α; no proceed side, no history. The ceiling
  (default min(1, 10·tolerance)) sets the bet's range to the fraction's scale; at `[0, 1]` the GRAPA
  pseudo-observation left the bet powerless inside a bake (0 of 200 at 2.5× the tolerance; study
  Amendment 1). Motivated by DeploySignal `2026-10-twin-fault-shapes` (`AB-reset` 0 of 20 on
  target-side metrics; `AB-reset-nr` 20 of 20 with requests-minus-responses).
- **Study `2026-10-designed-null-kinds` (validation/designed-null-kinds, T1): ship rule MET.** See the
  ADR's status line and `REPORT.md` (predictions P3 and P4 were too pessimistic on the invariant's
  power; the proceed side truncated three validity cells, with a post-hoc no-proceed rerun identical).
- Why: three real-telemetry substrates gave the estimated-null temporal path false-rollback rates of
  0.909, 0.149 and 0.000 (knowledge `stats/gwdg-gate-2026-09-29`, `stats/burstgpt-gate-2026-09-29`,
  `stats/temporal-null-real-2026-10-03`). Every authority-bearing kind is to rest on a designed null
  or an identity with a declared margin; later parts: a rank-among-peers kind, the two-sample
  multivariate test between randomized arms.

## v0.13.0-pre — 2026-09-29 — a margin in the twin's sign kind (ADR 0037, PR #112)

- **ADR 0037 — a margin in the twin's `sign` kind** (`TwinMetricSpec.margin: { relative?, absolute? }`,
  sign only; validated by `checkTwinMetricSpec`). A tick scores "canary worse" only beyond the band
  (worse 'higher': canary > control·(1+relative) + absolute); inside the band scores 0, never a tie,
  which is what absorbs a persistent arm-level offset smaller than the margin. Absent = ADR 0036's
  scoring. Motivated by DeploySignal study `2026-10-twin-aa-real` (T3, 2026-09-29): 12 of 44 real
  A/A runs rolled back on p99 latency, every one on direction alone. Study
  `2026-10-twin-sign-margin` (validation/twin-sign-margin, T1 + replay): ship rule MET — false
  rollback 0.000–0.037 with a 2% margin under offsets up to 0.9 of the margin; the mechanism
  reproduced at 1.000 without a margin; power 1.000 by tick 60 at 2× the margin; the 44 real runs
  replayed 12/44 → 2/44 (10% margin) → 0/44 (25%). `TWIN_SIGN_ENVELOPE.notes` carries the T3
  measurement and the margin premise ("no arm-level effect larger than the margin"). Nothing
  changes for the `rate` kind or for a `sign` metric without a margin.
- **Study `2026-09-twin-gate` (T1, gate level; validation/twin-gate, PR #109): ship rule MET.** The
  twin gate's three error statements held as a gate (Bonferroni across 1/3/8 metrics, the guard,
  the ½ missingness penalty under MCAR and outcome-dependent missingness, rollback under within-arm
  heterogeneity). Measured costs, now in ADR 0036's consequences and the twin envelopes' notes: the
  tolerance is honoured as a proceed threshold (×1.2 with ρ 0.5 proceeds in 72% of runs); rollback
  power collapses between 5% and 10% missing ticks; the guard is slow on small routing faults (λ ≤ 1
  cap); the rate proceed test compares pooled odds. Notes only; no code path changes.

## v0.12.2-pre — 2026-09-28 — twin kinds in the detector registry (PRs #106, #107)

- **`DETECTOR_KINDS.twin = ['twin_rate', 'twin_sign']`** (`types/detector-registry.ts`). A registry
  built with `twinMetrics: [{ id, kind }]` gets one id per declared metric, `twin_<kind>_<id>`, on
  `registry.twin` (not crossed with the Family A signals: a twin metric has one kind and runs on the
  twin path only). `allDetectorIds` appends the twin ids after E; `detectorKindOf` resolves them to
  family A, matching the guarantee-table rows `twin_rate_` / `twin_sign_`. Additive: a registry
  without `twinMetrics` is unchanged.
- **ADR 0036 premise section:** common-cause stalls (a correlated burst on one arm) added as a third
  boundary for the `rate` kind, from DeploySignal's twin-aa-local run 1. Docs only.

## v0.12.1-pre — 2026-09-27 — Family A evaluates the configured signal list (PR #104)

- **Family A evaluation honours `family_a_signals`; Bonferroni defaults to the list length.**
  `evaluateFamilyAShadowMixture` and `evaluateFamilyABettingShadow` iterated the hardcoded six
  `FAMILY_A_PRIMARY_SIGNALS` and ignored `cfg.family_a_signals`; only the schema-continuity
  suppression paths read it, so a configured list changed which signals were suppressed but never
  which were evaluated. All four loops now read `familyASignals(cfg)` (`_page-cusum-core.ts`). With
  `bonferroni_factor` unset, both evaluators split α over the number of signals evaluated
  (`familyABonferroni(cfg)`) instead of a fixed 6; an explicit `bonferroni_factor` still wins. A
  config with no `family_a_signals` evaluates the same six at bonferroni 6 as before. A configured
  list is deduplicated in first-occurrence order (a repeated name updated one state twice per tick,
  breaking the Ville bound), the default factor counts distinct signals and is floored at 1 (an
  empty list evaluates nothing). `tools/_nab-validation-dispatch.ts` uses the same default; the NAB
  configs set 6 explicitly, so NAB results are unchanged. DeploySignal compiled configs stamp
  `bonferroni_factor = family_a_signals.length`, so their α denominator is unchanged. Profile configs
  with a custom `sli_list` previously got no Family A evaluation verdicts (the six had no cells) and
  now get verdicts for their own signals. Test: `test/family-a-signals-config.test.ts`.

## v0.12.0-pre — 2026-09-26 — ADR 0036: the randomized twin (library, PROPOSED; PR #102)

- **ADR 0036 — the randomized twin (library only, PROPOSED).** `detectors/_paired-bet.ts` (one-sided
  bounded-mean betting e-process, per-observation null mean), `detectors/twin-contrast.ts` (`rate`:
  canary share of bad events vs the observed traffic share, Fisher noncentral proceed null; `sign`:
  P(canary tick worse) vs 1/2 at equal weights), `per-shard/twin-gate.ts` (rollback / proceed /
  extend / inconclusive / invalid_experiment; Bonferroni rollback, intersection–union proceed,
  two-sided sample-ratio guard), `per-shard/twin-planning.ts` (bake length, power only). The FDR gate
  gains `pairingAdmissible` (`randomizedArms`, `equalWeightArms`). A missing observation multiplies
  both of a metric's wealths by ½ (valid under any missingness mechanism); the `rate` proceed null
  additionally assumes one bad-event probability per arm per tick. No estimated baseline anywhere
  in the null. Study `2026-09-twin-null` run-20260926T053339Z: ship rule met; persistent arm-level
  state inflates false rollback (0.063–0.83 across the persistent-state cells; every such cell
  except rate w 0.1 φ 0.5 σ 0.1 exceeds B); authority awaits a real-service A/A test; no consumer
  authority. The gate refuses `rate` at canaryWeight ≠ 0.5 unless `allowUnequalRateSplit` is set
  (P2: 0.755 false rollback at w 0.1 under per-tick arm shocks).

## v0.11.0-pre — 2026-09-25 — h0-battery Amendment A7: the two Family-A wealths measured, every plug-in wealth carries its tail premise

Breaking for the guarded e-BH: `betting_e_process`, `page_cusum_mixture_supermartingale`,
`contrast_null_mixture` and `contrast_null_betting` are refused under `mMuchGreaterThanN` /
`trueBaseline` alone. DeploySignal's health-contrast gate names `contrast_null_mixture` and
re-pins with its assertion; Tessera and Tessera-RNG pin only.

- **Correction to ADR 0035 (addendum 1):** the betting e-process's increment is the bounded bet
  `1 + λ_t·z_t`, premise clip-mean-zero, not mgf. The mixture supermartingale's is mgf.
- **Amendment A7** (`inc-20260925T174222Z`, N = 2000 × T = 2000, oracle parameters, the per-tick
  wealth ratio through the battery's own adapters, the trajectory-level interval carrying the
  verdict and a Markov divergence rule at 10⁻⁴): betting 1.00000 ± 0.00005 on N(0,1), AR(1) φ 0.9
  and t₃, **1.00118 on the σ-0.75 lognormal** at the true centre and scale — aGRAPA converges on the
  clipped mean and bets against it, derived 1.00105 before the run; the mixture 1.00002 on N(0,1),
  **divergent on t₃ and the lognormal** (10²⁵, 8 × 10¹¹), 0.9983 on AR(1) and 2.2 inconclusive on
  AR(1)-t₃ because the battery's marginal-σ convention runs it at five times the residual variance.
  Nine of ten cells as registered.
- `BETTING_E_PROCESS_ENVELOPE.tailPremise = 'clip-mean-zero'`, `MIXTURE_SUPERMARTINGALE_ENVELOPE.tailPremise = 'mgf'`;
  `CONTRAST_NULL_MIXTURE_ENVELOPE` / `CONTRAST_NULL_BETTING_ENVELOPE`, two frozen views of the
  contrast envelope, keyed by the two guarded ids. The three guarantee rows carry the numbers.
- **The detector-audit study's N5 cells are void** (its harness handed the lognormal a function as
  σ; every N5 draw NaN). Dated correction appended to that study's report; the mixture card's
  "NaN on right-skewed" note is registered for a card amendment. Certification census 2744 → 2754,
  all 17 verdicts identical.

## v0.10.0-pre — 2026-09-25 — ADR 0035: the tail premise at the gate

Breaking for the guarded e-BH: `onset_mixture_gaussian` and `onset_mixture_bounded` are refused
under `mMuchGreaterThanN` alone. Consumers re-pin in the PR that adds the assertion (Tessera) or
pin only (DeploySignal, Tessera-RNG: `contrast_null_*` is unchanged).

- **`ValidityEnvelope.tailPremise`** (`'mgf'` | `'clip-mean-zero'`): the shape property of the
  standardised residual an increment's E[g|F] ≤ 1 rests on, beyond centre, scale and φ. Carried by
  the two onset-mixture envelopes, the ones h0-battery Amendment A6 measured (Gaussian increment
  1.61 on t₃ / 1.91 on the lognormal; bounded negative-λ wealths 1.0009–1.0083 on the lognormal).
  Absent elsewhere means unrecorded, not waived.
- **`FdrPathAssertions.incrementMean`** — the measurement: the engine's increment estimator on a
  believed-null feed with the same increment family, scored at `INCREMENT_MEAN_BOUND` (1.0005) as
  A6.2 scores it: a refutation refuses over any promise, a clearance admits, inconclusive falls
  back to the promise. **`lightTails`** / **`clipMeanZero`** — the promises, one per premise.
  `tailAdmissible` joins `phiAdmissible` inside `isValidForFdrPath` and `assertValidForFdrPath`.
- **The Ville monitor's `passing` is deliberately not an assertion:** ∏g drifts at E[log g], and
  the monitor revoked 1.25% of t₃ feeds over 2000 ticks at oracle scale while the estimator read
  1.6 on the same increments. Where the record shows the Gaussian monitor revoking under heavy
  tails (T2, the contrast null) the channel is the MAD scale of the fit — 0.656 on unit-variance
  t₃, 73.5% revoked against 2.5% at oracle scale — not the tail. Both pinned in
  `test/e-bh-guarded.test.ts`.
- Engine suite 427 tests, 425 pass, 2 skipped by design.

- **The increment mean of the onset-mixture object is measured** (h0-battery Amendment A6,
  `inc-20260925T044059Z`, 45 cells, 4,000,000 pooled increments each, engine `incrementEstimate`):
  the Gaussian-LR increment is at mean 0.9968 on N(0,1) and REFUTED on heavy tails (1.608 on t₃,
  1.912 on a σ = 0.75 lognormal) — the statement A5 registered and could not see on the crossing
  rate; the bounded increment is 1.0000 at every λ on N(0,1) and t₃ and, on the skewed lognormal,
  above 1 by 0.0009–0.0083 for the four negative-λ wealths. All 45 cells within the tolerance of
  the quadrature registered before the harness existed. **Corrections the run forces (A6.7):**
  `ONSET_MIXTURE_BOUNDED_ENVELOPE`'s note no longer says "any tail" — mean-one holds for any
  clip-mean-zero residual, which a symmetric tail gives and a skewed one does not; the
  `onset_mixture_` row's evidence carries the increment means and its axis-3 law states the
  Gaussian increment's 1.6ᵀ growth under heavy tails and the bounded increment's measured
  per-tick excess under skew. Certification census 2699 → 2744 under the arm's own study id;
  no card verdict moves. Library text only; no arithmetic changed.
- **The onset-mixture row's evidence is now the engine's own** (h0-battery Amendment A5,
  `run-20260925T023228Z`): `guarantees.ts` replaces "Engine H0-battery cell: not yet run" with the
  measured picture — every Gaussian-oracle null not refuted for all four arms, N2-m30 FAIL for all,
  estimated φ FAIL for the bounded arms, heavy tails 0.000 for the bounded arms and not refuted on
  the crossing-rate instrument for the Gaussian arms (registered FAIL expectation not confirmed;
  the increment mean is the follow-up). Library text only; no arithmetic changed.

## v0.9.0-pre — 2026-09-24

Cut so Tessera can take `tools/mixture-evalue.ts` and `supAdjuster` as re-exports (ADR 0034) and
so the two consumer-less DeploySignal type modules stop shipping.

- **The onset-mixture e-value is promoted (ADR 0034).** `detectors/onset-mixture-e-value.ts`:
  `normalizedMixtureEValue`, `geometricMixtureEValue`, `GEO_RHOS` and the `√E−1` `supAdjuster`,
  ported line for line from Tessera's `tools/mixture-evalue.ts` / `tools/supfdr.ts` and held in
  lockstep by `test/onset-mixture-e-value.test.ts` while Tessera carries an independent copy;
  Tessera's property tests come with it. Two envelopes (`ONSET_MIXTURE_GAUSSIAN_ENVELOPE`,
  `ONSET_MIXTURE_BOUNDED_ENVELOPE`, the latter variance-robust), a `ville_anytime_valid` row keyed
  `onset_mixture_` with the Tessera ADR 0019 evidence and the plug-in ε-growing form, guarded-gate
  ids `onset_mixture_gaussian` / `onset_mixture_bounded` (refused without a regime assertion),
  registry kind `onset_mixture`. The engine H0-battery cell is not yet run (C83).
- **The Gaussian increment joins the bounded bet in `detectors/_bounded-bet.ts`** (`gInc`, `G_CAP`,
  `IncrementKind`); `fleet/calibration-monitor` re-exports them, every import path holds.
- **Removed (breaking, zero consumers):** `types/orchestration.ts` (DeploySignal's
  `OrchestrateParams`) and the DeploySignal audit-record schema in `types/audit.ts`
  (`AuditRecord`, `AuditRecordV2`, `DetectorTripV2`, the audit-event payloads, `AuditWriter`);
  `types/audit` now re-exports the registry only. DeploySignal owns both in its own tree.
- Registry fixture in `test/guarantees.test.ts` counts six per-signal kinds.

## v0.8.0-pre — 2026-09-23 — the breaking release of ADR 0033

Under 0.x semver this minor bump is the "major" ADR 0033 named: it removes surface. Every consumer
re-pins in the same PR that adapts (DeploySignal: `detectors/_suppression` → `detectors/suppression`;
Tessera and Tessera-RNG: pin only, given Tessera PRs #69 and #70).

- **`adapters/` is deleted**, with its alias export paths (`./core`, `./topology/*`, `./l0/*`,
  `./o0/*`, `./events/*`, `./ds-integration`, `./loader`, `./topology-overlay`,
  `./hardware-topology-source`, `./adapters/*`) and the matching `typesVersions` entries. The
  modules live in their consumers: DeploySignal PR #100 (`core`, `o0/reversibility-*`,
  `l0/schema-continuity`), Tessera PR #69 (topology, ds-integration, events, counter-rate
  transform, loader). The six engine tests that exercised them went with them.
- **The DeploySignal registry instance is deleted**: `DETECTOR_REGISTRY`, the `DetectorId` union
  and the `LEGACY_DEPLOYSIGNAL_*` lists. No consumer imported them (DeploySignal owns its registry
  in its own tree). `DetectorTripV2.detector_id` is a `string`; `detectorRegistryFor` and
  `guaranteeFor` are the API. `FAMILY_A_PRIMARY_SIGNALS` stays in `detectors/_page-cusum-core.ts`
  as the named residual default.
- **The six DeploySignal orchestration hooks** on `types/orchestration.ts` and `types/verdict.ts`
  (`lifecycleEmitter`, `lifecycleState`, `reversibilitySource`, `topologyEnricher`, `finalAction`)
  are removed; DeploySignal declares them on its own copies of these types.
- **`HEURISTIC_CORE_GUARANTEE` is removed** from `guarantees.ts` and from the manifest; the Family
  B row names DeploySignal's own `core.ts` trend layer. No consumer imported it.
- `test/library-boundary.test.ts` now asserts the library imports only the library and that
  nothing consumer-shaped is back at the root; the type-only allowlist is gone with the hooks.
- 414 tests (was 439: the six moved tests and the heuristic-core tests are gone), dist rebuilt
  from scratch.

- **`detectors/suppression` is the public path for the schema-continuity suppression rule (ADR
  0033 step 3).** `_suppression.ts` renamed; the seven detectors and `adapters/l0/schema-continuity`
  import the new name. DeploySignal now owns `core.ts`, `o0/reversibility-*` and the L0 schema
  machinery in its own tree and imports only this rule from the engine. ADR 0033 gains an addendum
  correcting the survey for steps 2 and 3.

- **The Tessera lockstep is retired where it has nothing independent to compare (ADR 0033 step 2).**
  Tessera ADR 0030 (Tessera PR #68) turned `tools/contrast.ts` and `tools/per-shard-whitening.ts`
  into re-exports of this engine's `per-shard/contrast`, so `test/contrast.test.ts`'s lockstep
  would compare the engine to itself. `lockstepAgainstTessera` now returns `independent: false`
  with zero comparisons when Tessera's source re-exports the engine, and the test skips with that
  reason; the study harness `validation/contrast-null/harness/run.mjs` records the same in its
  manifest instead of a vacuous zero-mismatch count. Both accept `TESSERA_ROOT` to name a checkout.
  Against a pre-ADR-0030 Tessera the comparison still runs (200 streams, 0 mismatches). Test and
  harness only; no library code changed.

## v0.7.0-pre — 2026-09-23

Cut so every consumer can pin a package whose library and adapter trees are named and enforced,
and so a consumer with its own signals can build a registry the guarantee table is total over.
Every pre-0.7.0 import path still resolves; the consumer pin bump is pin-only.

- **The library boundary (ADR 0033).** The consumer-shaped modules — the five topology sources
  with `topology-overlay.ts` and `hardware-topology-source.ts`, `ds-integration/`, `events/`,
  `l0/`, `o0/`, `loader.ts`, `core.ts` — moved unchanged to `adapters/`. Old subpaths
  (`./core`, `./topology/*`, `./l0/*`, `./o0/*`, `./events/*`, `./ds-integration`, `./loader`,
  `./topology-overlay`, `./hardware-topology-source`) alias the new locations in both `exports`
  (node16 resolution) and `typesVersions` (classic resolution). `test/library-boundary.test.ts`
  reads the import graph and fails on a runtime edge from the library into `adapters/`, a
  type-only edge outside a frozen six-entry allowlist, an import from `detectors/` or `baseline/`
  into `fleet/`, or an import from `types/` outside `types/`.
- **Four layering inversions fixed by moving definitions down.** `shouldSuppress` /
  `familiesToSuppress` → `detectors/_suppression.ts` (seven detectors no longer import the L0
  adapter); `BOUND_CLIP` / `BOUND_LAMBDAS` / `gBounded` → `detectors/_bounded-bet.ts`;
  `combineAverage`'s log-mean-exp → `detectors/_evidence.ts:logMeanExp`, shared verbatim with
  `groupAverageEValue`; `median` → `detectors/_linalg.ts`; `WelfordState` →
  `types/primitives.ts`; `MixtureSupermartingaleState` → `types/families/a.ts`. Every previous
  export path re-exports the moved name. No arithmetic changed: 430 tests, same outcomes.
- **The detector registry is generic.** `types/detector-registry.ts`: `DETECTOR_KINDS` (engine-
  owned), `detectorRegistryFor({ signals, familyDSignals?, heuristics? })`, `allDetectorIds`,
  `detectorKindOf`. `guaranteeFor` takes any id a registry can build (signature widened from
  `DetectorId` to `string`) and is proven total over an arbitrary signal set. `DETECTOR_REGISTRY`
  and `DetectorId` are now DeploySignal's instance, built from `LEGACY_DEPLOYSIGNAL_SIGNALS` /
  `LEGACY_DEPLOYSIGNAL_FAMILY_D_SIGNALS` / `LEGACY_DEPLOYSIGNAL_HEURISTICS` in `types/audit.ts`
  and tested equal to the previous literal list id for id, in order. `FAMILY_A_PRIMARY_SIGNALS`
  is an alias of the legacy list.
- **`./guarantees` is exported.** It was absent from the export map, so a node16-resolution
  consumer could not import the guarantee table at all — one reason `guaranteeFor` had zero
  consumer callers. `./adapters/*` is exported.
- **README rewritten** to describe the two trees, the use criteria, and the remaining
  DeploySignal-shaped surface by name. `STATE.md` carries a dated pointer; its body is the
  2026-06-24 snapshot.

## v0.6.12-pre — 2026-09-05

Cut so DeploySignal's control arm (C81 Part 2) can consume the contrast construction and name an
advisory contrast fire by registry id.

- **The contrast null (ADR 0032, C81 Part 1).** `per-shard/contrast.ts`: Tessera's pair contrast
  (`fitContrast` / `applyContrast` / `composeFit` / `fitContrastFast`, with its AR(1) estimator and
  whitener) ported line for line, held in lockstep against Tessera's compiled tools by
  `test/contrast.test.ts` (139,800 comparisons, 0 mismatches); `contrastOf` / `contrastResidual`
  for a treatment/control pair; `CONTRAST_NULL_ENVELOPE` with the premise stated and the fit
  length as the regime. Registered study `validation/contrast-null` (`2026-09-contrast-null`,
  21 cells × 500 × 3 variants, 0 exceptions) **refused the envelope** under its ship rule: the
  shared component cancels exactly (73,500 of 73,500 alert ticks identical), but the contrast's
  estimated OFFSET is the plug-in n ≫ m price (mixture false alerts 0.34 / 0.18 / 0.03 per 1,000
  ticks at fit 60 / 300 / 2000 on iid pairs). The envelope ships as a named refusal with the
  numbers in `admission`; `fleet/e-bh-guarded.ts` admits `contrast_null_mixture` /
  `contrast_null_betting` only under `{ mMuchGreaterThanN }` or `{ trueBaseline }`;
  `DETECTOR_REGISTRY.A` gains `contrast_null_{signal}` and `guarantees.ts` the row. Additive;
  no detector, monitor or consumer path changed; no certification card touched.

## v0.6.11-pre — 2026-09-03

Cut so DeploySignal can report e-BY effect-size intervals for its fired mixture signals (C62 b)
and so the consumers' pins can carry the `e_detector` certification class (C69) and the e-SR
detector (C68, ADR 0029), all of which were on `main` untagged.

- **e-BY intervals for a selected set, and the mixture CS travels level-free (ADR 0030, C62 b).**
  `EvidenceSurface.confidence_sequence` (Family A Gaussian mixture only) now carries the interval
  at the detector's α plus the level-free inputs `(S_t, t, σ², ρ)`; `mixtureConfidenceSequenceAt`
  re-inverts at any level; `fleet/e-by.ts` (`eByLevel`, `eBenjaminiYekutieli`) reports each
  selected signal at `δ|S|/K` with FCR ≤ δ for any selection rule and any dependence
  (Ramdas–Wang 2025 Thm 13.7). Additive; no existing field or verdict moves. Registered study
  `2026-09-e-by-fcr` (results recorded in the ADR's append).

- **The `e_detector` certification class (Amendment v1.C69, C69).** `validation/certification`
  gains a fourth class for run-length guarantees: S2 = the T-censored ARL against `1/alpha_arl`
  (one-sided 95% bound, INCONCLUSIVE between recorded as missing evidence, recomputed from the
  fields), S3 = the house inertness floor plus a delay floor at the class canonical severity
  against the Theorem 4.3 + Prop. B.2 bound evaluated at the effective whitened shift
  `delta·sqrt((1−phi)/(1+phi))` (new status SLOW → ADVISORY), S4 inverted (advisory budget and NOT
  wired into the FDR gate). New optional regime key `null_prefixes` for every class (absent =
  unchanged). First card of the class: `e_sr_mean_shift`, **USE T1** on study
  `2026-09-e-detector-cert` (45 cells over two registered runs, 0 exceptions): all ten in-class
  nulls clear the ARL floor (N2-m30 and N4-p09-m100 only at N = 20,000, both within 15% of the
  floor), N5/N6/N8 refute outside the regime, every canonical delay under its bound (iid 7.1 vs
  13.0; φ = 0.9 estimated 77.8 vs 229.6). Fifteen existing cards re-frozen, byte-identical
  outside pins. No detector or shipped-path code changes.

## v0.6.10-pre — 2026-09-03

Cut so DeploySignal's valid-path routing (C64 a) can name its fires: the registry ids below.
Also carries the C63 fleet merging (ADR 0028) and the C66 arl-delay study artifacts that were
on `main` untagged.

- **Registry ids and a guarantee row for the terminal safe-t path (C64 a).** `DETECTOR_REGISTRY.A`
  gains `safe_t_e_value_{signal}` for the six Family A signals, and `guarantees.ts` a row with the
  new class `e_value_terminal` (a genuine e-value at one pre-scheduled look; not an e-process),
  `alphaPolicy: 'classical_epoch_alpha'`, the live `SAFE_T_ENVELOPE`, axis 3 `e_value`. Evidence:
  the C64 (d) valid-path power study (deploysignal `studies/valid-path-power`, run
  `2026-09-03T18182Z`; knowledge `stats/valid-path-power-2026-09-03`). No detector code changes;
  DeploySignal's routing consumes the ids.

- **Martingale merging in the fleet layer (ADR 0028, `fleet/combine.ts`).** `combineMartingale`
  (`∏(1 − λ_k + λ_k e_k)`, predictable λ, Ramdas–Wang 2025 Definition 8.10) and `adaptiveLambdas`
  (the empirically adaptive bet, Example 8.14, γ = ½ default; bisection on the concave objective).
  `combineProduct` now requires `{ sequential: true }` and throws otherwise (it is the all-in bet,
  Proposition 8.16); `combineProductUnguarded` keeps the raw sum for harnesses. No shipped path
  called the product.

## v0.6.9-pre — 2026-09-02

Cut so the Family E advisory path (C65) reaches DeploySignal, whose guards (PR #84) are
already on its `main`. Merged as engine PRs #74 (C61, with the missing `exports` entry for
`types/verdict-extensions/evidence-surface`) and #76 (C65; #75 had merged into its stacked base
after the base merged and never reached `main`).

- **Family E at zero budget is advisory, not silent (`detectors/conformal.ts`, WORKLIST C65,
  the C25 ruling).** `per_family.E = 0` used to make the `1/α` calibration guard read `n + 1 < ∞`
  and suppress Family E on every tick. It now evaluates at the nominal `DEFAULT_ALPHA_E`, and a
  fire carries `alpha_spent: 0` with `reason_code: 'advisory_zero_budget'` (`asAdvisory`). The
  consumer keeps an advisory fire out of its rollback path; DeploySignal's guards land with its
  profile change. Budgeted profiles (`E > 0`) are byte-identical.

- **Axis 3 of the guarantee table: the (ε, δ)-approximate e-value form (`guarantees.ts`,
  WORKLIST C61).** Every row states what its statistic is under H0 in Ramdas–Wang 2025's terms
  (Definition 10.1): `e_value`, `epsilon` (a measured c − 1 at a stated horizon and K; FDR ≤
  α(1+ε) by Theorem 10.24), `epsilon_growing` (no constant prices it — the Family A plug-in rows,
  with the measured κ = 0.8445 and the law ε_T = e^{κT/m} − 1), `not_e_value`, or `unrecorded`.
  `APPROXIMATE_E_VALUE_BY_CONSTRUCTION` does the same for safe-t, UI, sequential UI, and the
  retracted BF (the one constant ε, 0.155). Additive field on `GuaranteeRow`; `guaranteeManifest()`
  carries it. `_hotelling-safe.ts`'s header no longer claims Ville validity at 1/α on a path that
  ships a bootstrap threshold. `knowledge/stats/pages/ramdas-wang-2025.md` §1.

## v0.6.8-pre — 2026-09-02

The log-domain evidence surface and the live validity instruments, from the operator's
2026-09-01 question on using testing-by-betting for metrics insight
(`knowledge/stats/pages/e-betting-metrics-2026-09-02.md` carries the literature check).
Additive only: no verdict, statistic, threshold, fire tick, α accounting or wealth book moves.

- **`DetectorVerdict.evidence?` (ADR 0027, `types/verdict-extensions/evidence-surface.ts`).**
  The five per-tick wealth detectors (Family A betting and mixture, safe-Hotelling, the spectral
  e-detector, the Family C betting e-process) emit log-wealth, the realized log-increment, the
  bet, `nats_to_threshold` with `threshold_kind ∈ {ville, bootstrap, priced}`, the realized
  growth rate, and `anytime_p = 1/max wealth`. States gain an optional running-max field; the
  mixture records its uncapped log (`log_M_t`) so the evidence survives the 120-nat cap of the
  linear view. Validity boundary stated on the type: on an estimated-baseline path these are
  bookkeeping, not evidence.
- **e-BH `log_threshold_e` and `log_margin` (`fleet/e-bh.ts`).** The realized selection
  threshold `log(N/(q·max(K,1)))` and each input's log-margin to it; margin ≥ 0 iff selected,
  checked on 200 random snapshots. Zero e-values floor at `−LOG_MAX_WEALTH`.
- **`fleet/calibration-monitor.ts`.** Tessera's runtime calibration monitor ported
  (bounded/gaussian increments, per-λ capital average, sticky revocation at `1/α_cal`) with its
  tests, contract-agnostic; plus the increment estimator `E[exp(Δ log M)]` as a REPORTED
  instrument (`refutedAboveOne` is its only claim).
- **`detectors/mixture-confidence-sequence.ts` and `validation/mixture-cs/`.** The closed-form
  inversion of the Howard normal mixture the Family A detector already computes, under a
  pre-registered study; not wired into any verdict.

- **`guaranteeManifest()` includes the `core.ts` heuristic layer (`fa7573b`).** The
  `HEURISTIC_CORE_GUARANTEE` row introduced at v0.6.7-pre is now part of the manifest a consumer
  reads, not only an export.
- **CI: the release-push tag race on the staleness job documented (`75eb6df`).**

⚠️ **Interface notes:** every field is optional or new. DeploySignal reads `evidence` into
`evidence_outlook` and `DetectorTripV2` as of its PR #82 (keys omitted when absent);
`tessera-rng`'s `buildSurface` ignores the new e-BH fields until it reads them. Certification
cards for the five touched detectors were re-frozen in a dedicated commit (`fc84e2e`) with
`cert:verdict` byte-identical. Merged as PR #73 (`97406e2`).

## v0.6.7-pre — 2026-08-22

Cut after an external review (2026-08-21) found the release discipline lapsed: `v0.6.6-pre`
(`8b611aa`, 2026-07-31) sat 303 commits and 3 weeks behind main while README's pin advice
still pointed consumers at it. A consumer at that pin has **no `guarantees.ts`, no
`fleet/e-bh-guarded.ts`, and the Family D rolling-window runtime that WORKLIST C53 records
as refuted** — re-pin deliberately. Entry reconstructed from `git log 8b611aa..e824257`
(the `v0.6.6-pre` entry is the precedent). CI now carries a tag-staleness tripwire that
fails a push to main when the latest tag falls >21 days or >20 detector-semantics commits
behind, so this lapse cannot recur silently.

- **The engine's own guarantee table (`guarantees.ts`, WORKLIST C4, PR #43).** Every
  registry detector id resolves to exactly one row (totality enforced by
  `test/guarantees.test.ts`); axis 1 is the validity class, axis 2 the estimated-baseline
  regime, with `'unrecorded'` as the honest blank. Family D inflation measurements state K
  beside T (C54, `87d0d90`). 2026-08-22: the `core.ts` heuristic layer (TrendBuffer,
  `trendStrength`, `effectiveThreshold`, `computeVerdict`, `WARMUP_CONFIG`) is covered by a
  parallel `HEURISTIC_CORE_GUARANTEE` export — heuristic, spends no α, hand-tuned constants
  with no derivation trace, sole production caller the Family B rules — and the Family B row
  names it.
- **Guarded e-BH entry point (`fleet/e-bh-guarded.ts`).** `assertValidForFdrPath` had zero
  production callers across six repos until 2026-08-02; the guarded entry calls it on every
  input (`fleet/e-bh-guarded.ts:82`), `fleet/localize` is migrated to it (`8a5764b`), and
  the FDR path gates on the AR(1) coefficient (#50). Envelope type fix: the union members
  added 2026-08-02 make previously-unpassable envelopes compile (`validity-envelope.ts`).
- **Family D repaired and priced.** The e-detector evaluates once per disjoint window, not
  once per tick (`d3d6d06`): FAR 0.0005 against the rolling variant's 0.576 at oracle
  parameters. Measured NOT an e-process under finite-K calibration — E[M_T|H0] = 1.0636
  (T=300) / 1.1076 (T=900) at K=400 (family-d-emean run-20260818T222835Z) — and priced by an
  optional c-bound (`bb56070`): firing at c/α restores FDR ≤ α; `e_value_inflation_bound`
  absent means unpriced inflation. `SpectralInflationBound` carries K beside T
  (`types/families/d.ts`, C54).
- **Classical Page-CUSUM fully retired (Q69.D / C8, `0f7b197`).**
  `detectors/_page-cusum-classical.ts` deleted (`evaluateFamilyAShadow`, `evaluateCUSUM`,
  `lookupCellParams`); `FamilyAShadowCtx` relocated to `_page-cusum-core.ts`; the
  `family_A_page_cusum` NAB arm removed — best-of-A is now over the two Ville A-detectors.
- **New candidate detector modules, all UNWIRED** (registered but not routed to production):
  group-average e-value (K2), conformal point-tail bet (K4), periodogram betting e-process
  (K3), block-conformal shape bet (K6), shape-ECDF accumulator (K6-slow), and the shape-
  kurtosis e-value (built, battery-run, **refuted** — kept with its study record, #49).
- Studies and certification landed alongside: family-d-emean (Amendment A1 + corrections),
  family-c witness-centering (E1 refuted as derived), grapa-stability, φ-regime (C43),
  strided-A (C50), across-draw (C51), K5/K6 grids, certification census 2434→2442.

⚠️ **Interface notes:** (1) the classical Page-CUSUM API is gone — consumers importing
`_page-cusum-classical` must move to the mixture path; (2) the Family D e-detector fires on
disjoint window boundaries, not per tick — fire timing differs from `v0.6.6-pre`; (3) e-BH
consumers should enter through `fleet/e-bh-guarded.ts`, which refuses out-of-envelope
e-values that `fleet/e-bh.ts` accepted silently.

## v0.6.6-pre — 2026-07-31

Released without an entry at the time (`8b611aa`); reconstructed from
`git log 0374677..8b611aa` on 2026-07-31. **No detector under Families A, C or D changed.**

- **Family C registry gap closed (`2a36ff2`).** `sequential_mmd_betting_e_process` is now a
  registered `DETECTOR_REGISTRY.C` id. Before this, the Q67 v2 canonical evaluator emitted that
  signal name while no such id existed, so `_audit-families.ts`'s unrecognized-signal fallthrough
  attributed those fires to the legacy `sequential_mmd` id instead of the evaluator that produced
  them. Audit records now attribute canonical-evaluator fires correctly; `sequential_mmd` remains
  registered as the fallback target.
- **Conformal singular branches tagged (`01b1aae`)**, alongside a de-branding scrub.
  `detectors/conformal.ts` is the only detector file touched in this release, and the change is
  annotation rather than arithmetic.
- **AR(1) short-baseline guard coverage (`0f0baee`)** — tests for `computePerSignalAr1Phi` on
  short baselines. No production-path change.
- Docs: point at the knowledge wiki as the single entry point (`2becdb6`).

⚠️ **Interface note:** `2a36ff2` changes which id a Family C MMD fire is *attributed to* in audit
records. Consumers that group or count by `sequential_mmd` will see those fires move to
`sequential_mmd_betting_e_process`. Verdicts and α accounting are unaffected.

## v0.6.5-pre — 2026-07-29

- **Log-domain wealth (ADR 0026):** the three multiplicative e-process detectors
  (safe-Hotelling, betting, spectral e-detector) now keep exact log-wealth (`log_M`) as the
  single source of truth; the linear `M` is a `Number.MAX_VALUE`-saturating view — per-leaf
  e-values can no longer overflow to `Infinity` → JSON `null` inside a claimed shift band
  (the Tessera-RNG ADR-0063 measured defect at δ=32), and overflow is no longer absorbing.
  NaN observations hold wealth instead of poisoning it; JSON-null `log_M` heals instead of
  silently resetting. `eBenjaminiHochbergLog` added for log-domain e-BH consumers.
  ⚠️ In-range `M` may differ from v0.6.4-pre in final ulps (`exp(Σz)` vs `Π exp(z)`) —
  decision semantics preserved up to ulp-boundary knife-edges; re-pin deliberately.
- **Sequential (predictable-plug-in) UI e-process (ADR 0025):** `E_t` = predictable-numerator
  conditional likelihood over the profiled composite null {Gaussian AR(1), any φ, any σ²} —
  `E[E_τ] ≤ 1` at every stopping time including near-unit-root φ, no empirical crutch; audit
  F6 closed by construction. Honest power recorded: parity with fixed-split UI at 2.5σ; the
  free-φ composite null absorbs small steps.

## v0.6.4-pre — 2026-07-28

- **Covariate-augmented statistical residualizer (ADR 0023):** `fitCovariateResidualizer` /
  `oneStepResiduals` — baseline-window fit, frozen weights, one-step-ahead innovations only,
  strict-exogeneity lint. Tessera ADR 0024 G2's cheap arm.

## v0.6.3-pre — 2026-07-02

- **Calibrated group attribution (ADR 0022):** `attributeCommonMode` gains opt-in `per_shard_e_values`
  / `fleet_fire_rate` / `coincidence_window_s`; candidates are annotated with `group_e_value`
  (arithmetic mean over ALL group members — validity inherited from the inputs), `binom_tail`
  (size-calibrated Binomial(g, α̂) co-firing tail — the raw ≥2-count rule false-candidates
  quadratically in group size), and `group_size`; a temporal coincidence window replaces the
  fires-days-apart clustering. Legacy calls byte-identical.
- **Leave-one-out factors for small domains (ADR 0022):** domains with 2–5 members are deflated once,
  post-sweeps, against per-member leave-one-out factors — no self-absorption (2-member faulty residual
  carries ~7.9/8 of the step vs ~4.0/8 before); the ≤3-member sibling mirror is intrinsic and
  documented (localize at pair granularity or route to a Mode-B contrast). Larger domains bit-for-bit
  unchanged. 11 new tests; 237/237.

## v0.6.2-pre — 2026-07-02

- **⚠️ Validity correction (2026-07-02 math audit — Tessera `research/2026-07-02-math-audit.md`):**
  the nuisance-robust BF (`nuisanceRobustBFEValue`, ADR 0004 PR A) is **not a valid e-value** —
  recentering by the estimated calibration mean breaks the proper-prior property; exact ideal-case
  E[BF|H0] = (1+2x)/√((1+x)(1+3x)) ≈ **1.155** at every calibration length (bounded: FDR ≤ 1.155·q).
  The function is now `@deprecated`, its envelope reads `validUnderEstimatedBaseline: false` (so
  `isValidForFdrPath`/`assertValidForFdrPath` no longer auto-admit it), and all pointers route to
  **safe-t** (`safeTwoSampleTEValue`, ADR 0005) as the theorem-valid substitute. New regression test
  demonstrates E[BF|H0] > 1 in an MC-sampleable regime (x=1 → ≈1.06, matching the exact formula).
  **Behavioral change:** callers that fed the BF to the FDR gate must either switch to safe-t (same
  call signature) or pass an explicit `FdrPathAssertions` regime assertion.
- **UI e-value wording:** the "E[e|H0] ≤ 1 BY CONSTRUCTION for ANY φ" claim is corrected to
  **empirically audited** — the split-LRT independence premise fails for the interleaved cal/test
  pattern at φ ≠ 0 (proof gap; MC shows ~6× margin, no observed violation). Envelope notes + ADR 0010
  updated; a sequential/predictable numerator is the known by-construction fix.
- ADR 0004 + ADR 0010 carry the matching correction notes.

## v0.6.1-pre — 2026-06-29

- **Release hygiene only — no functional change.** Aligns the published tag with
  the `package.json` `version` field. The `v0.6.0-pre` tag was cut without
  bumping the field (it read `0.5.0-pre`), so consumers pinning a tag resolved a
  package whose internal version disagreed. This release is tagged `v0.6.1-pre`
  with the field set to `0.6.1-pre` so tag == version. Content is identical to
  the `v0.6.0-pre` entry below.

## v0.6.0-pre — 2026-06-29

- **L1 ingestion contract** (ADR 0020) + **calibrator port** (ADR 0021) — the
  ingestion-side kit that feeds the baseline compiler.
- **Multivariate per-cell baseline compiler (Family-C)** — completes the L1 kit:
  per-cell mean vectors + robust covariance for the joint-vector detectors.
- **Seasonal clean-null baseline kit + charter** (ADR 0019) and the detector
  bake-off capstone validating the full layered pipeline.
- **Fleet frontier closeout** (ADRs 0013–0018) — detection-oriented common-mode,
  the `localizeFaults` ranking path, `leaveOutGroups`, and the per-shard
  instrumented common-mode loading model.
- The universal-inference e-value and ADR 0009–0012 items below (previously
  staged under "Unreleased") ship in this tag.

- **`detectors/universal-inference-e-value.ts`** (ADR 0010) — a split likelihood-ratio
  (universal-inference) e-value for an AR(1) mean shift. `E[e|H0] ≤ 1` **by construction for any φ**
  including near unit root, and BOUNDED (no `(ν+1)/2`-exponent catastrophe) — resolving the safe-t
  φ-floor that ADR 0009 showed is fundamental for any deflation fix. Independently cold-eye-verified
  (8M+ draws; worst `E[e|H0]` ≈ 0.27, max single e ≈ 800). Caveat: exact validity needs the Gaussian-AR(1)
  model to contain the H0 truth (well-specification) — validate on the real substrate. Additive.
- **ADR 0012** (docs) — real **GWDG GPU** telemetry validation (Zenodo 19052367): per-shard `E[e|H0] ≤ 1`
  is NOT achievable on real GPU telemetry even after baseline-lifecycle + common-mode (within-window
  nonstationarity is irreducible) — refines ADR 0011, matches the project's per-shard finding. But the
  **fleet-FDR** guarantee holds: multi-factor common-mode → UI → e-BH keeps fleet FDP ≤ q (1.1%), and the
  UI's bounded tail is load-bearing (the safe-t's 1e64 tail blows fleet FDP to 21%). Deploy at the
  fleet-FDR layer. Envelope notes corrected.
- **ADR 0011** (docs) — real-telemetry validation of the universal-inference e-value (47 NAB series):
  robust to real heavy tails (excess kurtosis ≤ 1540 → still valid), but the constant-mean assumption is
  load-bearing — raw telemetry violates `E[e|H0] ≤ 1` (16/46 series), baselined residuals do not (0/46).
  ⇒ feed it the common-mode / baseline-lifecycle output, not raw series. Envelope notes strengthened.
- **ADR 0009** (docs) — the φ-adaptive deflation wall (four control mechanisms all fail near unit root;
  corrects ADR 0007's tail-vs-mean conflation) and the #3 robust-e-process reconfirmation (median best;
  MoM/clipping inert).

## v0.5.0-pre — 2026-06-24

**Post-release research arc (ADRs 0005–0008) — read the primary e-betting
literature and closed the gaps with known solutions.** Strictly additive on top
of v0.4.0-pre; the vendored betting/mixture detectors are byte-unchanged. Full
suite 186 pass / 0 fail. Every guarantee-affecting step taken from the primary
theorem (not the survey) and independently cold-eyed.

- **`detectors/safe-t-e-value.ts`** (ADR 0005, #26) — the safe-t
  (right-Haar / GROW) e-value: integrates σ out under the improper `1/σ` prior,
  exactly σ-invariant and GROW-optimal. KEY FINDING: this **reattributes the
  calibration floor** — it is the AR(1) **φ plug-in**, not the variance (oracle
  φ is valid at all `cal`; estimated φ inflates below ~100). `MIN_CALIBRATION`
  retained; integrating φ out becomes the sharpest open item (ADR 0007 #1).
- **`fleet/e-bh-conditional-calibration.ts`** (ADR 0006, #28) — Lee–Ren
  conditional-calibration boosting via a self-contained **closed-form** rule for
  our pivotal null (`FIRE ⟺ thrObs·P(ẽ_j≥e_j) ≤ E[ẽ_j]`): provably valid (subset
  of the exact-φ firing), a deterministic superset, exact (no Monte Carlo, no
  cliff). ~2× power (0.35→0.70) at FDR ≤ q under arbitrary dependence.
  Threshold-sharpening **dropped** — Blier-Wong–Wang Prop 5 shows it gives
  nothing under arbitrary dependence.
- **ADR 0007 (#27, docs)** — open-frontier findings. #1 integrate φ out:
  **validity solved** (HAC effective-d.o.f. gives uniform-over-φ validity incl.
  near-unit-root), power-calibration partly fundamental and **open**. #3 robust
  e-process: median-of-means underperforms the existing center — **no
  construction, open**.
- **`fleet/multi-factor-common-mode.ts`** (ADR 0008, frontier #2, #29) —
  contamination-robust multi-factor common-mode via alternating robust factor
  fit; heterogeneous-fleet FDP **0.62 → 0.007**. Cold-eye corrected 3 overclaims
  (fault-absorption magnitude, step-dependent power, r-conditionality); ships a
  `factorDeflationEnergy` scree to pick the factor count r.

## v0.4.0-pre — 2026-06-24

**ADR 0004 — the nuisance-robust evidence stack** (PRs #21–#25). Promotes the
Tessera-validated statistical primitives into the engine per the
engine/consumer charter. Strictly additive — no changes to existing detector
math; the vendored betting/mixture detectors are byte-unchanged.

- **`detectors/nuisance-robust-bf-e-value.ts`** (PR A) — the missing *valid*
  per-shard e-value: a two-sample Bayes factor on AR(1)-whitened residuals
  (mean integrated out), `E[BF|H0] ≤ 1` by construction. Gated to
  `cal.len ≥ MIN_CALIBRATION_FOR_VALIDITY` (100).
- **`fleet/common-mode.ts`** (PR B) — `robustLocation` (redescending
  Tukey-biweight M-estimator) + `contaminationRobustResiduals`: the
  contamination-robust fleet common-mode. With PR A + e-BH this is the
  FP/FDR-by-construction pipeline.
- **`detectors/distributional-signature.ts`** (PR C) — variance/trend/collapse
  scores (the BF's same-variance complement). The trend statistic runs on
  whitened innovations (the load-bearing valid-null fix).
- **`per-shard/baseline-lifecycle.ts`** (PR D) — the epoch-level drift-trigger
  decision machine (`freshBaselineLifecycle` / `updateBaselineLifecycle`):
  re-record on sustained alarm rate, not per-fire run-length.
- **`detectors/validity-envelope.ts`** + **`fleet/guarantee.ts`** (PR E) — the
  honesty layer: a shared `ValidityEnvelope`, the FDR-path gate
  (`isValidForFdrPath` / `assertValidForFdrPath`) labelling the plug-in
  betting/mixture e-values invalid-under-estimated-baselines, and
  `assembleFleetGuaranteeConditions` surfacing the by-construction conditions.

Each PR independently cold-eyed. Full suite 168 pass / 0 fail.

## v0.3.1-pre — 2026-05-28

**Cluster-topology extension types** (PR #12). Adds optional
`ClusterTopologyKind` + `ClusterEdgeRelationship` at
`types/verdict-extensions/cluster-topology` (subpath import + barrel
re-export) for consumers modeling NVL-class GPU fabrics, scale-out
fabric tiers, and federated multi-cluster campuses.

Strictly additive — no changes to existing `NodeKind`,
`EdgeRelationship`, `TopologyNode`, `TopologyEdge`, or
`TopologySnapshot`. Non-cluster consumers see zero schema-surface
churn. Originally motivated by clustersynth
(github.com/johnpatrickwarren-oss/clustersynth).

## v0.3.0-pre — 2026-05-26

**Headline: Production-AR substrate calibrator + format.** Offline-fittable
calibration substrate decouples calibration from runtime detection;
external consumers (Anvil, Tessera, future deploysignal deployments)
can fit AR(1) / AR(p) / seasonal / spectral parameters once per
calibration cycle against representative production data and the
engine consumes the resulting JSON.

### What's new

- **`tools/fit-production-substrate.ts`** + CLI bin `ds-engine-fit-substrate`:
  reads a CSV of production observations, emits a versioned substrate
  JSON. Opt-in fits for AR(p) Yule-Walker (`--ar-p`), seasonal-naive
  decomposition (`--seasonal`), spectral bootstrap (`--spectral`).
- **`tools/load-production-substrate.ts`**: schema-validating loader
  + three consumer mappers translating substrate fields into detector-
  ready config blocks.
- **`types/production-ar-substrate.ts`**: schema version `phase-e-slice10-v1`
  with literal discriminator (no silent migration). Required: baseline
  + AR(1). Optional: AR(p), seasonal, spectral.

### Q70 calibration-layer infrastructure (SLICE 4 through 7)

- **AR(1) pre-whitening + innovation variance + spectral bootstrap calibration**
  (SLICE 5, PR #4): Yule-Walker single-lag pre-whitening at dispatch;
  per-dataset 99th-percentile spectral bootstrap; 1000-tick post-fire
  cooldown.
- **Anomaly-likelihood smoothing** (SLICE 6, PR #5): Numenta-style
  persistence filter (emit only when ≥ threshold fires in rolling
  window); dedupes spurious single-tick fires.
- **Howard-Ramdas-2021 mixture-supermartingale wired to NAB dispatch**
  (SLICE 7, PR #6): the architecturally correct anytime-valid mean-shift
  detector. Closes the SLICE 1-3 deferred §7 LIL application-formula
  question — the LIL primitive is for empirical-CDF / quantile work
  per the confseq library docstring, NOT mean-shift. The mixture-
  supermartingale was already shipped at Q66; SLICE 7 wires it.

### Phase E calibration-regime expansion (SLICE 8 through 11)

- **AR(p) multi-lag Yule-Walker + AIC order selection** (SLICE 8, PR #7,
  opt-in via `useArPCalibration`): Levinson-Durbin recursion; AIC
  picks `p̂ ∈ [1, min(N/10, 30)]`.
- **Seasonal-naive decomposition + AR(1) residual** (SLICE 9, PR #8,
  opt-in via `useSeasonalDecomposition`): ACF first-peak period
  detection with threshold 0.25; per-phase mean subtraction; AR(1)
  refit on deseasonalized residual.
- **Production-AR substrate file format + CLI tools** (SLICE 10, PR #9).
- **Phase E close memo + cross-detector calibration regime checklist**
  (SLICE 11, PR #10).

### Honest empirical finding (NAB)

| Detector / Slice | 4 | 5 | 6 | 7 | 8 (+AR(p)) | 9 (+seasonal) | 8+9 |
|---|---|---|---|---|---|---|---|
| family_A_betting | 0.00 | 21.92 | 29.85 | 29.85 | 29.96 | 29.85 | 29.96 |
| family_A_page_cusum | 17.07 | 34.36 | **35.50** | 35.50 | 29.23 | 30.57 | 26.52 |
| family_A_mixture_supermartingale | — | — | — | 23.45 | 23.62 | 23.09 | 23.66 |
| family_D_spectral | 17.14 | 26.55 | 29.79 | 29.79 | 29.79 | 29.79 | 29.79 |

The NAB combined acceptance gate (Family A ≥ 50 AND Family D ≥ 40) is
**not crossed in this release**. The work delivered the empirical
proof that the structural ceiling is detector-class-shaped, not
calibration-shaped — aligning with Wu-Keogh 2021's broader critique
of windowed anomaly-detection benchmarks. NAB is not the credential
target for v0.3.

### Defaults (unchanged from v0.2)

| Option | Default | Why |
|---|---|---|
| `usePrewhitening` | true | SLICE 5 single-lag AR(1); validated |
| `useAnomalyLikelihoodSmoothing` | true | SLICE 6; validated |
| `useArPCalibration` | false | SLICE 8 NAB-degrading; opt-in |
| `useSeasonalDecomposition` | false | SLICE 9 NAB-degrading; opt-in |

Default `node dist/tools/run-nab-per-dataset.js` reproduces v0.2.0-pre
SLICE 6 numbers exactly. No consumer-facing regressions.

### What this means for consumers

- **Production deploysignal**: adopt the substrate calibrator;
  precompute substrate JSONs once per calibration cycle from your
  production data; engine consumes them via `loadProductionSubstrate`.
- **Anvil**: pin to v0.3.0-pre when chaos-experiment substrate work
  is ready (consumer-side decision; this release is the green light
  on the engine side).
- **Tessera**: pin bump optional; no breaking changes for existing
  consumers.

### Test count

- v0.2.0-pre baseline: 33 tests
- v0.3.0-pre: **93 tests** (60 new across SLICEs 5-11)

### Anti-scope preserved

- Zero `engine/detectors/*` internal modification in this release.
  All math primitives (mixture-supermartingale, AR(p), seasonal) live
  in new files under `detectors/`; dispatch logic lives in `tools/`.
  Q58 / Q59 / Q60 anti-scope intact.

## v0.2.0-pre — 2026-05-XX

Q70 SLICE 2/3 (PR #3): §7 EmpiricalProcessLILBound math primitive +
library-tight C bisection + calibrator stamping. Per-detector
dispatch wiring deferred pending architect cross-check (closed at
SLICE 7).

## v0.1.0-pre — 2026-04-XX

Initial extraction from DeploySignal main@5a72371; package boundary
+ types-barrel decoupling + verifiable tarball (R90).
