// TEXTORO Typewriter sourceText Expression v1.5
// ES3-Safe Grapheme Cluster Segmentation + Live Text + Reverse/Word Mode Parity
// ═══════════════════════════════════════════════════════════════════
// Supported ES3 Grapheme Rules:
// - UTF-16 Surrogate Pairs (emojis), CRLF (\r\n)
// - Arabic Tashkeel & Quranic marks (0610-061A, 064B-065F, 0670, 06D6-06ED)
// - General Combining Marks (0300-036F, 1AB0-1AFF, 1DC0-1DFF, 20D0-20FF, FE20-FE2F) & Hebrew Nikud
// - Variation Selectors (FE00-FE0F, Plane-14 E0100-E01EF), Keycap (20E3), Emoji Skin-Tone Modifiers
// - ZWJ (200D) Emoji Sequences & 2-by-2 Regional Indicator Flag Pairs
// ═══════════════════════════════════════════════════════════════════

var X = "";
var customCursor = "";
var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;
var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;
var m = thisLayer.marker;

if (m && m.numKeys > 0) {
    for (var i = 1; i <= m.numKeys; i++) {
        var c = m.key(i).comment;
        var t = m.key(i).time - inPoint;
        if (!c) continue;
        if (c.indexOf("TW_TEXT:") == 0) {
            X = c.substring(8);
        } else if (!customCursor && c.indexOf("CURSOR_CHAR:") == 0) {
            customCursor = c.substring(12);
        } else if (c == "IN_START") {
            inStart = t; hasInStart = true;
        } else if (c == "IN_END") {
            inEnd = t; hasInEnd = true;
        } else if (c == "OUT_START") {
            outStart = t; hasOutStart = true;
        } else if (c == "OUT_END") {
            outEnd = t; hasOutEnd = true;
        }
    }
}

var liveMode = 0;
try { liveMode = effect("Live Text")(1).value; } catch (e) { liveMode = 0; }
if (liveMode == 1) {
    try {
        var __doc = value;
        if (typeof __doc === "string") {
            X = __doc;
        } else if (__doc && typeof __doc.text === "string") {
            X = __doc.text;
        } else if (__doc !== null && __doc !== undefined) {
            var __str = String(__doc);
            if (__str !== "undefined" && __str !== "[object Object]") X = __str;
        }
    } catch (e) {}
}
var L = X.length;

// ES3 Grapheme Cluster Boundary Builder (returns array of UTF-16 start offsets + final L)
function _isCombiningBMP(u) {
    return (u >= 0x0300 && u <= 0x036F) ||
           (u >= 0x0591 && u <= 0x05BD) || u == 0x05BF || u == 0x05C1 || u == 0x05C2 || u == 0x05C4 || u == 0x05C5 || u == 0x05C7 ||
           (u >= 0x0610 && u <= 0x061A) || (u >= 0x064B && u <= 0x065F) || u == 0x0670 || (u >= 0x06D6 && u <= 0x06ED) ||
           (u >= 0x08D3 && u <= 0x08FF) || u == 0x200C ||
           (u >= 0x093A && u <= 0x094F) || (u >= 0x0951 && u <= 0x0957) || (u >= 0x0962 && u <= 0x0963) ||
           u == 0x0E31 || (u >= 0x0E34 && u <= 0x0E3A) || (u >= 0x0E47 && u <= 0x0E4E) ||
           (u >= 0x1AB0 && u <= 0x1AFF) || (u >= 0x1DC0 && u <= 0x1DFF) ||
           (u >= 0x20D0 && u <= 0x20FF) || u == 0x20E3 ||
           (u >= 0xFE00 && u <= 0xFE0F) || (u >= 0xFE20 && u <= 0xFE2F);
}
function _isEmojiExtPair(hi, lo) {
    // Skin tone modifiers U+1F3FB..U+1F3FF, Emoji Tag Sequences U+E0020..U+E007F, Plane-14 VS U+E0100..U+E01EF
    return (hi == 0xD83C && lo >= 0xDFFB && lo <= 0xDFFF) ||
           (hi == 0xDB40 && ((lo >= 0xDC20 && lo <= 0xDC7F) || (lo >= 0xDD00 && lo <= 0xDDEF)));
}
function _isRegionalIndicator(hi, lo) {
    return (hi == 0xD83C && lo >= 0xDDE6 && lo <= 0xDDFF);
}
function _buildGraphemeStarts(str) {
    var starts = [];
    var len = str.length;
    var idx = 0;
    while (idx < len) {
        starts.push(idx);
        var c0 = str.charCodeAt(idx);
        if (c0 == 0x0D && idx + 1 < len && str.charCodeAt(idx + 1) == 0x0A) {
            idx += 2;
            continue;
        }
        var isRI = false;
        if (c0 >= 0xD800 && c0 <= 0xDBFF && idx + 1 < len) {
            var lo0 = str.charCodeAt(idx + 1);
            if (lo0 >= 0xDC00 && lo0 <= 0xDFFF) {
                isRI = _isRegionalIndicator(c0, lo0);
                idx += 2;
            } else {
                idx += 1;
            }
        } else {
            idx += 1;
        }
        // Pair exactly 2 Regional Indicators into 1 Flag cluster
        if (isRI && idx + 1 < len && _isRegionalIndicator(str.charCodeAt(idx), str.charCodeAt(idx + 1))) {
            idx += 2;
        }
        // Consume combining marks, VS16, skin-tone modifiers, and ZWJ emoji chains
        while (idx < len) {
            var nx = str.charCodeAt(idx);
            if (_isCombiningBMP(nx)) {
                idx += 1;
                continue;
            }
            if (nx >= 0xD800 && nx <= 0xDBFF && idx + 1 < len && _isEmojiExtPair(nx, str.charCodeAt(idx + 1))) {
                idx += 2;
                continue;
            }
            if (nx == 0x200D && idx + 1 < len) {
                // ZWJ joins following emoji / cluster member atomically
                idx += 1;
                var zc = str.charCodeAt(idx);
                if (zc >= 0xD800 && zc <= 0xDBFF && idx + 1 < len) {
                    var zlo = str.charCodeAt(idx + 1);
                    idx += (zlo >= 0xDC00 && zlo <= 0xDFFF) ? 2 : 1;
                } else {
                    idx += 1;
                }
                continue;
            }
            break;
        }
    }
    starts.push(len);
    return starts;
}

