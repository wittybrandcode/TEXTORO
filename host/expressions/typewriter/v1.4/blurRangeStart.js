// TEXTORO Typewriter Blur Range Start Expression v1.5
// يحدد بداية نطاق الحروف النشطة المتأثرة بالضبابية اللحظية في مرحلتي IN و OUT (اختيارياً)
// ═══════════════════════════════════════════════════════════════════

var b = 0;
try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }

if (b <= 0) {
    100;
} else {
    var isDone = false;
    var chainedBlur = -1;
    try {
        var _anB = text.animator("Type Blur").property.blur;
        if (_anB && _anB.length >= 1) chainedBlur = _anB[0];
    } catch(_eChB) { chainedBlur = -1; }

    if (chainedBlur >= 0) {
        if (chainedBlur <= 0) isDone = true;
    } else {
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
    }

    var _aeCharCount = function(s) {
        var cnt = 0;
        for (var ci = 0; ci < s.length; ci++) {
            var cc = s.charCodeAt(ci);
            if (cc >= 0xD800 && cc <= 0xDBFF && ci + 1 < s.length) {
                var lo = s.charCodeAt(ci + 1);
                if (lo >= 0xDC00 && lo <= 0xDFFF) ci++;
            }
            cnt++;
        }
        return cnt;
    };

    if (isDone) {
        0;
    } else {
        var _stP = text.sourceText;
        var rawTxt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);
        var txt = rawTxt.replace(/[\r\n\u0003]/g, "");
        var len = _aeCharCount(txt);
        if (len <= 0) {
            0;
        } else {
            // نافذة التلاشي للضبابية: في Word Mode تغطي الكلمة الأخيرة فقط؛ في Char Mode تغطي آخر 3 مجموعات Grapheme دون شطر التشكيل أو ZWJ
            var wm = 0;
            try { wm = effect("Word Mode")(1).value; } catch(eWM) { wm = 0; }
            var startIdx = 0;
            if (wm == 1) {
                var trimmedRaw = rawTxt.length;
                while (trimmedRaw > 0) {
                    var tc = rawTxt.charAt(trimmedRaw - 1);
                    if (tc == " " || tc == "\t" || tc == "\u00A0" || tc == "\r" || tc == "\n" || tc == "\u0003") trimmedRaw--;
                    else break;
                }
                var wStartRaw = trimmedRaw;
                while (wStartRaw > 0) {
                    var wc = rawTxt.charAt(wStartRaw - 1);
                    if (wc == " " || wc == "\t" || wc == "\u00A0" || wc == "\r" || wc == "\n" || wc == "\u0003") break;
                    wStartRaw--;
                }
                var startCodePts = _aeCharCount(rawTxt.substring(0, wStartRaw).replace(/[\r\n\u0003]/g, ""));
                var windowSize = Math.max(1, len - startCodePts);
                startIdx = Math.max(0, len - windowSize);
            } else {
                var _isComb = function(u) {
                    return (u >= 0x0300 && u <= 0x036F) ||
                           (u >= 0x0591 && u <= 0x05BD) || u == 0x05BF || u == 0x05C1 || u == 0x05C2 || u == 0x05C4 || u == 0x05C5 || u == 0x05C7 ||
                           (u >= 0x0610 && u <= 0x061A) || (u >= 0x064B && u <= 0x065F) || u == 0x0670 || (u >= 0x06D6 && u <= 0x06ED) ||
                           (u >= 0x08D3 && u <= 0x08FF) || u == 0x200C ||
                           (u >= 0x1AB0 && u <= 0x1AFF) || (u >= 0x1DC0 && u <= 0x1DFF) ||
                           (u >= 0x20D0 && u <= 0x20FF) || u == 0x20E3 ||
                           (u >= 0xFE00 && u <= 0xFE0F) || (u >= 0xFE20 && u <= 0xFE2F);
                };
                var gStarts = [];
                var gi = 0;
                while (gi < txt.length) {
                    gStarts.push(gi);
                    var g0 = txt.charCodeAt(gi);
                    if (g0 >= 0xD800 && g0 <= 0xDBFF && gi + 1 < txt.length) {
                        var glo = txt.charCodeAt(gi + 1);
                        gi += (glo >= 0xDC00 && glo <= 0xDFFF) ? 2 : 1;
                    } else {
                        gi += 1;
                    }
                    while (gi < txt.length) {
                        var gx = txt.charCodeAt(gi);
                        if (_isComb(gx)) { gi += 1; continue; }
                        if (gx == 0xD83C && gi + 1 < txt.length) {
                            var gxLo = txt.charCodeAt(gi + 1);
                            if (gxLo >= 0xDFFB && gxLo <= 0xDFFF) { gi += 2; continue; }
                        }
                        if (gx == 0x200D && gi + 1 < txt.length) {
                            gi += 1;
                            var gzc = txt.charCodeAt(gi);
                            if (gzc >= 0xD800 && gzc <= 0xDBFF && gi + 1 < txt.length) {
                                var gzlo = txt.charCodeAt(gi + 1);
                                gi += (gzlo >= 0xDC00 && gzlo <= 0xDFFF) ? 2 : 1;
                            } else {
                                gi += 1;
                            }
                            continue;
                        }
                        break;
                    }
                }
                var gCount = gStarts.length;
                if (gCount <= 3) {
                    startIdx = 0;
                } else {
                    startIdx = _aeCharCount(txt.substring(0, gStarts[gCount - 3]));
                }
            }
            Math.max(0, (startIdx / len) * 100);
        }
    }
}
