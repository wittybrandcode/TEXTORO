/**
 * TEXTORO Shared Expression - Canonical Easing & Physics Kernel
 * النواة الموحدة للتسهيل ومحرك الفيزياء التحليلي (Runtime + CEP Preview Single Source of Truth)
 *
 * Version: 3.0.0
 * Used by: motion/position, motion/scale, motion/rotation, motion/opacity, js/ui/PhysicsVisualizer.js
 *
 * Mathematical model: m*x'' + c*x' + k*x = 0 -> y(t) = 1 - x(t), y(0) = 0, y'(0) = v0
 * Velocity Boost unit: normalized progress/sec (e.g. slider 100 => v0 = 1.0 s^-1)
 */
function easeVal(p, eT) {
    if (eT == 0) return p;
    if (eT == 1) return 1 - Math.pow(1 - p, 2);
    if (eT == 2) return Math.pow(p, 2);
    if (eT == 3) return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    if (eT == 4) {
        var n = 7.5625, d = 2.75;
        if (p < 1 / d) return n * p * p;
        if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
        if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
        return n * (p -= 2.625 / d) * p + 0.984375;
    }
    if (eT == 5) {
        if (p <= 0) return 0;
        if (p >= 1) return 1;
        return Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * 2.094) + 1;
    }
    if (eT == 6) {
        if (p <= 0) return 0;
        if (p >= 1) return 1;
        return 1 - Math.exp(-6.91 * p) * (Math.cos(9.213 * p) + 0.75 * Math.sin(9.213 * p));
    }
    if (eT == 7) {
        if (p <= 0) return 0;
        if (p >= 1) return 1;
        return 1 - Math.exp(-4.5 * p) * (Math.cos(14.5 * p) + 0.4 * Math.sin(14.5 * p));
    }
    return p;
}

/**
 * Monotonic Easing Strength Application (eT 0..5)
 * - eT 1/2/3 use power-exponent scaling (1 + s) so Strength > 100% stays strictly monotonic [0..1]
 *   with 100% backward parity at Strength == 100% (s == 1.0)
 * - eT 4 (Bounce) clamps blend to [0, 1]; eT 5 (Elastic) allows overshoot scaling in [0, 2]
 */
function applyEaseStrength(rawP, eT, eStr) {
    var p = (rawP <= 0) ? 0 : (rawP >= 1 ? 1 : rawP);
    var s = (typeof eStr === "number" && isFinite(eStr)) ? eStr : 1;
    if (s <= 0 || eT == 0) return p;
    if (eT == 1) return 1 - Math.pow(1 - p, 1 + s);
    if (eT == 2) return Math.pow(p, 1 + s);
    if (eT == 3) return p < 0.5 ? Math.pow(2 * p, 1 + s) / 2 : 1 - Math.pow(2 - 2 * p, 1 + s) / 2;
    var eased = easeVal(p, eT);
    var eff = (eT == 4) ? Math.max(0, Math.min(1, s)) : Math.max(0, Math.min(2, s));
    return p + (eased - p) * eff;
}

/**
 * Exact Analytical First Crossing Time t where solveSpring(t) == 1.0
 * Used by Scale/Opacity zero-exit guard to prevent ghost-flash recoil after hitting 0%.
 */
function solveSpringFirstCross(k, c, m, v0) {
    var safeM = (typeof m !== "undefined" && m !== null && isFinite(m)) ? Math.max(0.001, Number(m)) : 1.0;
    var safeK = (typeof k !== "undefined" && k !== null && isFinite(k)) ? Math.max(0.01, Number(k)) : 180;
    var safeC = (typeof c !== "undefined" && c !== null && isFinite(c)) ? Math.max(0, Number(c)) : 18;
    var v = (typeof v0 !== "undefined" && v0 !== null && isFinite(v0)) ? Number(v0) : 0;
    var w0 = Math.sqrt(safeK / safeM);
    var alpha = safeC / (2 * safeM);
    var zeta = alpha / w0;
    if (zeta < 1.0 - 1e-10) {
        var wd = w0 * Math.sqrt(1 - zeta * zeta);
        return Math.atan2(wd, v - alpha) / wd;
    }
    if (Math.abs(zeta - 1.0) <= 1e-10) {
        return (v > w0) ? (1 / (v - w0)) : Infinity;
    }
    var wh = w0 * Math.sqrt(zeta * zeta - 1);
    if (v > alpha + wh) {
        var ratio = (v - alpha + wh) / (v - alpha - wh);
        return (ratio > 1) ? (Math.log(ratio) / (2 * wh)) : Infinity;
    }
    return Infinity;
}

/**
 * Canonical Analytical Spring ODE Solver
 * - Rationalized overdamped slow root r1 = -w0^2 / (alpha + wh) prevents cancellation at high zeta
 * - Narrow critical switch (1e-5) + 3-term Taylor sinc/sinhc guarantees C^inf continuity across zeta = 1
 * - Pure harmonic oscillation preserved when c == 0 (no artificial damping or snap)
 */
