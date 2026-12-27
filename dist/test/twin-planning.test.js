"use strict";
// test/twin-planning.test.ts — ADR 0036: the bake-length planning figure. It is a POWER statement;
// validity never reads it.
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const twin_planning_1 = require("../per-shard/twin-planning");
const _paired_bet_1 = require("../detectors/_paired-bet");
const _seeded_1 = require("./_seeded");
(0, node_test_1.test)('sign: 0.2 excess at alpha 0.05 is ln(20) / 0.08 ticks', () => {
    const got = (0, twin_planning_1.ticksToDetect)({ kind: 'sign', excessProbability: 0.2, tieRate: 0, alpha: 0.05 });
    strict_1.default.ok(Math.abs(got - Math.log(20) / 0.08) < 1e-9, `${got}`);
});
(0, node_test_1.test)('sign: ties stretch the bake by 1 / (1 − tieRate)', () => {
    const a = (0, twin_planning_1.ticksToDetect)({ kind: 'sign', excessProbability: 0.2, tieRate: 0, alpha: 0.05 });
    const b = (0, twin_planning_1.ticksToDetect)({ kind: 'sign', excessProbability: 0.2, tieRate: 0.5, alpha: 0.05 });
    strict_1.default.ok(Math.abs(b - 2 * a) < 1e-9);
});
(0, node_test_1.test)('rate: share 0.5, odds 2, 20 bad events per tick at alpha 0.05 is ~20.35 ticks', () => {
    const got = (0, twin_planning_1.ticksToDetect)({ kind: 'rate', canaryShare: 0.5, oddsRatio: 2, badEventsPerTick: 20, alpha: 0.05 });
    strict_1.default.ok(Math.abs(got - 20.35) < 0.1, `${got}`);
});
(0, node_test_1.test)('no effect plans an infinite bake', () => {
    strict_1.default.equal((0, twin_planning_1.ticksToDetect)({ kind: 'sign', excessProbability: 0, tieRate: 0, alpha: 0.05 }), Infinity);
    strict_1.default.equal((0, twin_planning_1.ticksToDetect)({ kind: 'rate', canaryShare: 0.5, oddsRatio: 1, badEventsPerTick: 20, alpha: 0.05 }), Infinity);
});
(0, node_test_1.test)('sign: the simulated median crossing tick lies within [0.8x, 3x] of the plan', () => {
    const plan = (0, twin_planning_1.ticksToDetect)({ kind: 'sign', excessProbability: 0.2, tieRate: 0, alpha: 0.05 });
    const rng = (0, _seeded_1.lcg)(31);
    const ticks = [];
    for (let r = 0; r < 400; r++) {
        let s = (0, _paired_bet_1.initPairedBet)();
        for (let t = 1; t <= 2000; t++) {
            s = (0, _paired_bet_1.updatePairedBet)(s, { lo: 0, hi: 1, nullMean: 0.5 }, rng() < 0.7 ? 1 : 0);
            if ((0, _paired_bet_1.pairedBetWealth)(s) >= 20) {
                ticks.push(t);
                break;
            }
        }
    }
    ticks.sort((a, b) => a - b);
    const median = ticks[Math.floor(ticks.length / 2)];
    strict_1.default.ok(median >= 0.8 * plan && median <= 3 * plan, `median ${median}, plan ${plan}`);
});
(0, node_test_1.test)('inputs out of range throw', () => {
    strict_1.default.throws(() => (0, twin_planning_1.ticksToDetect)({ kind: 'sign', excessProbability: 0.6, tieRate: 0, alpha: 0.05 }), RangeError);
    strict_1.default.throws(() => (0, twin_planning_1.ticksToDetect)({ kind: 'rate', canaryShare: 0, oddsRatio: 2, badEventsPerTick: 20, alpha: 0.05 }), RangeError);
});
(0, node_test_1.test)('ADR 0038: marginOddsRatio moves the null share; 1 reproduces ADR 0036; it must lie in [1, oddsRatio)', async () => {
    const { ticksToDetect } = await Promise.resolve().then(() => __importStar(require('../per-shard/twin-planning')));
    const base = { kind: 'rate', canaryShare: 0.5, oddsRatio: 2, badEventsPerTick: 12.2, alpha: 0.025 };
    strict_1.default.equal(ticksToDetect(base), ticksToDetect({ ...base, marginOddsRatio: 1 }));
    strict_1.default.ok(ticksToDetect({ ...base, marginOddsRatio: 1.2 }) > ticksToDetect(base));
    strict_1.default.equal(ticksToDetect({ ...base, marginOddsRatio: 2 }), Infinity); // no effect beyond the margin
    strict_1.default.throws(() => ticksToDetect({ ...base, marginOddsRatio: 2.5 }), /marginOddsRatio/);
    strict_1.default.throws(() => ticksToDetect({ ...base, marginOddsRatio: 0.9 }), /marginOddsRatio/);
});
// ── the tick floor and the traffic limit (plan 2026-12-26-twin-tick-floor-h) ─────────────────────────
(0, node_test_1.test)('floor: one tick multiplies the wealth by at most 1 + FRACTION·(1 − m)/m, whatever the observations', () => {
    const rng = (0, _seeded_1.lcg)(7);
    for (const m of [0.5, 0.3, 0.7]) {
        const cap = 1 + (_paired_bet_1.PAIRED_BET_MAX_FRACTION * (1 - m)) / m;
        for (const draw of [() => 1, () => rng(), () => (rng() < 0.9 ? 1 : 0)]) {
            let s = (0, _paired_bet_1.initPairedBet)();
            for (let t = 1; t <= 60; t++) {
                s = (0, _paired_bet_1.updatePairedBet)(s, { lo: 0, hi: 1, nullMean: m }, draw());
                strict_1.default.ok(s.log_K <= t * Math.log(cap) + 1e-9, `m ${m}, tick ${t}: log wealth ${s.log_K} over ${t * Math.log(cap)}`);
            }
        }
    }
});
(0, node_test_1.test)('floor: rollbackTickFloor is ceil(ln threshold / ln 1.5) at the equal split: 8, 10, 11 at thresholds 20, 40, 60', () => {
    strict_1.default.equal((0, twin_planning_1.rollbackTickFloor)({ threshold: 20, nullMean: 0.5 }), 8);
    strict_1.default.equal((0, twin_planning_1.rollbackTickFloor)({ threshold: 40, nullMean: 0.5 }), 10);
    strict_1.default.equal((0, twin_planning_1.rollbackTickFloor)({ threshold: 60, nullMean: 0.5 }), 11);
    // a larger null mean (a rate margin, ADR 0038) lowers the cap's reach and raises the floor
    strict_1.default.ok((0, twin_planning_1.rollbackTickFloor)({ threshold: 40, nullMean: 0.55 }) > 10);
    // a null mean of 1 leaves nothing to bet on
    strict_1.default.equal((0, twin_planning_1.rollbackTickFloor)({ threshold: 40, nullMean: 1 }), Infinity);
    strict_1.default.throws(() => (0, twin_planning_1.rollbackTickFloor)({ threshold: 1, nullMean: 0.5 }), RangeError);
    strict_1.default.throws(() => (0, twin_planning_1.rollbackTickFloor)({ threshold: 40, nullMean: 0 }), RangeError);
});
(0, node_test_1.test)('limit: ticksToDetect is non-increasing in bad events per tick and converges to ticksToDetectLimit', () => {
    for (const oddsRatio of [1.2, 1.5, 2, 5]) {
        const base = { kind: 'rate', canaryShare: 0.5, oddsRatio, alpha: 0.025 };
        const limit = (0, twin_planning_1.ticksToDetectLimit)(base);
        let prev = Infinity;
        for (const e of [1, 3, 10, 30, 100, 1e3, 1e4, 1e6, 1e9]) {
            const got = (0, twin_planning_1.ticksToDetect)({ ...base, badEventsPerTick: e });
            strict_1.default.ok(got <= prev + 1e-9, `odds ${oddsRatio}: ${got} at e ${e} after ${prev}`);
            strict_1.default.ok(got >= limit - 1e-9, `odds ${oddsRatio}: ${got} at e ${e} under the limit ${limit}`);
            prev = got;
        }
        strict_1.default.ok(Math.abs(prev - limit) / limit < 0.01, `odds ${oddsRatio}: ${prev} at 1e9 against the limit ${limit}`);
    }
});
(0, node_test_1.test)('limit: at the equal split and threshold 40 the limit is 83.0, 38.8 and 24.1 ticks for x1.2, x1.5 and x2', () => {
    const at = (oddsRatio) => (0, twin_planning_1.ticksToDetectLimit)({ kind: 'rate', canaryShare: 0.5, oddsRatio, alpha: 0.025 });
    strict_1.default.ok(Math.abs(at(1.2) - 83.0) < 0.1, `${at(1.2)}`);
    strict_1.default.ok(Math.abs(at(1.5) - 38.8) < 0.1, `${at(1.5)}`);
    strict_1.default.ok(Math.abs(at(2) - 24.1) < 0.1, `${at(2)}`);
    // so a x1.2 regression cannot be planned inside a 60-tick bake at any traffic
    strict_1.default.ok(at(1.2) > 60);
});
(0, node_test_1.test)('limit: the smallest odds ratio plannable inside 60 ticks is 1.23, 1.29 and 1.33 at thresholds 20, 40, 60', () => {
    const smallest = (threshold) => {
        let lo = 1.0001, hi = 5;
        for (let i = 0; i < 60; i++) {
            const mid = (lo + hi) / 2;
            if ((0, twin_planning_1.ticksToDetectLimit)({ kind: 'rate', canaryShare: 0.5, oddsRatio: mid, alpha: 1 / threshold }) <= 60)
                hi = mid;
            else
                lo = mid;
        }
        return hi;
    };
    strict_1.default.ok(Math.abs(smallest(20) - 1.228) < 0.005, `${smallest(20)}`);
    strict_1.default.ok(Math.abs(smallest(40) - 1.291) < 0.005, `${smallest(40)}`);
    strict_1.default.ok(Math.abs(smallest(60) - 1.330) < 0.005, `${smallest(60)}`);
});
(0, node_test_1.test)('limit: a sign metric has no traffic input, so its limit is its plan; the margin argument carries through', () => {
    const sign = { kind: 'sign', excessProbability: 0.2, tieRate: 0, alpha: 0.05 };
    strict_1.default.equal((0, twin_planning_1.ticksToDetectLimit)(sign), (0, twin_planning_1.ticksToDetect)(sign));
    const rate = { kind: 'rate', canaryShare: 0.5, oddsRatio: 2, alpha: 0.025 };
    strict_1.default.ok((0, twin_planning_1.ticksToDetectLimit)({ ...rate, marginOddsRatio: 1.2 }) > (0, twin_planning_1.ticksToDetectLimit)(rate));
    strict_1.default.equal((0, twin_planning_1.ticksToDetectLimit)({ ...rate, oddsRatio: 1 }), Infinity);
});
(0, node_test_1.test)('floor <= limit: no plan promises a rollback before the floor', () => {
    // x − x²/2 <= ln(1 + x), so the planner's growth never exceeds ln of the cap's factor
    for (const threshold of [20, 40, 60])
        for (const oddsRatio of [1.2, 1.5, 2, 5, 1e6]) {
            const limit = (0, twin_planning_1.ticksToDetectLimit)({ kind: 'rate', canaryShare: 0.5, oddsRatio, alpha: 1 / threshold });
            strict_1.default.ok((0, twin_planning_1.rollbackTickFloor)({ threshold, nullMean: 0.5 }) <= Math.ceil(limit), `threshold ${threshold}, odds ${oddsRatio}: floor over limit ${limit}`);
        }
});
//# sourceMappingURL=twin-planning.test.js.map