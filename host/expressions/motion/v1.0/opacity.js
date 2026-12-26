/**
 * TEXTORO Motion Expression - Opacity
 * حركة الشفافية IN/OUT مع دعم محرك الفيزياء التحليلي
 * 
 * Version: 2.5.0
 * Requires: shared/easing.js, shared/timing.js
 * 
 * Controllers Used:
 *   - Animate Opacity (checkbox)
 *   - Opacity From (IN start opacity %)
 *   - Opacity To (IN end opacity %)
 *   - Opacity Link Mode (0=Linked/reverse, 1=Independent)
 *   - Opacity Out From (OUT start - when independent)
 *   - Opacity Out To (OUT end - when independent)
 *   - Spring Stiffness, Spring Damping, Spring Mass, Spring Velocity Boost (optional physics)
 */

// Check if opacity animation is enabled
var anim = 0;
try { anim = effect("Animate Opacity")(1).value; } catch(e) {}

if (anim == 0) {
    value;
} else {
    // === SHARED CODE INJECTION POINT ===
    // easeVal(), solveSpring(), solveSettlingTime() from shared/easing.js
    // Timing variables from shared/timing.js
    
    var oF = effect("Opacity From")(1).value;
    var oT = effect("Opacity To")(1).value;
    
    var linkMode = 0;
    try { linkMode = Math.round(effect("Opacity Link Mode")(1).value); } catch(e) {}
    
    var outF = oT, outT = oF;
    if (linkMode != 0 && linkMode != 2) {
        try { outF = effect("Opacity Out From")(1).value; } catch(e) {}
        try { outT = effect("Opacity Out To")(1).value; } catch(e) {}
    }
    var isContHandover = (linkMode == 0 || linkMode == 2 || Math.abs(outF - oT) < 1e-3);
    
    var ov = oT;
    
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
        // Broadcast-safe monotonic opacity settling for damped springs (prevents 87.5% dip & 12.5% ghost-flash)
        var safeKOp = Math.max(0.01, k), safeMOp = Math.max(0.001, m);
        var cOp = (c > 1e-7) ? Math.max(c, 2 * Math.sqrt(safeKOp * safeMOp)) : c;
        var vOp = (c > 1e-7) ? Math.max(0, Math.min(Math.sqrt(safeKOp / safeMOp), v0)) : v0;
        if (str <= 0) {
            if (t < inS) { ov = oF; }
            else if (hasOut && t >= outS && t <= outE) {
                var dOutL = outE - outS;
                var pOutL = (dOutL <= 0) ? 1 : Math.max(0, Math.min(1, (t - outS) / dOutL));
                var lOutF = outF;
                if (isContHandover && outS >= inS && outS < inE && (inE - inS) > 0) {
                    lOutF = oF + (oT - oF) * Math.max(0, Math.min(1, (outS - inS) / (inE - inS)));
                }
                ov = lOutF + (outT - lOutF) * pOutL;
            } else if (hasOut && t > outE) { ov = outT; }
            else if (t <= inE) {
                var dInL = inE - inS;
                var pInL = (dInL <= 0) ? 1 : Math.max(0, Math.min(1, (t - inS) / dInL));
                ov = oF + (oT - oF) * pInL;
            }
        } else if (t < inS) {
            ov = oF;
        } else {
            var tSettle = solveSettlingTime(k, cOp, m, vOp);
            if (hasOut && t >= outS) {
                var sOutF = outF;
                if (isContHandover && outS >= inS && (outS - inS) < tSettle) {
                    sOutF = oF + (oT - oF) * solveSpring(outS - inS, k, cOp, m, vOp);
                }
                var tauOut = t - outS;
                if (tauOut < tSettle) {
                    var pOut = solveSpring(tauOut, k, cOp, m, vOp);
                    ov = sOutF + (outT - sOutF) * pOut;
                } else {
                    ov = outT;
                }
            } else {
                var tauIn = t - inS;
                if (tauIn < tSettle) {
                    var pIn = solveSpring(tauIn, k, cOp, m, vOp);
                    ov = oF + (oT - oF) * pIn;
                } else {
                    ov = oT;
                }
            }
        }
    } else {
        var eStr = 1;
        try { eStr = effect("Motion Easing Strength")(1).value / 100; } catch(e) {}
        if (t < inS) { ov = oF; }
        else if (hasOut && t >= outS && t <= outE) {
            var d = outE - outS;
            if (d <= 0) { ov = outT; }
            else {
                var eOutF = outF;
                if (isContHandover && outS >= inS && outS < inE && (inE - inS) > 0) {
                    eOutF = oF + (oT - oF) * applyEaseStrength((outS - inS) / (inE - inS), eT, eStr);
                }
                var p = applyEaseStrength((t - outS) / d, eT, eStr);
                ov = eOutF + (outT - eOutF) * p;
            }
        } else if (hasOut && t > outE) { ov = outT; }
        else if (t <= inE) {
            var d = inE - inS;
            if (d <= 0) { ov = oT; }
            else {
                var p = applyEaseStrength((t - inS) / d, eT, eStr);
                ov = oF + (oT - oF) * p;
            }
        }
    }
    ov = Math.max(0, Math.min(100, ov));
    
    Math.max(0, Math.min(100, value * (ov / 100)));
}
