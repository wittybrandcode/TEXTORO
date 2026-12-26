/**
 * TEXTORO Motion Expression - Rotation
 * حركة الدوران IN/OUT مع دعم محرك الفيزياء التحليلي
 * 
 * Version: 2.5.0
 * Requires: shared/easing.js, shared/timing.js
 * 
 * Controllers Used:
 *   - Animate Rotation (checkbox)
 *   - Rot From (IN start rotation degrees)
 *   - Rot To (IN end rotation degrees)
 *   - Rot Link Mode (0=Linked/reverse, 1=Independent)
 *   - Rot Out From (OUT start - when independent)
 *   - Rot Out To (OUT end - when independent)
 *   - Spring Stiffness, Spring Damping, Spring Mass, Spring Velocity Boost (optional physics)
 */

// Check if rotation animation is enabled
var anim = 0;
try { anim = effect("Animate Rotation")(1).value; } catch(e) {}

if (anim == 0) {
    value;
} else {
    // === SHARED CODE INJECTION POINT ===
    // easeVal(), solveSpring(), solveSettlingTime() from shared/easing.js
    // Timing variables from shared/timing.js
    
    var rF = effect("Rot From")(1).value;
    var rT = effect("Rot To")(1).value;
    
    var linkMode = 0;
    try { linkMode = Math.round(effect("Rot Link Mode")(1).value); } catch(e) {}
    
    var outF = rT, outT = rF;
    if (linkMode == 2) {
        outF = rT;
        outT = 2 * rT - rF;
    } else if (linkMode != 0) {
        try { outF = effect("Rot Out From")(1).value; } catch(e) {}
        try { outT = effect("Rot Out To")(1).value; } catch(e) {}
    }
    var isContHandover = (linkMode == 0 || linkMode == 2 || Math.abs(outF - rT) < 1e-3);
    
    var rv = rT;
    
    var isPhys = (eT == 6 || eT == 7);
    if (isPhys) {
        var k = 180, c = 18, m = 1.0, v0 = 0, str = 1;
        try { k = effect("Spring Stiffness")(1).value; } catch(e) {}
        try { c = effect("Spring Damping")(1).value; } catch(e) {}
        try { m = effect("Spring Mass")(1).value; } catch(e) {}
        try { v0 = effect("Spring Velocity Boost")(1).value / 100; } catch(e) {}
        if (eT == 7) { k *= 1.5; c *= 0.6; }
        try {
            str = effect("Motion Easing Strength")(1).value / 100;
            if (str > 0 && str != 1) { k *= str * str; c *= str; v0 *= str; }
        } catch(e) {}
        if (str <= 0) {
            if (t < inS) { rv = rF; }
            else if (hasOut && t >= outS && t <= outE) {
                var dOutL = outE - outS;
                var pOutL = (dOutL <= 0) ? 1 : Math.max(0, Math.min(1, (t - outS) / dOutL));
                var lOutF = outF;
                if (isContHandover && outS >= inS && outS < inE && (inE - inS) > 0) {
                    lOutF = rF + (rT - rF) * Math.max(0, Math.min(1, (outS - inS) / (inE - inS)));
                }
                rv = lOutF + (outT - lOutF) * pOutL;
            } else if (hasOut && t > outE) { rv = outT; }
            else if (t <= inE) {
                var dInL = inE - inS;
                var pInL = (dInL <= 0) ? 1 : Math.max(0, Math.min(1, (t - inS) / dInL));
                rv = rF + (rT - rF) * pInL;
            }
        } else if (t < inS) {
            rv = rF;
        } else {
            var tSettle = solveSettlingTime(k, c, m, v0);
            if (hasOut && t >= outS) {
                var sOutF = outF;
                if (isContHandover && outS >= inS && (outS - inS) < tSettle) {
                    sOutF = rF + (rT - rF) * solveSpring(outS - inS, k, c, m, v0);
                }
                var tauOut = t - outS;
                if (tauOut < tSettle) {
                    var pOut = solveSpring(tauOut, k, c, m, v0);
                    rv = sOutF + (outT - sOutF) * pOut;
                } else {
                    rv = outT;
                }
            } else {
                var tauIn = t - inS;
                if (tauIn < tSettle) {
                    var pIn = solveSpring(tauIn, k, c, m, v0);
                    rv = rF + (rT - rF) * pIn;
                } else {
                    rv = rT;
                }
            }
        }
    } else {
        var eStr = 1;
        try { eStr = effect("Motion Easing Strength")(1).value / 100; } catch(e) {}
        if (t < inS) { rv = rF; }
        else if (hasOut && t >= outS && t <= outE) {
            var d = outE - outS;
            if (d <= 0) { rv = outT; }
            else {
                var eOutF = outF;
                if (isContHandover && outS >= inS && outS < inE && (inE - inS) > 0) {
                    eOutF = rF + (rT - rF) * applyEaseStrength((outS - inS) / (inE - inS), eT, eStr);
                }
                var p = applyEaseStrength((t - outS) / d, eT, eStr);
                rv = eOutF + (outT - eOutF) * p;
            }
        } else if (hasOut && t > outE) { rv = outT; }
        else if (t <= inE) {
            var d = inE - inS;
            if (d <= 0) { rv = rT; }
            else {
                var p = applyEaseStrength((t - inS) / d, eT, eStr);
                rv = rF + (rT - rF) * p;
            }
        }
    }
    
    value + rv;
}
