/**
 * TEXTORO Motion Expression - Scale
 * حركة الحجم IN/OUT مع دعم محرك الفيزياء التحليلي
 * 
 * Version: 2.5.0
 * Requires: shared/easing.js, shared/timing.js
 * 
 * Controllers Used:
 *   - Animate Scale (checkbox)
 *   - Scale From (IN start scale %)
 *   - Scale To (IN end scale %)
 *   - Scale Link Mode (0=Linked/reverse, 1=Independent)
 *   - Scale Out From (OUT start - when independent)
 *   - Scale Out To (OUT end - when independent)
 *   - Spring Stiffness, Spring Damping, Spring Mass, Spring Velocity Boost (optional physics)
 * 
 * Timing Controllers (from shared/timing.js):
 *   - Motion In Start, Motion In End
 *   - Motion Out Start, Motion Out End (-1 = disabled)
 *   - Motion Sync Mode, Motion Easing Type
 */

// Check if scale animation is enabled
var anim = 0;
try { anim = effect("Animate Scale")(1).value; } catch(e) {}

if (anim == 0) {
    // No animation - return original value
    value;
} else {
    // === SHARED CODE INJECTION POINT ===
    // easeVal(), solveSpring(), solveSettlingTime() from shared/easing.js
    // Timing variables (inS, inE, outS, outE, eT, t) from shared/timing.js
    
    // Read IN scale values
    var sF = effect("Scale From")(1).value;
    var sT = effect("Scale To")(1).value;
    
    // Read Link Mode (0=Mirror/Linked, 1=Custom/Independent, 2=Continue)
    var linkMode = 0;
    try { linkMode = Math.round(effect("Scale Link Mode")(1).value); } catch(e) {}
    
    // Calculate OUT values based on link mode
    var outF = sT, outT = sF;
    if (linkMode == 2) {
        outF = sT;
        outT = Math.max(0, 2 * sT - sF);
    } else if (linkMode != 0) {
        try { outF = effect("Scale Out From")(1).value; } catch(e) {}
        try { outT = effect("Scale Out To")(1).value; } catch(e) {}
    }
    var isContHandover = (linkMode == 0 || linkMode == 2 || Math.abs(outF - sT) < 1e-3);
    
    // Calculate current scale
    var sv = sT;
    
    // Physics Mode Detection (eT == 6 Spring, eT == 7 Elastic Physics)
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
            if (t < inS) {
                sv = sF;
            } else if (hasOut && t >= outS && t <= outE) {
                var dOutL = outE - outS;
                var pOutL = (dOutL <= 0) ? 1 : Math.max(0, Math.min(1, (t - outS) / dOutL));
                var lOutF = outF;
                if (isContHandover && outS >= inS && outS < inE && (inE - inS) > 0) {
                    lOutF = sF + (sT - sF) * Math.max(0, Math.min(1, (outS - inS) / (inE - inS)));
                }
                sv = lOutF + (outT - lOutF) * pOutL;
            } else if (hasOut && t > outE) {
                sv = outT;
            } else if (t <= inE) {
                var dInL = inE - inS;
                var pInL = (dInL <= 0) ? 1 : Math.max(0, Math.min(1, (t - inS) / dInL));
                sv = sF + (sT - sF) * pInL;
            }
        } else if (t < inS) {
            sv = sF;
        } else {
            var tSettle = solveSettlingTime(k, c, m, v0);
            if (hasOut && t >= outS) {
                var sOutF = outF;
                if (isContHandover && outS >= inS && (outS - inS) < tSettle) {
                    sOutF = sF + (sT - sF) * solveSpring(outS - inS, k, c, m, v0);
                }
                var tauOut = t - outS;
                // Broadcast zero-exit guard: prevent underdamped recoil ghost-flash after hitting 0%
                var zeroExitStop = (outT <= 0 && sOutF > 0 && c > 1e-7) ? solveSpringFirstCross(k, c, m, v0) : Infinity;
                if (tauOut >= zeroExitStop) {
                    sv = outT;
                } else if (tauOut < tSettle) {
                    var pOut = solveSpring(tauOut, k, c, m, v0);
                    sv = sOutF + (outT - sOutF) * pOut;
                } else {
                    sv = outT;
                }
            } else {
                var tauIn = t - inS;
                if (tauIn < tSettle) {
                    var pIn = solveSpring(tauIn, k, c, m, v0);
                    sv = sF + (sT - sF) * pIn;
                } else {
                    sv = sT;
                }
            }
        }
    } else {
        var eStr = 1;
        try { eStr = effect("Motion Easing Strength")(1).value / 100; } catch(e) {}
        if (t < inS) {
            sv = sF;
        } else if (hasOut && t >= outS && t <= outE) {
            var d = outE - outS;
            if (d <= 0) {
                sv = outT;
            } else {
                var eOutF = outF;
                if (isContHandover && outS >= inS && outS < inE && (inE - inS) > 0) {
                    eOutF = sF + (sT - sF) * applyEaseStrength((outS - inS) / (inE - inS), eT, eStr);
                }
                var rawP = (t - outS) / d;
                var p = applyEaseStrength(rawP, eT, eStr);
                sv = eOutF + (outT - eOutF) * p;
            }
        } else if (hasOut && t > outE) {
            sv = outT;
        } else if (t <= inE) {
            var d = inE - inS;
            if (d <= 0) {
                sv = sT;
            } else {
                var rawP = (t - inS) / d;
                var p = applyEaseStrength(rawP, eT, eStr);
                sv = sF + (sT - sF) * p;
            }
        }
    }
    if ((hasOut && t >= outS) ? (outF >= 0 && outT >= 0) : (sF >= 0 && sT >= 0)) {
        sv = Math.max(0, sv);
    }
    
    // Apply scale multiplier to original value
    value * (sv / 100);
}
