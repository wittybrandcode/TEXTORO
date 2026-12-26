// TEXTORO Box Per-Side Stroke Path Expression v1.1
// مسار حدود الصندوق بتطبيق متسلسل دقيق (Path Offset -> Fill Collapse -> Clamped Stroke Align)
// + امتداد قوس 45° (de Casteljau) للحواف الجزئية على أشكال Pill/الدائرية + دعم Target Text
// ═══════════════════════════════════════════════════════════════════

var runIdx = 1; // Replaced with 2 for Stroke Secondary by ExpressionLoader

var srcL = (typeof hasParent !== "undefined") ? (hasParent ? parent : null) : ((typeof parent !== "undefined") ? parent : null);
if (!srcL) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") srcL = _tt; } catch(eT) {} }

if (!srcL) {
    createPath([[0, 0]], [[0, 0]], [[0, 0]], false);
} else {
    var sT = 1, sR = 1, sB = 1, sL = 1;
    try { sT = srcL.effect("Stroke Top")(1).value ? 1 : 0; } catch(eST) { sT = 1; }
    try { sR = srcL.effect("Stroke Right")(1).value ? 1 : 0; } catch(eSR) { sR = 1; }
    try { sB = srcL.effect("Stroke Bottom")(1).value ? 1 : 0; } catch(eSB) { sB = 1; }
    try { sL = srcL.effect("Stroke Left")(1).value ? 1 : 0; } catch(eSL) { sL = 1; }

    var allOff = (sT == 0 && sR == 0 && sB == 0 && sL == 0);
    var twoOppTB = (sT == 1 && sB == 1 && sR == 0 && sL == 0);
    var twoOppRL = (sR == 1 && sL == 1 && sT == 0 && sB == 0);
    var needRun2 = (twoOppTB || twoOppRL);

    var sw = 2, sOp = 100, bOp = 100;
    try { sw = Math.max(0, srcL.effect("Stroke Width")(1).value); } catch(eSW) { sw = 2; }
    try { sOp = srcL.effect("Stroke Opacity")(1).value; } catch(eSO) { sOp = 100; }
    try { bOp = srcL.effect("Box Opacity")(1).value; } catch(eBO) { bOp = 100; }

    if (allOff || (runIdx == 2 && !needRun2) || sw <= 0 || sOp <= 0 || bOp <= 0) {
        createPath([[0, 0]], [[0, 0]], [[0, 0]], false);
    } else {
        var pL = 0, pR = 0, pT = 0, pB = 0;
        try { pL = Math.max(0, srcL.effect("Padding Left")(1).value); } catch(e) { pL = 40; }
        try { pR = Math.max(0, srcL.effect("Padding Right")(1).value); } catch(e) { pR = 40; }
        try { pT = Math.max(0, srcL.effect("Padding Top")(1).value); } catch(e) { pT = 20; }
        try { pB = Math.max(0, srcL.effect("Padding Bottom")(1).value); } catch(e) { pB = 20; }

        var isLocked = 0;
        try { isLocked = srcL.effect("Lock Box Size")(1).value; } catch(e) { isLocked = 0; }

        var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;
        var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;
        var fullTxt = "";
        var m = srcL.marker;
        if (m && m.numKeys > 0) {
            for (var i = 1; i <= m.numKeys; i++) {
                var mc = m.key(i).comment;
                var mt = m.key(i).time;
                if (mc == "IN_START") { inStart = mt; hasInStart = true; }
                else if (mc == "IN_END") { inEnd = mt; hasInEnd = true; }
                else if (mc == "OUT_START") { outStart = mt; hasOutStart = true; }
                else if (mc == "OUT_END") { outEnd = mt; hasOutEnd = true; }
                else if (mc && mc.indexOf("TW_TEXT:") == 0) fullTxt = mc.substring(8);
            }
        }
        var pInPt = 0;
        try { pInPt = srcL.inPoint; } catch(eInP) {}
        if (!hasInStart && hasInEnd && inEnd > pInPt) { inStart = pInPt; hasInStart = true; }

        var auto = 1, hasTWCtrl = false;
        try { auto = srcL.effect("TW Auto")(1).value; hasTWCtrl = true; } catch(e) { auto = 1; }
        var twProg = 100;
        if (hasTWCtrl) {
            try { twProg = srcL.effect("TW Progress")(1).value; } catch(eP2) { twProg = 100; }
        }
        var isRev = 0;
        try { isRev = srcL.effect("TW Reverse")(1).value; } catch(eRev) { isRev = 0; }
        var frameDur = 0.04;
        try { frameDur = thisComp.frameDuration; } catch(eFD) { frameDur = 0.04; }

        var effInS = hasInStart ? inStart : pInPt;
        var hasValidInEnd = (hasInEnd && inEnd > effInS);
        var effInE = hasValidInEnd ? inEnd : (effInS + 2);
        var effOutE = (hasOutEnd && outEnd > outStart) ? outEnd : (hasOutStart ? (outStart + 2) : -1);

        var bEff = 0;
        var tb = 0;
        try { tb = srcL.effect("Type Blur")(1).value; } catch(e) { tb = 0; }
        if (tb > 0) {
            var blurOut = 1;
            try { blurOut = srcL.effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }
            if (auto == 1) {
                var settleTime = 0.15;
                if (hasInStart || hasInEnd || hasTWCtrl) {
                    if (effInE > effInS && time >= effInS && time < effInE) {
                        var inSet = Math.min(settleTime, (effInE - effInS) * 0.5);
                        if (isRev == 1) {
                            var revInElap = time - effInS;
                            var revInF = (inSet > 0 && revInElap < inSet) ? (revInElap / inSet) : 1;
                            bEff = tb * revInF;
                        } else {
                            var timeLeft = effInE - time;
                            var factor = (inSet > 0 && timeLeft < inSet && timeLeft >= 0) ? (timeLeft / inSet) : 1;
                            bEff = tb * factor;
                        }
                    } else if (blurOut == 1 && hasOutStart && effOutE > outStart && time >= outStart && time < effOutE) {
                        var outSet = Math.min(settleTime, (effOutE - outStart) * 0.5);
                        if (isRev == 1) {
                            var revOutLeft = effOutE - time;
                            var revOutF = (outSet > 0 && revOutLeft < outSet && revOutLeft >= 0) ? (revOutLeft / outSet) : 1;
                            bEff = tb * revOutF;
                        } else {
                            var outElapsed = time - outStart;
                            var outFactor = (outSet > 0 && outElapsed < outSet) ? (outElapsed / outSet) : 1;
                            bEff = tb * outFactor;
                        }
                    }
                }
            } else {
                if (twProg > 0 && twProg < 100) {
                    bEff = (isRev == 1) ? ((twProg < 10) ? tb * (twProg / 10) : tb) : ((twProg > 90) ? tb * ((100 - twProg) / 10) : tb);
                }
            }
        }

        var hasSampleFull = (isRev == 1) ? hasInStart : hasValidInEnd;
        var sampleFullT = (isRev == 1) ? ((tb > 0 && inStart - frameDur >= pInPt) ? (inStart - frameDur) : inStart) : effInE;

        var useLockedFallback = (hasTWCtrl && (auto == 0 || !hasSampleFull));
        var lockedRect = null;
        if (useLockedFallback) {
            try {
                var lkW = srcL.effect("Locked Width")(1).value;
                var lkH = srcL.effect("Locked Height")(1).value;
                var lkL = srcL.effect("Locked Left")(1).value;
                var lkT = srcL.effect("Locked Top")(1).value;
                if (lkW > 0 && lkH > 5) lockedRect = { left: lkL, top: lkT, width: lkW, height: lkH };
            } catch(eLk) {}
        }

        var liveRect, fullRect;
        var hasCleanFull = false;
        var isHoldSteady = (auto == 1 && bEff == 0 && (
            (isRev == 0 && hasValidInEnd && time >= effInE && (!hasOutStart || time < outStart)) ||
            (isRev == 1 && hasInStart && time < inStart) ||
            (isRev == 1 && hasOutStart && effOutE > outStart && time >= effOutE)
        ));
        if (isLocked == 1) {
            if (auto == 1 && hasSampleFull) {
                fullRect = srcL.sourceRectAtTime(sampleFullT, false);
                liveRect = fullRect;
                if (fullRect.width <= 0) {
                    if (!lockedRect && hasTWCtrl) {
                        try {
                            var lkW2 = srcL.effect("Locked Width")(1).value;
                            var lkH2 = srcL.effect("Locked Height")(1).value;
                            var lkL2 = srcL.effect("Locked Left")(1).value;
                            var lkT2 = srcL.effect("Locked Top")(1).value;
                            if (lkW2 > 0 && lkH2 > 5) lockedRect = { left: lkL2, top: lkT2, width: lkW2, height: lkH2 };
                        } catch(eLk2) {}
                    }
                    if (lockedRect) {
                        fullRect = lockedRect;
                        liveRect = lockedRect;
                        hasCleanFull = true;
                    } else {
                        liveRect = srcL.sourceRectAtTime(time, false);
                        fullRect = liveRect;
                        hasCleanFull = (bEff == 0);
                    }
                } else {
                    hasCleanFull = true;
                }
            } else if (lockedRect) {
                fullRect = lockedRect;
                liveRect = lockedRect;
                hasCleanFull = true;
            } else if (hasSampleFull && auto == 0) {
                var pAtLk = twProg;
                try { pAtLk = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePLk) {}
                var lkSampleIsFull = (isRev == 1) ? (pAtLk <= 0) : (pAtLk >= 100);
                if (lkSampleIsFull) {
                    fullRect = srcL.sourceRectAtTime(sampleFullT, false);
                    liveRect = fullRect;
                    hasCleanFull = (fullRect.width > 0);
                } else {
                    liveRect = srcL.sourceRectAtTime(time, false);
                    fullRect = liveRect;
                    hasCleanFull = (bEff == 0);
                }
            } else {
                fullRect = srcL.sourceRectAtTime(hasSampleFull ? sampleFullT : time, false);
                liveRect = fullRect;
                if (fullRect.width <= 0 && hasSampleFull) {
                    liveRect = srcL.sourceRectAtTime(time, false);
                    fullRect = liveRect;
                    hasCleanFull = (bEff == 0);
                } else {
                    hasCleanFull = (hasSampleFull || bEff == 0);
                }
            }
        } else if (isHoldSteady) {
            liveRect = srcL.sourceRectAtTime(time, false);
            fullRect = liveRect;
            hasCleanFull = true;
        } else if (!hasSampleFull || auto == 0) {
            liveRect = srcL.sourceRectAtTime(time, false);
            var hasLiveGeo0 = (liveRect.width > 0 || liveRect.height > 0);
            if (lockedRect) {
                fullRect = lockedRect;
                hasCleanFull = true;
            } else if (hasSampleFull && (hasLiveGeo0 || bEff > 0) && auto == 0) {
                var pAtSample = twProg;
                try { pAtSample = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePS) {}
                var sampleIsFull = (isRev == 1) ? (pAtSample <= 0) : (pAtSample >= 100);
                if (sampleIsFull) {
                    fullRect = srcL.sourceRectAtTime(sampleFullT, false);
                    hasCleanFull = (fullRect.width > 0);
                } else {
                    fullRect = liveRect;
                    hasCleanFull = (bEff == 0);
                }
            } else {
                fullRect = liveRect;
                hasCleanFull = (bEff == 0);
            }
        } else {
            liveRect = srcL.sourceRectAtTime(time, false);
            if (liveRect.width > 0 || liveRect.height > 0 || bEff > 0) {
                fullRect = srcL.sourceRectAtTime(sampleFullT, false);
                if (fullRect.width <= 0 && hasTWCtrl && !lockedRect) {
                    try {
                        var lkW3 = srcL.effect("Locked Width")(1).value;
                        var lkH3 = srcL.effect("Locked Height")(1).value;
                        var lkL3 = srcL.effect("Locked Left")(1).value;
                        var lkT3 = srcL.effect("Locked Top")(1).value;
                        if (lkW3 > 0 && lkH3 > 5) lockedRect = { left: lkL3, top: lkT3, width: lkW3, height: lkH3 };
                    } catch(eLk3) {}
                }
                if (fullRect.width <= 0 && lockedRect) {
                    fullRect = lockedRect;
                    hasCleanFull = true;
                } else {
                    hasCleanFull = (fullRect.width > 0);
                }
            } else {
                fullRect = liveRect;
                hasCleanFull = (bEff == 0);
            }
        }

        var curL = liveRect.left;
        var curR = liveRect.left + liveRect.width;
        var curT = liveRect.top;
        var curH = liveRect.height;
        var hasLiveGlyph = (liveRect.width > 0 || liveRect.height > 0);
        var skipBlurMath = (isLocked == 1 && hasCleanFull && fullRect.width > 0);
        if (!skipBlurMath && bEff > 0 && hasLiveGlyph) {
            var dirTxt = "";
            try {
                var _stP = srcL.text.sourceText;
                dirTxt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);
            } catch(eDT) {}
            var cleanDir = dirTxt.replace(/[\r\n]/g, "");
            var cleanDirLen = cleanDir.length;
            var isLiveTxt = 0;
            try { isLiveTxt = srcL.effect("Live Text")(1).value; } catch(eLT) {}
            var dirRef = "";
            if (isLiveTxt == 1) {
                try {
                    if (hasSampleFull && srcL.text.sourceText && typeof srcL.text.sourceText.valueAtTime === "function") {
                        var _stRef = srcL.text.sourceText.valueAtTime(sampleFullT);
                        dirRef = String((_stRef && _stRef.value !== undefined) ? _stRef.value : _stRef);
                    } else {
                        dirRef = dirTxt;
                    }
                } catch(ePre) { dirRef = dirTxt; }
            } else {
                dirRef = fullTxt ? fullTxt : dirTxt;
            }
            if (!dirRef) dirRef = dirTxt;

            var headIsLeft = false;
            var arCnt = 0, latCnt = 0;
            for (var ci = 0; ci < dirRef.length && ci < 120; ci++) {
                var code = dirRef.charCodeAt(ci);
                if ((code >= 0x0590 && code <= 0x05FF) || (code >= 0x0600 && code <= 0x06FF) ||
                    (code >= 0x0750 && code <= 0x077F) || (code >= 0x08A0 && code <= 0x08FF) ||
                    (code >= 0xFB50 && code <= 0xFDFF) || (code >= 0xFE70 && code <= 0xFEFC)) {
                    arCnt++;
                } else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||
                           (code >= 0x00C0 && code <= 0x024F) || (code >= 0x0370 && code <= 0x04FF)) {
                    latCnt++;
                }
            }
            if (arCnt > latCnt) {
                headIsLeft = true;
            } else if (latCnt > arCnt) {
                headIsLeft = false;
            } else {
                try { headIsLeft = (srcL.effect("Box RTL")(1).value == 1); } catch(eBR) { headIsLeft = false; }
            }

            var trailWs = 0;
            for (var wi = cleanDirLen - 1; wi >= 0; wi--) {
                var wc = cleanDir.charAt(wi);
                if (wc == " " || wc == "\t" || wc == "\u00A0") trailWs++;
                else break;
            }
            var effHeadBlur = bEff;
            if (trailWs >= 3) effHeadBlur = 0;
            else if (trailWs == 2) effHeadBlur = bEff * 0.25;
            else if (trailWs == 1) effHeadBlur = bEff * 0.6;

            var hasFullB = (hasCleanFull && fullRect.width > 0);
            var fullL = fullRect.left;
            var fullR = fullRect.left + fullRect.width;
            if (effHeadBlur > 1.5 && hasFullB && (dirTxt.indexOf("\r") !== -1 || dirTxt.indexOf("\n") !== -1)) {
                var lastNlIdx = Math.max(dirTxt.lastIndexOf("\r"), dirTxt.lastIndexOf("\n"));
                if (lastNlIdx >= 0 && (dirTxt.length - 1 - lastNlIdx) >= 1) {
                    var edgeTol = Math.min(1.5, effHeadBlur * 0.4);
                    if (!headIsLeft && Math.abs((liveRect.left + liveRect.width) - fullR) <= edgeTol) {
                        effHeadBlur = 0;
                    } else if (headIsLeft && Math.abs(liveRect.left - fullL) <= edgeTol) {
                        effHeadBlur = 0;
                    }
                }
            }
            if (headIsLeft) {
                curL += effHeadBlur;
                if (curL > curR) curL = curR;
            } else {
                curR -= effHeadBlur;
                if (curR < curL) curR = curL;
            }
            if (hasFullB && curL < fullL) curL = fullL;
            if (hasFullB && curR > fullR) curR = fullR;
            if (curR < curL) {
                if (headIsLeft) curL = curR;
                else curR = curL;
            }
            if (effHeadBlur > 0) {
                var midY = curT + curH / 2;
                curH = Math.max(0, curH - 2 * bEff);
                curT = midY - curH / 2;
            }
        }

        var w = 0, h = 0, left0 = 0, top0 = 0;
        var useCleanFullV = (hasCleanFull && fullRect.height > 5);
        if (isLocked == 1) {
            w = (hasCleanFull && fullRect.width > 0) ? fullRect.width : Math.max(0, curR - curL);
            h = useCleanFullV ? fullRect.height : curH;
            left0 = (hasCleanFull && fullRect.width > 0) ? fullRect.left : ((curR >= curL) ? curL : (curL + curR) / 2);
            top0 = useCleanFullV ? fullRect.top : curT;
        } else {
            h = useCleanFullV ? fullRect.height : curH;
            top0 = useCleanFullV ? fullRect.top : curT;

            if (hasLiveGlyph) {
                w = Math.max(0, curR - curL);
                left0 = (curR >= curL) ? curL : (curL + curR) / 2;
            } else {
                w = 0;
                var isRTL = 0;
                try { isRTL = srcL.effect("Box RTL")(1).value; } catch(e) { isRTL = 0; }
                left0 = (isRTL == 1 && fullRect.width > 0) ? (fullRect.left + fullRect.width) : fullRect.left;
            }
        }

        var totalW = Math.max(0, w + pL + pR);
        var totalH = Math.max(0, h + pT + pB);
        var cx = left0 - pL + totalW / 2;
        var cy = top0 + h / 2 + (pB - pT) / 2;

        var left = cx - totalW / 2;
        var right = cx + totalW / 2;
        var top = cy - totalH / 2;
        var bottom = cy + totalH / 2;

        var fullR = 0;
        try { fullR = srcL.effect("Corner Full Round")(1).value; } catch(eFR) {}
        var rTL = 0, rTR = 0, rBR = 0, rBL = 0;
        if (fullR == 1) {
            var pillR = Math.min(totalW, totalH) / 2;
            rTL = pillR; rTR = pillR; rBR = pillR; rBL = pillR;
        } else {
            var has4C = false;
            try { rTL = Math.max(0, srcL.effect("Corner TL")(1).value); has4C = true; } catch(eC0) { has4C = false; }
            if (has4C) {
                try { rTR = Math.max(0, srcL.effect("Corner TR")(1).value); } catch(eC1) {}
                try { rBR = Math.max(0, srcL.effect("Corner BR")(1).value); } catch(eC2) {}
                try { rBL = Math.max(0, srcL.effect("Corner BL")(1).value); } catch(eC3) {}
            } else {
                var uniR = 0;
                try { uniR = Math.max(0, srcL.effect("Corner Radius")(1).value); } catch(eCU) {}
                rTL = uniR; rTR = uniR; rBR = uniR; rBL = uniR;
            }
        }

        // CSS Proportional Clamping قبل Offset
        var fPre = 1;
        if (rTL + rTR > totalW && rTL + rTR > 0) fPre = Math.min(fPre, totalW / (rTL + rTR));
        if (rBL + rBR > totalW && rBL + rBR > 0) fPre = Math.min(fPre, totalW / (rBL + rBR));
        if (rTL + rBL > totalH && rTL + rBL > 0) fPre = Math.min(fPre, totalH / (rTL + rBL));
        if (rTR + rBR > totalH && rTR + rBR > 0) fPre = Math.min(fPre, totalH / (rTR + rBR));
        if (fPre < 0) fPre = 0;
        rTL *= fPre; rTR *= fPre; rBR *= fPre; rBL *= fPre;

        // الخطوة 1: تطبيق Path Offset أولاً لتطابق Fill Offset Paths (Round Join)
        var pathOff = 0;
        try { pathOff = srcL.effect("Path Offset")(1).value; } catch(ePO) {}
        var fillW = totalW + 2 * pathOff;
        var fillH = totalH + 2 * pathOff;

        if (fillW <= 0 || fillH <= 0) {
            // التعبئة انهارت كلياً بسبب Path Offset السالب -> إخفاء الحد تماماً
            createPath([[0, 0]], [[0, 0]], [[0, 0]], false);
        } else {
            left -= pathOff; right += pathOff; top -= pathOff; bottom += pathOff;
            var bTL = (pathOff > 0) ? (rTL + pathOff) : ((rTL > 0) ? Math.max(0, rTL + pathOff) : 0);
            var bTR = (pathOff > 0) ? (rTR + pathOff) : ((rTR > 0) ? Math.max(0, rTR + pathOff) : 0);
            var bBR = (pathOff > 0) ? (rBR + pathOff) : ((rBR > 0) ? Math.max(0, rBR + pathOff) : 0);
            var bBL = (pathOff > 0) ? (rBL + pathOff) : ((rBL > 0) ? Math.max(0, rBL + pathOff) : 0);

            var fFill = 1;
            if (bTL + bTR > fillW && bTL + bTR > 0) fFill = Math.min(fFill, fillW / (bTL + bTR));
            if (bBL + bBR > fillW && bBL + bBR > 0) fFill = Math.min(fFill, fillW / (bBL + bBR));
            if (bTL + bBL > fillH && bTL + bBL > 0) fFill = Math.min(fFill, fillH / (bTL + bBL));
            if (bTR + bBR > fillH && bTR + bBR > 0) fFill = Math.min(fFill, fillH / (bTR + bBR));
            if (fFill < 0) fFill = 0;
            bTL *= fFill; bTR *= fFill; bBR *= fFill; bBL *= fFill;

            // الخطوة 2: تطبيق Stroke Align متسلسلاً مع تقليص Inside Stroke Width المطابق لـ BoxManager
            var sAlign = 0;
            try { sAlign = Math.round(srcL.effect("Stroke Align")(1).value); } catch(eSA) { sAlign = 0; }
            var swEff = (sAlign == 1) ? Math.min(sw, Math.min(fillW, fillH)) : sw;
            var alignShift = (sAlign == 1) ? (-swEff / 2) : ((sAlign == 2) ? (swEff / 2) : 0);
            var allOn = (sT == 1 && sR == 1 && sB == 1 && sL == 1);

            // Only shift enabled sides perpendicularly so open partial-edge endpoints stay flush with Fill!
            var lShift = (allOn || sL == 1) ? alignShift : 0;
            var rShift = (allOn || sR == 1) ? alignShift : 0;
            var tShift = (allOn || sT == 1) ? alignShift : 0;
            var bShift = (allOn || sB == 1) ? alignShift : 0;

            left -= lShift; right += rShift; top -= tShift; bottom += bShift;
            if (right < left) { var mxP = (left + right) / 2; left = mxP; right = mxP; }
            if (bottom < top) { var myP = (top + bottom) / 2; top = myP; bottom = myP; }
            var strokeW = Math.max(0, right - left);
            var strokeH = Math.max(0, bottom - top);

            if (sAlign == 2) {
                rTL = (bTL > 0) ? (bTL + alignShift * Math.min(1, bTL)) : 0;
                rTR = (bTR > 0) ? (bTR + alignShift * Math.min(1, bTR)) : 0;
                rBR = (bBR > 0) ? (bBR + alignShift * Math.min(1, bBR)) : 0;
                rBL = (bBL > 0) ? (bBL + alignShift * Math.min(1, bBL)) : 0;
            } else {
                rTL = (bTL > 0) ? Math.max(0, bTL + alignShift) : 0;
                rTR = (bTR > 0) ? Math.max(0, bTR + alignShift) : 0;
                rBR = (bBR > 0) ? Math.max(0, bBR + alignShift) : 0;
                rBL = (bBL > 0) ? Math.max(0, bBL + alignShift) : 0;
            }

            var fSt = 1;
            if (rTL + rTR > strokeW && rTL + rTR > 0) fSt = Math.min(fSt, strokeW / (rTL + rTR));
            if (rBL + rBR > strokeW && rBL + rBR > 0) fSt = Math.min(fSt, strokeW / (rBL + rBR));
            if (rTL + rBL > strokeH && rTL + rBL > 0) fSt = Math.min(fSt, strokeH / (rTL + rBL));
            if (rTR + rBR > strokeH && rTR + rBR > 0) fSt = Math.min(fSt, strokeH / (rTR + rBR));
            if (fSt < 0) fSt = 0;
            rTL *= fSt; rTR *= fSt; rBR *= fSt; rBL *= fSt;

            var k = 0.55228475;

            if (allOn) {
                var fullPts = [], fullInT = [], fullOutT = [];
                if (rTL >= 0.001) { fullPts.push([left + rTL, top]); fullInT.push([-rTL * k, 0]); fullOutT.push([0, 0]); }
                else { fullPts.push([left, top]); fullInT.push([0, 0]); fullOutT.push([0, 0]); }
                if (rTR >= 0.001) {
                    fullPts.push([right - rTR, top]); fullInT.push([0, 0]); fullOutT.push([rTR * k, 0]);
                    fullPts.push([right, top + rTR]); fullInT.push([0, -rTR * k]); fullOutT.push([0, 0]);
                } else { fullPts.push([right, top]); fullInT.push([0, 0]); fullOutT.push([0, 0]); }
                if (rBR >= 0.001) {
                    fullPts.push([right, bottom - rBR]); fullInT.push([0, 0]); fullOutT.push([0, rBR * k]);
                    fullPts.push([right - rBR, bottom]); fullInT.push([rBR * k, 0]); fullOutT.push([0, 0]);
                } else { fullPts.push([right, bottom]); fullInT.push([0, 0]); fullOutT.push([0, 0]); }
                if (rBL >= 0.001) {
                    fullPts.push([left + rBL, bottom]); fullInT.push([0, 0]); fullOutT.push([-rBL * k, 0]);
                    fullPts.push([left, bottom - rBL]); fullInT.push([0, rBL * k]); fullOutT.push([0, 0]);
                } else { fullPts.push([left, bottom]); fullInT.push([0, 0]); fullOutT.push([0, 0]); }
                if (rTL >= 0.001) { fullPts.push([left, top + rTL]); fullInT.push([0, 0]); fullOutT.push([0, -rTL * k]); }
                createPath(fullPts, fullInT, fullOutT, true);
            } else {
                // ثوابت تقسيم قوس ربع دائرة إلى 45° (de Casteljau الدقيق)
                var d45 = 0.29289322; // 1 - cos(45°)
                var h45 = 0.26521649; // (4/3)*tan(pi/16) للثمن الدائري (45°)
                var s45 = 0.70710678; // sin(45°) = cos(45°)

                var edgesInfo = [
                    {
                        s: [left + rTL, top], e: [right - rTR, top],
                        rPrev: rTL, rNext: rTR,
                        outN: [rTR * k, 0], inN: [0, -rTR * k],
                        // 45° دخول من زاوية TL وخروج نحو زاوية TR
                        pIn45: [left + rTL * d45, top + rTL * d45],
                        outIn45: [rTL * h45 * s45, -rTL * h45 * s45],
                        inStart45: [-rTL * h45, 0],
                        pOut45: [right - rTR * d45, top + rTR * d45],
                        outEnd45: [rTR * h45, 0],
                        inOut45: [-rTR * h45 * s45, -rTR * h45 * s45]
                    },
                    {
                        s: [right, top + rTR], e: [right, bottom - rBR],
                        rPrev: rTR, rNext: rBR,
                        outN: [0, rBR * k], inN: [rBR * k, 0],
                        pIn45: [right - rTR * d45, top + rTR * d45],
                        outIn45: [rTR * h45 * s45, rTR * h45 * s45],
                        inStart45: [0, -rTR * h45],
                        pOut45: [right - rBR * d45, bottom - rBR * d45],
                        outEnd45: [0, rBR * h45],
                        inOut45: [rBR * h45 * s45, -rBR * h45 * s45]
                    },
                    {
                        s: [right - rBR, bottom], e: [left + rBL, bottom],
                        rPrev: rBR, rNext: rBL,
                        outN: [-rBL * k, 0], inN: [0, rBL * k],
                        pIn45: [right - rBR * d45, bottom - rBR * d45],
                        outIn45: [-rBR * h45 * s45, rBR * h45 * s45],
                        inStart45: [rBR * h45, 0],
                        pOut45: [left + rBL * d45, bottom - rBL * d45],
                        outEnd45: [-rBL * h45, 0],
                        inOut45: [rBL * h45 * s45, rBL * h45 * s45]
                    },
                    {
                        s: [left, bottom - rBL], e: [left, top + rTL],
                        rPrev: rBL, rNext: rTL,
                        outN: [0, -rTL * k], inN: [-rTL * k, 0],
                        pIn45: [left + rBL * d45, bottom - rBL * d45],
                        outIn45: [-rBL * h45 * s45, -rBL * h45 * s45],
                        inStart45: [0, rBL * h45],
                        pOut45: [left + rTL * d45, top + rTL * d45],
                        outEnd45: [0, -rTL * h45],
                        inOut45: [-rTL * h45 * s45, rTL * h45 * s45]
                    }
                ];

                var runEdges = [];
                if (twoOppTB) {
                    runEdges = (runIdx == 2) ? [2] : [0];
                } else if (twoOppRL) {
                    runEdges = (runIdx == 2) ? [3] : [1];
                } else {
                    var flags = [sT, sR, sB, sL];
                    var offPos = -1;
                    for (var fi = 0; fi < 4; fi++) {
                        if (flags[fi] == 0) { offPos = fi; break; }
                    }
                    for (var step = 1; step <= 4; step++) {
                        var idx = (offPos + step) % 4;
                        if (flags[idx] == 1) runEdges.push(idx);
                        else if (runEdges.length > 0) break;
                    }
                }

                if (runEdges.length == 0) {
                    createPath([[0, 0]], [[0, 0]], [[0, 0]], false);
                } else {
                    var pts = [], inT = [], outT = [];
                    var firstInfo = edgesInfo[runEdges[0]];
                    var isSingleCollapsedPill = (runEdges.length == 1 &&
                        Math.abs(firstInfo.s[0] - firstInfo.e[0]) < 0.5 &&
                        Math.abs(firstInfo.s[1] - firstInfo.e[1]) < 0.5 &&
                        (firstInfo.rPrev > 0.01 || firstInfo.rNext > 0.01));

                    if (isSingleCollapsedPill) {
                        // حافة وحيدة منهارة على شكل Pill/دائرة -> رسم قوس 45° مزدوج دقيق (de Casteljau)
                        pts.push(firstInfo.pIn45);
                        inT.push([0, 0]);
                        outT.push(firstInfo.outIn45);
                        pts.push(firstInfo.s);
                        inT.push(firstInfo.inStart45);
                        outT.push(firstInfo.outEnd45);
                        pts.push(firstInfo.pOut45);
                        inT.push(firstInfo.inOut45);
                        outT.push([0, 0]);
                    } else {
                        pts.push(firstInfo.s);
                        inT.push([0, 0]);
                        outT.push([0, 0]);

                        for (var ri = 0; ri < runEdges.length; ri++) {
                            var curInfo = edgesInfo[runEdges[ri]];
                            var isLast = (ri == runEdges.length - 1);
                            if (isLast) {
                                pts.push(curInfo.e);
                                inT.push([0, 0]);
                                outT.push([0, 0]);
                            } else if (curInfo.rNext > 0.01) {
                                var nextInfo = edgesInfo[runEdges[ri + 1]];
                                pts.push(curInfo.e);
                                inT.push([0, 0]);
                                outT.push(curInfo.outN);

                                pts.push(nextInfo.s);
                                inT.push(curInfo.inN);
                                outT.push([0, 0]);
                            } else {
                                pts.push(curInfo.e);
                                inT.push([0, 0]);
                                outT.push([0, 0]);
                            }
                        }
                    }
                    createPath(pts, inT, outT, false);
                }
            }
        }
    }
}
