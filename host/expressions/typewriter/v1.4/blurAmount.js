// TEXTORO Typewriter Blur Amount Expression v1.6
// سقف settleTime متناظر (Math.min(0.15, dur * 0.5)) لجميع مراحل IN و OUT و Reverse
// ═══════════════════════════════════════════════════════════════════

var b = 0;
try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }

if (b <= 0) {
    [0, 0];
} else {
    var auto = 1;
    try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }
    var blurOut = 1;
    try { blurOut = effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }
    var isRev = 0;
    try { isRev = effect("TW Reverse")(1).value; } catch(e) { isRev = 0; }

    if (auto == 1) {
        var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;
        var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;
        var m = thisLayer.marker;
        if (m && m.numKeys > 0) {
            for (var i = 1; i <= m.numKeys; i++) {
                var c = m.key(i).comment;
                var mt = m.key(i).time - inPoint;
                if (c == "IN_START") { inStart = mt; hasInStart = true; }
                else if (c == "IN_END") { inEnd = mt; hasInEnd = true; }
                else if (c == "OUT_START") { outStart = mt; hasOutStart = true; }
                else if (c == "OUT_END") { outEnd = mt; hasOutEnd = true; }
            }
        }
        if (!hasInStart && hasInEnd && inEnd > 0) { inStart = 0; hasInStart = true; }
        var effInStart = hasInStart ? inStart : 0;
        var effInEnd = (hasInEnd && inEnd > effInStart) ? inEnd : (effInStart + 2);
        var effOutEnd = (hasOutStart && hasOutEnd && outEnd > outStart) ? outEnd : (outStart + 2);
        var curT = time - inPoint;
        var settleTime = 0.15;

        if (curT >= effInStart && curT < effInEnd) {
            var inSettle = Math.min(settleTime, (effInEnd - effInStart) * 0.5);
            if (isRev == 1) {
                var revInElap = curT - effInStart;
                var revInF = (inSettle > 0 && revInElap < inSettle) ? (revInElap / inSettle) : 1;
                var curBRevIn = b * revInF;
                [curBRevIn, curBRevIn];
            } else {
                var timeLeft = effInEnd - curT;
                var factor = (inSettle > 0 && timeLeft < inSettle && timeLeft >= 0) ? (timeLeft / inSettle) : 1;
                var curB = b * factor;
                [curB, curB];
            }
        } else if (blurOut == 1 && hasOutStart && curT >= outStart && curT < effOutEnd) {
            var outSettle = Math.min(settleTime, (effOutEnd - outStart) * 0.5);
            if (isRev == 1) {
                var revOutLeft = effOutEnd - curT;
                var revOutF = (outSettle > 0 && revOutLeft < outSettle && revOutLeft >= 0) ? (revOutLeft / outSettle) : 1;
                var curBRevOut = b * revOutF;
                [curBRevOut, curBRevOut];
            } else {
                var outElapsed = curT - outStart;
                var outFactor = (outSettle > 0 && outElapsed < outSettle) ? (outElapsed / outSettle) : 1;
                var curBOut = b * outFactor;
                [curBOut, curBOut];
            }
        } else {
            [0, 0];
        }
    } else {
        var p = 0;
        var vel = 0;
        try {
            var progEff = effect("TW Progress")(1);
            p = progEff.value;
            if (typeof progEff.velocity === "number") vel = progEff.velocity;
        } catch(e) { p = 0; vel = 0; }
        if (p <= 0 || p >= 100 || (blurOut == 0 && ((isRev == 0 && vel < -0.01) || (isRev == 1 && vel > 0.01)))) {
            [0, 0];
        } else {
            var curB = (isRev == 1) ? ((p < 10) ? b * (p / 10) : b) : ((p > 90) ? b * ((100 - p) / 10) : b);
            [curB, curB];
        }
    }
}
