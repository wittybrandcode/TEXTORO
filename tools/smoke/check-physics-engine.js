#!/usr/bin/env node
/**
 * TEXTORO Smoke Check - Physics Dynamics Engine Verification (PHYS-01)
 *
 * Verifies:
 * 1. Mathematical accuracy of analytical ODE spring solver (solveSpring).
 * 2. Settling time calculations (solveSettlingTime) across all 3 regimes.
 * 3. Div-by-zero, negative mass, and singularity guards.
 * 4. Controller registry consistency for physics parameters.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');

// 1. Load live production Easing & Physics Kernel (shared/easing.js + ControllerManager + MotionManager)
const easingPath = path.join(ROOT, 'host', 'expressions', 'shared', 'easing.js');
if (!fs.existsSync(easingPath)) {
    console.error('[SMOKE][physics] FAIL - shared/easing.js not found at ' + easingPath);
    process.exit(1);
}

const easingCode = fs.readFileSync(easingPath, 'utf8');
const sandbox = {};
vm.runInNewContext(easingCode, sandbox);

// Also load inline runtime equivalents from ControllerManager.jsx & MotionManager.jsx
const ctrlSrc = fs.readFileSync(path.join(ROOT, 'host', 'modules', 'ControllerManager.jsx'), 'utf8');
const ctrlSandbox = { $: { global: {} }, _debugLog: () => {}, CONFIG: {} };
vm.runInNewContext(ctrlSrc, ctrlSandbox);
const ctrlEaseCode = ctrlSandbox.getEaseValCode();
const ctrlMathSb = {};
vm.runInNewContext(ctrlEaseCode, ctrlMathSb);

const motionSrc = fs.readFileSync(path.join(ROOT, 'host', 'modules', 'MotionManager.jsx'), 'utf8');
const motionSandbox = { $: { global: {} }, _debugLog: () => {}, CONFIG: {} }; // omit getEaseValCode so EASE_VAL_CODE fallback is exercised directly
vm.runInNewContext(motionSrc, motionSandbox);
const motionMathSb = {};
vm.runInNewContext(motionSandbox.EASE_VAL_CODE, motionMathSb);

const { solveSpring, solveSettlingTime, easeVal } = sandbox;
let fails = 0;

function assert(condition, message) {
    if (!condition) {
        console.error('  FAIL: ' + message);
        fails++;
    } else {
        console.log('  PASS: ' + message);
    }
}

console.log('[SMOKE][physics] Checking parity across shared/easing.js, ControllerManager.getEaseValCode(), and MotionManager.EASE_VAL_CODE...');
for (let et = 0; et <= 7; et++) {
    for (const p of [0, 0.25, 0.5, 0.8, 1]) {
        const ref = easeVal(p, et);
        assert(Math.abs(ctrlMathSb.easeVal(p, et) - ref) < 1e-9, `ControllerManager easeVal(p=${p}, eT=${et}) matches shared/easing.js`);
        assert(Math.abs(motionMathSb.easeVal(p, et) - ref) < 1e-9, `MotionManager easeVal(p=${p}, eT=${et}) matches shared/easing.js`);
    }
}
for (const [k, c, m, t] of [[180, 18, 1, 0.25], [100, 20, 1, 0.3], [100, 30, 1, 0.3], [50, 100, 1, 1.5], [180, 0, 1, 0.234], [0.1, 100, 0.001, 0.5]]) {
    const refS = solveSpring(t, k, c, m, 0.2);
    const refT = solveSettlingTime(k, c, m, 0.2);
    const eqT = (a, b) => (a === Infinity && b === Infinity) || Math.abs(a - b) < 1e-9;
    assert(Math.abs(ctrlMathSb.solveSpring(t, k, c, m, 0.2) - refS) < 1e-9 && Math.abs(motionMathSb.solveSpring(t, k, c, m, 0.2) - refS) < 1e-9, `solveSpring parity (k=${k}, c=${c})`);
    assert(eqT(ctrlMathSb.solveSettlingTime(k, c, m, 0.2), refT) && eqT(motionMathSb.solveSettlingTime(k, c, m, 0.2), refT), `solveSettlingTime parity (k=${k}, c=${c})`);
}

console.log('[SMOKE][physics] Running analytical ODE solver mathematical tests...');

// Test 1: Initial state at t = 0
assert(solveSpring(0, 180, 18, 1, 0) === 0, 't=0 produces exactly 0');
assert(solveSpring(-0.5, 180, 18, 1, 0) === 0, 'Negative t produces 0');

// Test 2: Standard Underdamped Spring (k=180, c=18, m=1)
const tSettle = solveSettlingTime(180, 18, 1);
assert(tSettle > 0.4 && tSettle < 1.5, `Settling time calculated reasonably (${tSettle.toFixed(3)}s)`);

const valMid = solveSpring(tSettle * 0.4, 180, 18, 1, 0);
assert(valMid > 0.9 && valMid < 1.25, `Mid-way displacement oscillates reasonably (${valMid.toFixed(4)})`);

const valSettle = solveSpring(tSettle, 180, 18, 1, 0);
assert(Math.abs(valSettle - 1.0) < 0.05, `Settled value within 5% of target at t_settle (${valSettle.toFixed(4)})`);

// Test 3: Critically Damped (zeta = 1.0, k=100, c=20, m=1)
const valCrit = solveSpring(0.3, 100, 20, 1, 0);
assert(valCrit > 0 && valCrit <= 1.0001, `Critically damped has zero overshoot (${valCrit.toFixed(4)} <= 1.0)`);

// Test 4: Overdamped (zeta = 1.5, k=100, c=30, m=1)
const valOver = solveSpring(0.3, 100, 30, 1, 0);
assert(valOver > 0 && valOver < 1.0, `Overdamped smoothly decelerates (${valOver.toFixed(4)})`);

// Test 5: Velocity boost injection
const valBoost = solveSpring(0.1, 180, 18, 1, 500);
const valNoBoost = solveSpring(0.1, 180, 18, 1, 0);
assert(valBoost > valNoBoost, `Velocity boost accelerates initial rise (${valBoost.toFixed(4)} > ${valNoBoost.toFixed(4)})`);

// Test 6: Safety guards (zero or negative mass, zero stiffness)
assert(!isNaN(solveSpring(0.5, 0, 0, 0, 0)), 'Zero params guard prevents NaN');
assert(!isNaN(solveSpring(0.5, -50, -10, -2, 0)), 'Negative params guard prevents NaN');

// Test 6b: Damping ratio (zeta) invariance when scaling Motion Easing Strength
// k' = k * s^2, c' = c * s, v0' = v0 * s preserves zeta = c / (2 * sqrt(k * m))
(function testStrengthInvariance() {
    const s = 1.6;
    const cases = [
        { name: 'underdamped', k: 180, c: 18, m: 1.0, v0: 0.5, t: 0.18 },
        { name: 'critically damped', k: 100, c: 20, m: 1.0, v0: 0, t: 0.25 },
        { name: 'overdamped', k: 100, c: 30, m: 1.0, v0: 0.2, t: 0.3 }
    ];
    for (const cs of cases) {
        const zOrig = cs.c / (2 * Math.sqrt(cs.k * cs.m));
        const zScaled = (cs.c * s) / (2 * Math.sqrt(cs.k * s * s * cs.m));
        assert(Math.abs(zOrig - zScaled) < 1e-12, `Strength scaling preserves zeta for ${cs.name} (${zScaled.toFixed(6)})`);
        const pOrig = solveSpring(cs.t * s, cs.k, cs.c, cs.m, cs.v0);
        const pScaled = solveSpring(cs.t, cs.k * s * s, cs.c * s, cs.m, cs.v0 * s);
        assert(Math.abs(pOrig - pScaled) < 1e-6, `Strength time-scaling identity holds for ${cs.name} (${pOrig.toFixed(6)} == ${pScaled.toFixed(6)})`);
    }
})();

// Test 6c: Independent RK4 Integrator + Step-Size Convergence (dt = 1e-3, 1e-4, 1e-5) + Critical Continuity + Zero Teleport + PhysicsVisualizer Parity
(function testRK4AndContinuityAndVisualizer() {
    function rk4Spring(tTarget, k, c, m, v0, dt) {
        let y = 0, v = v0;
        const steps = Math.max(1, Math.round(tTarget / dt));
        const h = tTarget / steps;
        const acc = (yy, vv) => (-c * vv - k * (yy - 1)) / m;
        for (let i = 0; i < steps; i++) {
            const k1y = v, k1v = acc(y, v);
            const k2y = v + 0.5 * h * k1v, k2v = acc(y + 0.5 * h * k1y, v + 0.5 * h * k1v);
            const k3y = v + 0.5 * h * k2v, k3v = acc(y + 0.5 * h * k2y, v + 0.5 * h * k2v);
            const k4y = v + h * k3v, k4v = acc(y + h * k3y, v + h * k3v);
            y += (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
            v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
        }
        return y;
    }

    // Verify RK4 O(dt^4) convergence & analytical match across all damping regimes
    const regimes = [
        { name: 'undamped c=0', k: 180, c: 0, m: 1, v0: 0.5, t: 0.4 },
        { name: 'underdamped', k: 180, c: 18, m: 1, v0: 1.5, t: 0.35 },
        { name: 'critical zeta=1', k: 100, c: 20, m: 1, v0: 0.5, t: 0.4 },
        { name: 'overdamped', k: 100, c: 40, m: 1, v0: -0.5, t: 0.5 },
        { name: 'near-crit under', k: 100, c: 19.9998, m: 1, v0: 0, t: 0.5 },
        { name: 'near-crit over', k: 100, c: 20.0002, m: 1, v0: 0, t: 0.5 }
    ];
    for (const rg of regimes) {
        const yAna = solveSpring(rg.t, rg.k, rg.c, rg.m, rg.v0);
        const e3 = Math.abs(yAna - rk4Spring(rg.t, rg.k, rg.c, rg.m, rg.v0, 1e-3));
        const e4 = Math.abs(yAna - rk4Spring(rg.t, rg.k, rg.c, rg.m, rg.v0, 1e-4));
        const e5 = Math.abs(yAna - rk4Spring(rg.t, rg.k, rg.c, rg.m, rg.v0, 1e-5));
        assert(e5 < 1e-6 && e5 <= e3 + 1e-12 && e4 <= e3 + 1e-12, `RK4 convergence & analytical match for ${rg.name} (e3=${e3.toExponential(2)}, e5=${e5.toExponential(2)})`);
    }

    // Critical damping continuity sweep across zeta in [0.9989, 1.0011] (must have ZERO plateau jump > 1e-5)
    let maxStep = 0;
    let prevY = null;
    for (let z = 0.9989; z <= 1.0011001; z += 0.0001) {
        const y = solveSpring(0.5, 100, 2 * z * 10, 1, 0);
        if (prevY !== null) maxStep = Math.max(maxStep, Math.abs(y - prevY));
        prevY = y;
    }
    assert(maxStep < 1e-4, `Continuous transition across critical damping zeta in [0.9989..1.0011] (maxStep=${maxStep.toExponential(2)})`);

    // Critical settling accuracy: residual at solveSettlingTime(100, 20, 1, 0) must be <= 0.0011
    const tsCrit = solveSettlingTime(100, 20, 1, 0);
    const critRes = Math.abs(1 - solveSpring(tsCrit, 100, 20, 1, 0));
    assert(critRes <= 0.0011, `Critical settling residual <= 0.0011 at tSettle=${tsCrit.toFixed(4)}s (res=${critRes.toExponential(3)})`);

    // Undamped c=0 returns Infinity (continuous oscillation, zero 5s snap teleport)
    assert(solveSettlingTime(180, 0, 1, 0) === Infinity, 'Undamped c=0 settling time is Infinity (no 5s hard snap)');

    // Extreme overdamped cancellation check (zeta = 5000: k=0.1, c=100, m=0.001)
    const yExt = solveSpring(1.0, 0.1, 100, 0.001, 0);
    const expectedExt = 1 - Math.exp(-0.001); // exact slow root r1 ~ -k/c = -0.001
    assert(Math.abs(yExt - expectedExt) < 1e-8, `High-zeta (5000) rationalized root avoids cancellation (err=${Math.abs(yExt - expectedExt).toExponential(2)})`);

    // PhysicsVisualizer.js exact parity with shared/easing.js across Strength != 100% and c = 0
    const pvSrc = fs.readFileSync(path.join(ROOT, 'js', 'ui', 'PhysicsVisualizer.js'), 'utf8');
    const pvWin = {};
    const pvSb = { window: pvWin, document: { getElementById: () => null, querySelectorAll: () => [] }, TEXTORO: { UI: {} } };
    vm.runInNewContext(easingCode, pvWin);
    pvSb.window = pvWin;
    vm.runInNewContext(pvSrc, pvSb);
    const PV = pvSb.TEXTORO.UI.PhysicsVisualizer;
    for (const [k, c, m, boost, str, t] of [
        [180, 18, 1, 50, 100, 0.25],
        [180, 18, 1, 50, 160, 0.25],
        [180, 18, 1, 50, 50, 0.25],
        [180, 0, 1, 0, 120, 0.4],
        [0.1, 100, 0.001, 0, 100, 1.0]
    ]) {
        const s = str / 100;
        const ref = solveSpring(t, k * s * s, c * s, m, (boost / 100) * s);
        const got = PV.solveSpring(t, k, c, m, boost, str);
        assert(Math.abs(got - ref) < 1e-9, `PhysicsVisualizer matches AE runtime kernel (str=${str}%, c=${c}, err=${Math.abs(got - ref).toExponential(2)})`);
    }
    assert(!fs.existsSync(path.join(ROOT, 'host', 'expressions', 'physics', 'spring.js')), 'Dead duplicate host/expressions/physics/spring.js retired');
})();

// Test 7: Controller registry validation
console.log('[SMOKE][physics] Verifying motion.json controller registry...');
const motionJsonPath = path.join(ROOT, 'config', 'controllers', 'motion.json');
const motionJson = JSON.parse(fs.readFileSync(motionJsonPath, 'utf8'));

const requiredControllers = [
    'Spring Stiffness',
    'Spring Damping',
    'Spring Mass',
    'Spring Velocity Boost'
];

for (const ctrl of requiredControllers) {
    assert(motionJson.controllers && motionJson.controllers[ctrl], `Controller '${ctrl}' registered in motion.json`);
}

assert(motionJson.controllers['Motion Easing Type'].max >= 7, 'Motion Easing Type supports type 7');

if (fails > 0) {
    console.error(`[SMOKE][physics] FAILED - ${fails} check(s) failed.`);
    process.exit(1);
}

console.log('[SMOKE][physics] PASS - all physics engine and ODE tests passed.');
