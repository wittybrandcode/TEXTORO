// TEXTORO Cursor Range End Selector Expression v1.0 (Percent End)
// يحدد نهاية نطاق المؤشر
// ═══════════════════════════════════════════════════════════════════
// - عند تعطيل المؤشر (Show Cursor = 0 أو Type Blur مفعل): يعود بـ 0% مع Start = 0% لعدم تحديد أي حرف نهائياً
// - عند تفعيل المؤشر قبل النص (beforeText = 1): ينتهي عند (1 / len) * 100 (تحديد الحرف الأول فقط)
// - عند المؤشر العادي عند رأس الكتابة (beforeText = 0): ينتهي عند 100%
// ═══════════════════════════════════════════════════════════════════

var show = 0;
try { show = effect("Show Cursor")(1).value; } catch(e) { show = 0; }
var tb = 0;
try { tb = effect("Type Blur")(1).value; } catch(e) { tb = 0; }
if (tb > 0) show = 0;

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

if (show == 0) {
    0;
} else {
    var before = 0;
    try { before = effect("Cursor Before Text")(1).value; } catch(e) { before = 0; }
    var _stP = text.sourceText;
    var txt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP).replace(/[\r\n\u0003]/g, "");
    if (txt.length <= 0) {
        0;
    } else if (before == 1) {
        var len = _aeCharCount(txt);
        var curLen = 1;
        var ct = 0;
        try { ct = Math.round(effect("Cursor Type")(1).value); } catch(eCt) { ct = 0; }
        if (ct == -1) {
            try {
                var pm = thisLayer.marker;
                if (pm && pm.numKeys > 0) {
                    for (var mi = 1; mi <= pm.numKeys; mi++) {
                        var mc = pm.key(mi).comment;
                        if (mc && mc.indexOf("CURSOR_CHAR:") == 0 && mc.length > 12) {
                            curLen = Math.max(1, _aeCharCount(mc.substring(12).replace(/[\r\n\u0003]/g, "")));
                            break;
                        }
                    }
                }
            } catch(eC) {}
        }
        Math.min(100, (curLen / len) * 100);
    } else {
        100;
    }
}