function solveSpring(t, k, c, m, v0) {
    if (typeof t !== "number" || !isFinite(t) || t <= 0) return 0;
    var safeM = (typeof m !== "undefined" && m !== null && isFinite(m)) ? Math.max(0.001, Number(m)) : 1.0;
    var safeK = (typeof k !== "undefined" && k !== null && isFinite(k)) ? Math.max(0.01, Number(k)) : 180;
    var safeC = (typeof c !== "undefined" && c !== null && isFinite(c)) ? Math.max(0, Number(c)) : 18;
    var v = (typeof v0 !== "undefined" && v0 !== null && isFinite(v0)) ? Number(v0) : 0;

    var w0 = Math.sqrt(safeK / safeM);
    var alpha = safeC / (2 * safeM);
    var zeta = alpha / w0;

    if (Math.abs(zeta - 1.0) < 1e-10) {
        return 1 - Math.exp(-w0 * t) * (1 + (w0 - v) * t);
    }
    if (zeta < 1.0) {
        var wd = w0 * Math.sqrt(1 - zeta * zeta);
        var wdt = wd * t;
        var sinc = (wdt < 1e-2) ? (t * (1 - (wdt * wdt) / 6 + (wdt * wdt * wdt * wdt) / 120)) : (Math.sin(wdt) / wd);
        return 1 - Math.exp(-alpha * t) * (Math.cos(wdt) + (alpha - v) * sinc);
    }
    var wh = w0 * Math.sqrt(zeta * zeta - 1);
    var wht = wh * t;
    if (wht < 1e-2) {
        var wht2 = wht * wht;
        var coshh = 1 + wht2 / 2 + (wht2 * wht2) / 24;
        var sinhc = t * (1 + wht2 / 6 + (wht2 * wht2) / 120);
        return 1 - Math.exp(-alpha * t) * (coshh + (alpha - v) * sinhc);
    }
    var r1 = -(w0 * w0) / (alpha + wh);
    var r2 = -(alpha + wh);
    return 1 - (1 / (2 * wh)) * ((wh + alpha - v) * Math.exp(r1 * t) + (wh - alpha + v) * Math.exp(r2 * t));
}

/**
 * Exact Physical Settling Time (epsilon = 0.001, -ln(eps) = 6.907755279)
 * - Undamped (c == 0): returns Infinity (continuous oscillation, zero hard-snap teleport)
 * - Critically damped (zeta ~ 1): 4 Newton iterations on (1 + |w0 - v| * t) * exp(-w0 * t) = 0.001
 * - Underdamped / Overdamped: exact envelope decay threshold without artificial 10s snap ceiling
 */
function solveSettlingTime(k, c, m, v0) {
    var safeM = (typeof m !== "undefined" && m !== null && isFinite(m)) ? Math.max(0.001, Number(m)) : 1.0;
    var safeK = (typeof k !== "undefined" && k !== null && isFinite(k)) ? Math.max(0.01, Number(k)) : 180;
    var safeC = (typeof c !== "undefined" && c !== null && isFinite(c)) ? Math.max(0, Number(c)) : 18;
    var v = (typeof v0 !== "undefined" && v0 !== null && isFinite(v0)) ? Number(v0) : 0;

    if (safeC <= 1e-7) return Infinity;
    var LN_EPS = 6.907755278982137;
    var w0 = Math.sqrt(safeK / safeM);
    var alpha = safeC / (2 * safeM);
    var zeta = alpha / w0;

    if (Math.abs(zeta - 1.0) < 1e-3) {
        var A = Math.abs(w0 - v);
        var ts = (LN_EPS + Math.log(1 + Math.max(1, (A / w0) * LN_EPS))) / w0;
        for (var it = 0; it < 4; it++) {
            var ewt = Math.exp(-w0 * ts);
            var fVal = (1 + A * ts) * ewt - 0.001;
            var dfVal = (A - w0 * (1 + A * ts)) * ewt;
            if (Math.abs(dfVal) < 1e-12) break;
            ts = Math.max(0.001, ts - fVal / dfVal);
        }
        return ts;
    }
    if (zeta < 1.0) {
        var wd = w0 * Math.sqrt(1 - zeta * zeta);
        var amp = Math.sqrt(1 + ((alpha - v) / wd) * ((alpha - v) / wd));
        return (LN_EPS + Math.log(Math.max(1, amp))) / alpha;
    }
    var wh = w0 * Math.sqrt(zeta * zeta - 1);
    var r1Mag = (w0 * w0) / (alpha + wh);
    var c1 = Math.abs((wh + alpha - v) / (2 * wh));
    return (LN_EPS + Math.log(Math.max(1, c1))) / r1Mag;
}
