// TEXTORO Typewriter Blur Range Start Expression v1.5
// يحدد بداية نطاق الحروف النشطة المتأثرة بالضبابية اللحظية في مرحلتي IN و OUT (اختيارياً)
// ═══════════════════════════════════════════════════════════════════

var b = 0;
try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }

if (b <= 0) {
    100;
} else {
    var isDone = false;
    var auto = 1;
    try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }
    var blurOut = 1;
    try { blurOut = effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }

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
        var inActive = (curT >= effInStart && curT < effInEnd);
        var outActive = (blurOut == 1 && hasOutStart && curT >= outStart && curT < effOutEnd);

        if (!inActive && !outActive) {
            isDone = true;
        }
    } else {
        var p = 0;
        try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }
        if (p <= 0 || p >= 100) isDone = true;
    }

    if (isDone) {
        0;
    } else {
        var txt = (text.sourceText + "").replace(/[\r\n]/g, "");
        var len = txt.length;
        if (len <= 0) {
            0;
        } else {
            // نافذة التلاشي للضبابية: في Word Mode تغطي الكلمة الأخيرة كاملة، وفي Character Mode آخر 3 أحرف
            var windowSize = 3;
            var wm = 0;
            try { wm = effect("Word Mode")(1).value; } catch(eWM) { wm = 0; }
            if (wm == 1) {
                var trimmedLen = len;
                while (trimmedLen > 0) {
                    var tc = txt.charAt(trimmedLen - 1);
                    if (tc == " " || tc == "\t" || tc == "\u00A0") trimmedLen--;
                    else break;
                }
                var wStart = trimmedLen;
                while (wStart > 0) {
                    var wc = txt.charAt(wStart - 1);
                    if (wc == " " || wc == "\t" || wc == "\u00A0") break;
                    wStart--;
                }
                windowSize = Math.max(3, len - wStart);
            }
            var startIdx = Math.max(0, len - windowSize);
            Math.max(0, (startIdx / len) * 100);
        }
    }
}
