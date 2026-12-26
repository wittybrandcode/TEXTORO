// TEXTORO Box 4-Corners Path Expression v1.8
// حساب مسار الزوايا الـ4 بتقليص نسبي (CSS Proportional Clamping) + حذف النقاط المكررة عند r=0
// ═══════════════════════════════════════════════════════════════════

var srcL = (typeof hasParent !== "undefined") ? (hasParent ? parent : null) : ((typeof parent !== "undefined") ? parent : null);
if (!srcL) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") srcL = _tt; } catch(eT) {} }

if (!srcL) {
    createPath([[-50,-25],[50,-25],[50,25],[-50,25]], [], [], true);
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
            var progVel = 0;
            try { var _pv = srcL.effect("TW Progress")(1).velocity; if (typeof _pv === "number") progVel = _pv; } catch(ePV) {}
            var skipManOut = (blurOut == 0 && ((isRev == 0 && progVel < -0.01) || (isRev == 1 && progVel > 0.01)));
            if (!skipManOut && twProg > 0 && twProg < 100) {
                bEff = (isRev == 1) ? ((twProg < 10) ? tb * (twProg / 10) : tb) : ((twProg > 90) ? tb * ((100 - twProg) / 10) : tb);
            }
        }
    }

    var hasSampleFull = (isRev == 1) ? hasInStart : hasValidInEnd;
    var sampleFullT = (isRev == 1) ? ((tb > 0 && inStart - frameDur >= pInPt) ? (inStart - frameDur) : inStart) : effInE;

    var useLockedFallback = ((isLocked == 1 && (!hasTWCtrl || auto == 0 || !hasSampleFull)) || (hasTWCtrl && (auto == 0 || !hasSampleFull)));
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
        var cleanDir = dirTxt.replace(/[\r\n\u0003]/g, "");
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
        var hasMultiNl = (dirTxt.indexOf("\r") !== -1 || dirTxt.indexOf("\n") !== -1 || dirTxt.indexOf("\u0003") !== -1);
        if (effHeadBlur > 1.5 && hasMultiNl) {
            var mlLines = dirTxt.split(/\r\n|\r|\n|\u0003/);
            if (mlLines.length > 1) {
                var actLine = mlLines[mlLines.length - 1].replace(/^\s+|\s+$/g, "");
                var maxPrevLen = 0;
                for (var li = 0; li < mlLines.length - 1; li++) {
                    var pl = mlLines[li].replace(/^\s+|\s+$/g, "").length;
                    if (pl > maxPrevLen) maxPrevLen = pl;
                }
                if (actLine.length >= 1 && maxPrevLen > actLine.length + 2) {
                    effHeadBlur = 0;
                } else if (hasFullB && actLine.length >= 1) {
                    var edgeTol = Math.min(1.5, effHeadBlur * 0.4);
                    if (!headIsLeft && Math.abs((liveRect.left + liveRect.width) - fullR) <= edgeTol) {
                        effHeadBlur = 0;
                    } else if (headIsLeft && Math.abs(liveRect.left - fullL) <= edgeTol) {
                        effHeadBlur = 0;
                    }
                }
            }
        }
        var wmB = 0;
        try { wmB = srcL.effect("Word Mode")(1).value; } catch(eWMB) {}
        var trimmedClean = cleanDir.replace(/^[ \t\u00A0]+|[ \t\u00A0]+$/g, "");
        var allVisBlurred = (effHeadBlur > 0 && !hasMultiNl) && (
            (wmB == 1) ? (trimmedClean.length > 0 && !/[ \t\u00A0]/.test(trimmedClean)) : (cleanDirLen > 0 && cleanDirLen <= 3)
        );
        var liveMidX = liveRect.left + liveRect.width * 0.5;
        var isCenteredGeo = hasFullB
            ? (Math.abs(liveMidX - (fullRect.left + fullRect.width * 0.5)) <= 2.0 && liveRect.left > fullL + 1 && (liveRect.left + liveRect.width) < fullR - 1)
            : (Math.abs(liveMidX) <= 2.0);
        if (headIsLeft) {
            curL += effHeadBlur;
            if (allVisBlurred && isCenteredGeo) {
                curR -= effHeadBlur;
            }
        } else {
            curR -= effHeadBlur;
            if (allVisBlurred && isCenteredGeo) {
                curL += effHeadBlur;
            }
        }
        if (hasFullB && curL < fullL) curL = fullL;
        if (hasFullB && curR > fullR) curR = fullR;
        if (curR < curL) {
            if (isCenteredGeo) {
                var midX0 = (curL + curR) / 2;
                curL = midX0; curR = midX0;
            } else if (headIsLeft) {
                curL = curR;
            } else {
                curR = curL;
            }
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

    var fullR = 0;
    try { fullR = srcL.effect("Corner Full Round")(1).value; } catch(eFR) {}
    var rTL = 0, rTR = 0, rBR = 0, rBL = 0;
    if (fullR == 1) {
        var pillR = Math.min(totalW, totalH) / 2;
        rTL = pillR; rTR = pillR; rBR = pillR; rBL = pillR;
    } else {
        try { rTL = Math.max(0, srcL.effect("Corner TL")(1).value); } catch(e) {}
        try { rTR = Math.max(0, srcL.effect("Corner TR")(1).value); } catch(e) {}
        try { rBR = Math.max(0, srcL.effect("Corner BR")(1).value); } catch(e) {}
        try { rBL = Math.max(0, srcL.effect("Corner BL")(1).value); } catch(e) {}
    }

    // تقليص نسبي قياسي (CSS Proportional Radius Clamping) يحفظ الزوايا غير المتماثلة دون تقاطع
    var fScale = 1;
    if (rTL + rTR > totalW && rTL + rTR > 0) fScale = Math.min(fScale, totalW / (rTL + rTR));
    if (rBL + rBR > totalW && rBL + rBR > 0) fScale = Math.min(fScale, totalW / (rBL + rBR));
    if (rTL + rBL > totalH && rTL + rBL > 0) fScale = Math.min(fScale, totalH / (rTL + rBL));
    if (rTR + rBR > totalH && rTR + rBR > 0) fScale = Math.min(fScale, totalH / (rTR + rBR));
    if (fScale < 0) fScale = 0;
    rTL *= fScale; rTR *= fScale; rBR *= fScale; rBL *= fScale;

    var left = cx - totalW / 2;
    var right = cx + totalW / 2;
    var top = cy - totalH / 2;
    var bottom = cy + totalH / 2;

    var k = 0.55228475;
    var pts = [], inT = [], outT = [];

    // إصدار نقطة واحدة نظيفة عند الزوايا الحادة (r < 0.001) ونقطتين بمنحنى Bezier عند الزوايا المستديرة
    if (rTL >= 0.001) {
        pts.push([left + rTL, top]); inT.push([-rTL * k, 0]); outT.push([0, 0]);
    } else {
        pts.push([left, top]); inT.push([0, 0]); outT.push([0, 0]);
    }
    if (rTR >= 0.001) {
        pts.push([right - rTR, top]); inT.push([0, 0]); outT.push([rTR * k, 0]);
        pts.push([right, top + rTR]); inT.push([0, -rTR * k]); outT.push([0, 0]);
    } else {
        pts.push([right, top]); inT.push([0, 0]); outT.push([0, 0]);
    }
    if (rBR >= 0.001) {
        pts.push([right, bottom - rBR]); inT.push([0, 0]); outT.push([0, rBR * k]);
        pts.push([right - rBR, bottom]); inT.push([rBR * k, 0]); outT.push([0, 0]);
    } else {
        pts.push([right, bottom]); inT.push([0, 0]); outT.push([0, 0]);
    }
    if (rBL >= 0.001) {
        pts.push([left + rBL, bottom]); inT.push([0, 0]); outT.push([-rBL * k, 0]);
        pts.push([left, bottom - rBL]); inT.push([0, rBL * k]); outT.push([0, 0]);
    } else {
        pts.push([left, bottom]); inT.push([0, 0]); outT.push([0, 0]);
    }
    if (rTL >= 0.001) {
        pts.push([left, top + rTL]); inT.push([0, 0]); outT.push([0, -rTL * k]);
    }

    // دمج الرؤوس المتطابقة (Pill -> 6 نقاط ناعمة C1، Circle -> 4 نقاط ناعمة بلا شقوق)
    var mPts = [], mIn = [], mOut = [];
    for (var mi = 0; mi < pts.length; mi++) {
        var curP = pts[mi], curI = inT[mi], curO = outT[mi];
        if (mPts.length > 0 &&
            Math.abs(curP[0] - mPts[mPts.length - 1][0]) < 1e-3 &&
            Math.abs(curP[1] - mPts[mPts.length - 1][1]) < 1e-3) {
            mOut[mOut.length - 1] = curO;
        } else {
            mPts.push(curP); mIn.push(curI); mOut.push(curO);
        }
    }
    if (mPts.length > 1 &&
        Math.abs(mPts[mPts.length - 1][0] - mPts[0][0]) < 1e-3 &&
        Math.abs(mPts[mPts.length - 1][1] - mPts[0][1]) < 1e-3) {
        mIn[0] = mIn[mIn.length - 1];
        mPts.pop(); mIn.pop(); mOut.pop();
    }

    createPath(mPts, mIn, mOut, true);
}