// Effect Controls
var progress = 100;
try { progress = effect("TW Progress")(1).value; } catch(e) { progress = 100; }
var auto = 1;
try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }
var reverse = 0;
try { reverse = effect("TW Reverse")(1).value; } catch(e) { reverse = 0; }
var randomSpeed = 0;
try { randomSpeed = effect("Random Speed")(1).value / 100; } catch(e) { randomSpeed = 0; }
var showCursor = 0;
try { showCursor = effect("Show Cursor")(1).value; } catch(e) { showCursor = 0; }
var typeBlurVal = 0;
try { typeBlurVal = effect("Type Blur")(1).value; } catch(e) { typeBlurVal = 0; }
if (typeBlurVal > 0) showCursor = 0;
var beforeText = 0;
try { beforeText = effect("Cursor Before Text")(1).value; } catch(e) { beforeText = 0; }
var cursorType = 0;
try { cursorType = Math.round(effect("Cursor Type")(1).value); } catch(e) { cursorType = 0; }
var cursorChars = ["|", "_", "\u2588", "\u258C", "\u258E", "\u25CF", "\u25C6"];
var spacing = 0;
try { spacing = Math.round(Math.max(0, effect("Cursor Spacing")(1).value)); } catch(e) { spacing = 0; }
var wordMode = 0;
try { wordMode = effect("Word Mode")(1).value; } catch(e) { wordMode = 0; }

var easingType = 1;
var easingStrength = 1;
try { easingType = Math.round(effect("Easing Type")(1).value); } catch(e) {}
try { easingStrength = clamp(effect("Easing Strength")(1).value / 100, 0, 1); } catch(e) {}

