// TEXTORO Hide When Empty Expression v1.3
// إخفاء الصندوق عند عدم وجود نص حقيقي مع دعم Parented و Unparented (Target Text)
// ═══════════════════════════════════════════════════════════════════

var srcL = (typeof hasParent !== "undefined") ? (hasParent ? parent : null) : ((typeof parent !== "undefined") ? parent : null);
if (!srcL) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") srcL = _tt; } catch(eT) {} }

if (!srcL) {
    value;
} else {
    var parentVisible = true;
    try { parentVisible = (time >= srcL.inPoint && time < srcL.outPoint); } catch(eVis) { parentVisible = true; }
    if (!parentVisible) {
        0;
    } else {
        var src = "";
        try {
            var _stP = srcL.text.sourceText;
            src = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);
        } catch(e) { src = ""; }
        var hasTw = false, showCur = 0, beforeTxt = 0, curType = 0, tb = 0;
        try { showCur = srcL.effect("Show Cursor")(1).value; hasTw = true; } catch(eS) {}
        try { tb = srcL.effect("Type Blur")(1).value; } catch(eB) {}
        if (tb > 0) showCur = 0;

        var txt = src;
        if (hasTw && showCur == 1) {
            try { beforeTxt = srcL.effect("Cursor Before Text")(1).value; } catch(eBf) {}
            try { curType = Math.round(srcL.effect("Cursor Type")(1).value); } catch(eCt) {}
            var curStr = "";
            if (curType == -1) {
                try {
                    var pm = srcL.marker;
                    if (pm && pm.numKeys > 0) {
                        for (var mi = 1; mi <= pm.numKeys; mi++) {
                            var mc = pm.key(mi).comment;
                            if (mc && mc.indexOf("CURSOR_CHAR:") == 0 && mc.length > 12) {
                                curStr = mc.substring(12);
                                break;
                            }
                        }
                    }
                } catch(eC) {}
                if (!curStr) curStr = "|";
            } else {
                var cArr = ["|", "_", "\u2588", "\u258C", "\u258E", "\u25CF", "\u25C6"];
                curStr = cArr[Math.max(0, Math.min(6, curType))];
            }
            if (curStr && txt.length >= curStr.length) {
                if (beforeTxt == 1 && txt.indexOf(curStr) == 0) {
                    txt = txt.substring(curStr.length);
                } else if (beforeTxt == 0 && txt.lastIndexOf(curStr) == txt.length - curStr.length) {
                    txt = txt.substring(0, txt.length - curStr.length);
                }
            }
        }
        txt = txt.replace(/[\s\u200B\u200C\u200D\u200E\u200F\uFEFF]/g, "");
        var ctrlVal = 100;
        try { ctrlVal = srcL.effect("{{OPACITY_CONTROL}}")(1).value; } catch(e) {}
        txt.length > 0 ? clamp(ctrlVal, 0, 100) : 0;
    }
}
