/**
 * TEXTORO Motion Expression - Position
 * حركة الموقع IN/OUT مع دعم محرك الفيزياء التحليلي والامتداد الديناميكي
 * 
 * Version: 2.5.0
 * Requires: shared/easing.js, shared/timing.js
 * 
 * Controllers Used:
 *   - Animate Position (checkbox)
 *   - Pos From X, Pos From Y (IN start position offset)
 *   - Pos To X, Pos To Y (IN end position offset)
 *   - Pos Link Mode (0=Linked/reverse, 1=Independent)
 *   - Pos Out From X, Pos Out From Y (OUT start - when independent)
 *   - Pos Out To X, Pos Out To Y (OUT end - when independent)
 *   - Spring Stiffness, Spring Damping, Spring Mass, Spring Velocity Boost (optional physics)
 * 
 * Timing Controllers (from shared/timing.js):
 *   - Motion In Start, Motion In End
 *   - Motion Out Start, Motion Out End (-1 = disabled)
 *   - Motion Sync Mode, Motion Easing Type
 */

// Check if position animation is enabled
var anim = 0;
try { anim = effect("Animate Position")(1).value; } catch(e) {}

if (anim == 0) {
    // No animation - return original value
    value;
} else {
    // === SHARED CODE INJECTION POINT ===
    // easeVal(), solveSpring(), solveSettlingTime() from shared/easing.js
    // Timing variables (inS, inE, outS, outE, eT, t) from shared/timing.js
    
    // Read IN position values
    var fX = effect("Pos From X")(1).value;
    var fY = effect("Pos From Y")(1).value;
    var tX = effect("Pos To X")(1).value;
    var tY = effect("Pos To Y")(1).value;
    
    // Read Link Mode (0=Mirror/Linked, 1=Custom/Independent, 2=Continue)
    var linkMode = 0;
    try { linkMode = Math.round(effect("Pos Link Mode")(1).value); } catch(e) {}
    
    // Calculate OUT values based on link mode
    var outFX = tX, outFY = tY, outTX = fX, outTY = fY;
    if (linkMode == 2) {
        outFX = tX; outFY = tY;
        outTX = 2 * tX - fX; outTY = 2 * tY - fY;
    } else if (linkMode != 0) {
        try { outFX = effect("Pos Out From X")(1).value; } catch(e) {}
        try { outFY = effect("Pos Out From Y")(1).value; } catch(e) {}
        try { outTX = effect("Pos Out To X")(1).value; } catch(e) {}
        try { outTY = effect("Pos Out To Y")(1).value; } catch(e) {}
    }
    var isContHandover = (linkMode == 0 || linkMode == 2 || (Math.abs(outFX - tX) < 1e-3 && Math.abs(outFY - tY) < 1e-3));
    
    // Calculate current offset
    var oX = tX, oY = tY;
    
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
                oX = fX; oY = fY;
            } else if (hasOut && t >= outS && t <= outE) {
                var dOutL = outE - outS;
                var pOutL = (dOutL <= 0) ? 1 : Math.max(0, Math.min(1, (t - outS) / dOutL));
                var lOutFX = outFX, lOutFY = outFY;
                if (isContHandover && outS >= inS && outS < inE && (inE - inS) > 0) {
                    var pLH = Math.max(0, Math.min(1, (outS - inS) / (inE - inS)));
                    lOutFX = fX + (tX - fX) * pLH; lOutFY = fY + (tY - fY) * pLH;
                }
                oX = lOutFX + (outTX - lOutFX) * pOutL;
                oY = lOutFY + (outTY - lOutFY) * pOutL;
            } else if (hasOut && t > outE) {
                oX = outTX; oY = outTY;
            } else if (t <= inE) {
                var dInL = inE - inS;
                var pInL = (dInL <= 0) ? 1 : Math.max(0, Math.min(1, (t - inS) / dInL));
                oX = fX + (tX - fX) * pInL;
                oY = fY + (tY - fY) * pInL;
            }
        } else if (t < inS) {
            oX = fX;
            oY = fY;
        } else {
            var tSettle = solveSettlingTime(k, c, m, v0);
            // OUT animation takes precedence if active
            if (hasOut && t >= outS) {
                var sOutFX = outFX, sOutFY = outFY;
                if (isContHandover && outS >= inS && (outS - inS) < tSettle) {
                    var pH = solveSpring(outS - inS, k, c, m, v0);
                    sOutFX = fX + (tX - fX) * pH;
                    sOutFY = fY + (tY - fY) * pH;
                }
                var tauOut = t - outS;
                if (tauOut < tSettle) {
                    var pOut = solveSpring(tauOut, k, c, m, v0);
                    oX = sOutFX + (outTX - sOutFX) * pOut;
                    oY = sOutFY + (outTY - sOutFY) * pOut;
                } else {
                    oX = outTX;
                    oY = outTY;
                }
            }
            // IN animation & dynamic tail settling
            else {
                var tauIn = t - inS;
                if (tauIn < tSettle) {
                    var pIn = solveSpring(tauIn, k, c, m, v0);
                    oX = fX + (tX - fX) * pIn;
                    oY = fY + (tY - fY) * pIn;
                } else {
                    oX = tX;
                    oY = tY;
                }
            }
        }
    } else {
        // Standard easing (eT 0-5) with monotonic power-scaled Easing Strength
        var eStr = 1;
        try { eStr = effect("Motion Easing Strength")(1).value / 100; } catch(e) {}
        if (t < inS) {
            oX = fX;
            oY = fY;
        } else if (hasOut && t >= outS && t <= outE) {
            var d = outE - outS;
            if (d <= 0) {
                oX = outTX;
                oY = outTY;
            } else {
                var eOutFX = outFX, eOutFY = outFY;
                if (isContHandover && outS >= inS && outS < inE && (inE - inS) > 0) {
                    var pEH = applyEaseStrength((outS - inS) / (inE - inS), eT, eStr);
                    eOutFX = fX + (tX - fX) * pEH; eOutFY = fY + (tY - fY) * pEH;
                }
                var rawP = (t - outS) / d;
                var p = applyEaseStrength(rawP, eT, eStr);
                oX = eOutFX + (outTX - eOutFX) * p;
                oY = eOutFY + (outTY - eOutFY) * p;
            }
        } else if (hasOut && t > outE) {
            oX = outTX;
            oY = outTY;
        } else if (t <= inE) {
            var d = inE - inS;
            if (d <= 0) {
                oX = tX;
                oY = tY;
            } else {
                var rawP = (t - inS) / d;
                var p = applyEaseStrength(rawP, eT, eStr);
                oX = fX + (tX - fX) * p;
                oY = fY + (tY - fY) * p;
            }
        }
    }
    
    // Apply offset to original position
    value.length > 2 ? [value[0] + oX, value[1] + oY, value[2]] : value + [oX, oY];
}