function applyEasing(t, type) {
    t = clamp(t, 0, 1);
    if (type == 0) return t;
    if (type == 1) return 1 - (1 - t) * (1 - t);
    if (type == 2) return t * t;
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function applyRandomMod(fp) {
    if (randomSpeed > 0 && fp > 0 && fp < 1) {
        var idxSeed = 1;
        try { idxSeed = index; } catch(_eIdx) { idxSeed = 1; }
        var phase = (idxSeed % 7) * 0.9;
        var kWave = 6 * Math.PI;
        var amp = Math.min(0.85, randomSpeed * 0.75);
        fp = fp + (amp / kWave) * (Math.sin(fp * kWave + phase) - Math.sin(phase));
    }
    return clamp(fp, 0, 1);
}

var effInStart = hasInStart ? inStart : 0;
var inDuration = (hasInEnd && inEnd > effInStart) ? (inEnd - effInStart) : 2;
var effInEnd = effInStart + inDuration;
var outDuration = (hasOutStart && hasOutEnd && outEnd > outStart) ? (outEnd - outStart) : 2;
var effOutEnd = hasOutStart ? (outStart + outDuration) : -1;

var p = 0;
var currentTime = time - inPoint;

if (auto == 1) {
    if (currentTime < effInStart) {
        p = 0;
    } else if (currentTime < effInEnd) {
        var elapsed = currentTime - effInStart;
        var linearP = clamp(elapsed / Math.max(0.001, inDuration), 0, 1);
        var easedP = applyEasing(linearP, easingType);
        var finalP = applyRandomMod(linearP + (easedP - linearP) * easingStrength);
        p = finalP * 100;
    } else if (!hasOutStart || currentTime < outStart) {
        p = 100;
    } else if (currentTime < effOutEnd) {
        var elapsedOut = currentTime - outStart;
        var linearOut = clamp(elapsedOut / Math.max(0.001, outDuration), 0, 1);
        var easedOut = applyEasing(linearOut, easingType);
        var finalOut = applyRandomMod(linearOut + (easedOut - linearOut) * easingStrength);
        p = 100 - finalOut * 100;
    } else {
        p = 0;
    }
} else {
    p = progress;
}
p = clamp(p, 0, 100);

var visibleText = "";
if (L > 0) {
    if (p <= 0) {
        visibleText = (reverse == 1) ? ((wordMode == 1 && !/[^\s\u0003]/.test(X)) ? "" : X) : "";
    } else if (p >= 100) {
        visibleText = (reverse == 1) ? "" : ((wordMode == 1 && !/[^\s\u0003]/.test(X)) ? "" : X);
    } else if (wordMode == 1) {
        var wordEnds = [];
        var inWord = false;
        for (var wi = 0; wi < L; wi++) {
            var ch = X.charAt(wi);
            var isWs = (ch == " " || ch == "\r" || ch == "\n" || ch == "\t" || ch == "\u00A0" || ch == "\u0003");
            if (!isWs && !inWord) {
                inWord = true;
            } else if (isWs && inWord) {
                wordEnds.push(wi);
                inWord = false;
            }
        }
        if (inWord) wordEnds.push(L);

        var W = wordEnds.length;
        var visibleCount = (W == 1)
            ? ((reverse == 1) ? (p < 50 ? 1 : 0) : (p >= 50 ? 1 : 0))
            : ((reverse == 1) ? (W - Math.floor(W * p / 100)) : Math.floor(W * p / 100));

        if (visibleCount <= 0 || W == 0) {
            visibleText = "";
        } else if (visibleCount >= W) {
            visibleText = X;
        } else {
            visibleText = X.substring(0, wordEnds[visibleCount - 1]);
        }
    } else {
        var gStarts = _buildGraphemeStarts(X);
        var G = gStarts.length - 1;
        var T = (G == 1)
            ? ((reverse == 1) ? (p < 50 ? 1 : 0) : (p >= 50 ? 1 : 0))
            : ((reverse == 1) ? (G - Math.floor(G * p / 100)) : Math.floor(G * p / 100));
        if (T <= 0) visibleText = "";
        else if (T >= G) visibleText = X;
        else visibleText = X.substring(0, gStarts[T]);
    }
}

var cursor = "";
var spaces = "";
if (showCursor == 1) {
    cursor = (cursorType == -1 && customCursor != "") ? customCursor : cursorChars[clamp(cursorType, 0, 6)];
    if (cursor.length > 0 && visibleText.length > 0) {
        for (var si = 0; si < spacing; si++) spaces += " ";
    }
}

var outText = beforeText == 1 ? (cursor + spaces + visibleText) : (visibleText + spaces + cursor);
var fontSizeCtrl = 0;
try { fontSizeCtrl = effect("Font Size")(1).value; } catch(e) { fontSizeCtrl = 0; }
var hasTrackCtrl = false;
var trackCtrl = 0;
try { trackCtrl = effect("Tracking")(1).value; hasTrackCtrl = true; } catch(e) { hasTrackCtrl = false; trackCtrl = 0; }
var leadCtrl = 0;
try { leadCtrl = effect("Line Spacing")(1).value; } catch(e) { leadCtrl = 0; }
if ((fontSizeCtrl > 0 || hasTrackCtrl || leadCtrl > 0) && typeof style !== "undefined" && style && typeof style.setText === "function") {
    var sObj = style;
    if (fontSizeCtrl > 0 && typeof sObj.setFontSize === "function") sObj = sObj.setFontSize(Math.max(1, fontSizeCtrl));
    if (hasTrackCtrl && typeof sObj.setTracking === "function") sObj = sObj.setTracking(trackCtrl);
    if (leadCtrl > 0 && typeof sObj.setLeading === "function") {
        if (typeof sObj.setAutoLeading === "function") sObj = sObj.setAutoLeading(false);
        sObj = sObj.setLeading(Math.max(1, leadCtrl));
    }
    sObj.setText(outText);
} else {
    outText;
}
