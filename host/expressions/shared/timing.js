/**
 * TEXTORO Shared Expression - Timing & Sync Code
 * كود قراءة التوقيت والمزامنة
 * 
 * Version: 1.0.0
 * Used by: motion/position, motion/scale, motion/rotation, motion/opacity
 * 
 * Controllers Used:
 *   - Motion In Start
 *   - Motion In End
 *   - Motion Out Start
 *   - Motion Out End
 *   - Motion Sync Mode (0=Manual, 1=Text Markers, 2=Dedicated M_* Markers)
 *   - Motion Easing Type
 * 
 * Markers Supported:
 *   - IN_START
 *   - IN_END
 *   - OUT_START
 *   - OUT_END
 * 
 * Variables Exported:
 *   - inS: In Start time
 *   - inE: In End time
 *   - outS: Out Start time (-1 = disabled)
 *   - outE: Out End time
 *   - eT: Easing Type
 *   - t: Current time relative to inPoint
 */

// Read timing from Effect Controls
var inS = effect("Motion In Start")(1).value;
var inE = effect("Motion In End")(1).value;
var outS = effect("Motion Out Start")(1).value;
var outE = effect("Motion Out End")(1).value;
var hasOut = (outS >= 0 && outE >= outS);

// Sync Mode: 0=Manual, 1=Text Markers (IN/OUT), 2=Dedicated Motion Markers (M_IN/M_OUT)
var syncMode = 0;
try { syncMode = Math.round(effect("Motion Sync Mode")(1).value); } catch(e) {}

// Override timing from markers if sync mode is enabled
if ((syncMode == 1 || syncMode == 2) && thisLayer.marker.numKeys > 0) {
    var m = thisLayer.marker;
    var hasInS = false, hasInE = false, hasOutSM = false, hasOutEM = false;
    for (var i = 1; i <= m.numKeys; i++) {
        var c = m.key(i).comment;
        var mt = m.key(i).time - inPoint;
        if (syncMode == 2) {
            if (c == "M_IN_START") { inS = mt; hasInS = true; }
            else if (c == "M_IN_END") { inE = mt; hasInE = true; }
            else if (c == "M_OUT_START") { outS = mt; hasOutSM = true; }
            else if (c == "M_OUT_END") { outE = mt; hasOutEM = true; }
        } else {
            if (c == "IN_START") { inS = mt; hasInS = true; }
            else if (c == "IN_END") { inE = mt; hasInE = true; }
            else if (c == "OUT_START") { outS = mt; hasOutSM = true; }
            else if (c == "OUT_END") { outE = mt; hasOutEM = true; }
        }
    }
    if (hasOutSM && hasOutEM) {
        hasOut = (outE >= outS);
    } else if (hasOutSM) {
        outE = outS + 2;
        hasOut = true;
    } else if (hasOutEM) {
        hasOut = false;
    } else if (hasInS || hasInE) {
        outS = -1;
        outE = -1;
        hasOut = false;
    }
}

// Easing type
var eT = 1;
try { eT = Math.round(effect("Motion Easing Type")(1).value); } catch(e) {}

// Current time relative to layer in-point
var t = time - inPoint;

