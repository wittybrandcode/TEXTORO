// TEXTORO Typewriter sourceText Expression v1.3
// النص مخزن في Marker (TW_TEXT:)
// ═══════════════════════════════════════════════════════════════════
// v1.3 Updates:
// - Smart Direction Detection (اكتشاف الاتجاه تلقائياً)
// - RTL Word Mode (وضع الكلمات للعربية)
// - Arabic Ligatures Support (دعم الاتصال بين الحروف)
// - Mixed Text Support (دعم النص المختلط)
// - Zero-Width Joiner (ZWJ) for connected letters
// ═══════════════════════════════════════════════════════════════════

var X = "";
var customCursor = "";
var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;
var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;
var m = thisLayer.marker;

// ═══════════════════════════════════════════════════════════════════
// قراءة جميع Markers في loop واحد (تحسين الأداء)
// ═══════════════════════════════════════════════════════════════════
if (m && m.numKeys > 0) {
    for (var i = 1; i <= m.numKeys; i++) {
        var c = m.key(i).comment;
        var t = m.key(i).time - inPoint;
        
        if (c.indexOf("TW_TEXT:") == 0) {
            X = c.substring(8);
        } else if (c.indexOf("CURSOR_CHAR:") == 0) {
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

var L = X.length;

// Effect Controls - Basic
var progress = effect("TW Progress")(1);
var auto = effect("TW Auto")(1);
var reverse = effect("TW Reverse")(1);
var randomSpeed = effect("Random Speed")(1) / 100;
var showCursor = effect("Show Cursor")(1);
var beforeText = effect("Cursor Before Text")(1);
var cursorType = Math.round(effect("Cursor Type")(1));
var cursorChars = ["|", "_", "\u2588", "\u258C", "\u258E", "\u25CF", "\u25C6"];
var spacing = Math.round(Math.max(0, effect("Cursor Spacing")(1)));
var wordMode = effect("Word Mode")(1);
var isRTL = effect("Box RTL")(1);

// Effect Controls - Easing
var easingType = 1;
var easingStrength = 1;
try { easingType = Math.round(effect("Easing Type")(1)); } catch(e) {}
try { easingStrength = effect("Easing Strength")(1) / 100; } catch(e) {}

// ═══════════════════════════════════════════════════════════════════
// RTL Detection & Support Functions (v1.3 NEW)
// ═══════════════════════════════════════════════════════════════════

// اكتشاف إذا كان الحرف عربي
function isArabicChar(ch) {
    var code = ch.charCodeAt(0);
    // Arabic Unicode range: 0600-06FF, Arabic Supplement: 0750-077F
    // Arabic Extended-A: 08A0-08FF, Arabic Presentation Forms: FB50-FDFF, FE70-FEFF
    return (code >= 0x0600 && code <= 0x06FF) ||
           (code >= 0x0750 && code <= 0x077F) ||
           (code >= 0x08A0 && code <= 0x08FF) ||
           (code >= 0xFB50 && code <= 0xFDFF) ||
           (code >= 0xFE70 && code <= 0xFEFF);
}

// اكتشاف اتجاه النص تلقائياً
function detectTextDirection(text) {
    var arabicCount = 0;
    var latinCount = 0;
    for (var i = 0; i < text.length && i < 50; i++) { // فحص أول 50 حرف فقط للأداء
        var ch = text.charAt(i);
        if (isArabicChar(ch)) arabicCount++;
        else if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z')) latinCount++;
    }
    return arabicCount > latinCount;
}

// ═══════════════════════════════════════════════════════════════════
// Easing Functions (حركة أنعم)
// ═══════════════════════════════════════════════════════════════════
function applyEasing(t, type) {
    t = clamp(t, 0, 1);
    if (type == 0) return t; // Linear
    if (type == 1) return 1 - (1 - t) * (1 - t); // Ease Out (Quad)
    if (type == 2) return t * t; // Ease In (Quad)
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // Ease In-Out
}

// ═══════════════════════════════════════════════════════════════════
// حساب المدة والتقدم
// ═══════════════════════════════════════════════════════════════════
var effInStart = hasInStart ? inStart : 0;
var inDuration = (hasInEnd && inEnd > effInStart) ? (inEnd - effInStart) : 2;
var effInEnd = hasInEnd ? inEnd : (effInStart + inDuration);
var outDuration = (hasOutStart && hasOutEnd && outEnd > outStart) ? (outEnd - outStart) : 2;

var p = 0;
var currentTime = time - inPoint;

if (auto == 1) {
    if (currentTime < effInStart) {
        p = 0;
    } else if (currentTime < effInEnd) {
        var elapsed = currentTime - effInStart;
        var linearP = clamp(elapsed / Math.max(0.001, inDuration), 0, 1);
        var easedP = applyEasing(linearP, easingType);
        var finalP = linearP + (easedP - linearP) * easingStrength;
        if (randomSpeed > 0 && finalP > 0 && finalP < 1) {
            var phase = (index % 7) * 0.9;
            var kWave = 6 * Math.PI;
            var amp = Math.min(0.85, randomSpeed * 0.75);
            finalP = finalP + (amp / kWave) * (Math.sin(finalP * kWave + phase) - Math.sin(phase));
        }
        p = clamp(finalP * 100, 0, 100);
    } else if (!hasOutStart || currentTime < outStart) {
        p = 100;
    } else if (!hasOutEnd || currentTime < outEnd) {
        var elapsedOut = currentTime - outStart;
        var linearP = clamp(elapsedOut / Math.max(0.001, outDuration), 0, 1);
        var easedP = applyEasing(linearP, easingType);
        var finalP = linearP + (easedP - linearP) * easingStrength;
        p = 100 - finalP * 100;
    } else {
        p = 0;
    }
} else {
    p = progress;
}

p = clamp(p, 0, 100);

// ═══════════════════════════════════════════════════════════════════
// حساب النص المرئي (v1.3 - RTL Support)
// ═══════════════════════════════════════════════════════════════════
var visibleText = "";

// اكتشاف الاتجاه: إما من Effect Control أو تلقائياً
var textIsRTL = (isRTL == 1) || detectTextDirection(X);

if (wordMode == 1) {
    // ═══════════════════════════════════════════════════════════════
    // Word Mode (للعربية أو عند التفعيل يدوياً)
    // ═══════════════════════════════════════════════════════════════
    var words = X.split(" ");
    var W = words.length;
    var visibleCount = Math.floor(W * p / 100);
    
    if (reverse == 1) {
        visibleCount = W - visibleCount;
    }
    
    if (textIsRTL && isRTL == 1) {
        // RTL: الكلمات تظهر من اليمين (نهاية المصفوفة)
        // لكن After Effects يعرض RTL تلقائياً، فنأخذ من البداية
        visibleText = words.slice(0, visibleCount).join(" ");
    } else {
        // LTR: الكلمات تظهر من اليسار (بداية المصفوفة)
        visibleText = words.slice(0, visibleCount).join(" ");
    }
} else {
    // ═══════════════════════════════════════════════════════════════
    // Character Mode (تجنب حقن ZWJ لمنع تبدّل خط الحرف الأخير إلى خط النظام البديل)
    // ═══════════════════════════════════════════════════════════════
    var T = reverse == 1 ? Math.floor(L * (100 - p) / 100) : Math.floor(L * p / 100);
    visibleText = X.substring(0, T);
}

// ═══════════════════════════════════════════════════════════════════
// المؤشر
// ═══════════════════════════════════════════════════════════════════
var cursor = "";
var spaces = "";
if (showCursor == 1) {
    cursor = (cursorType == -1 && customCursor != "") ? customCursor : cursorChars[clamp(cursorType, 0, 6)];
    if (cursor.length > 0) {
        for (var i = 0; i < spacing; i++) spaces += " ";
    }
}

// ═══════════════════════════════════════════════════════════════════
// النتيجة النهائية
// ═══════════════════════════════════════════════════════════════════
// في كلتا اللغتين العربية والإنجليزية:
// - beforeText == 0 (الافتراضي): المؤشر عند رأس الكتابة (نهاية النص: visibleText + cursor)
// - beforeText == 1 (مفعل): المؤشر عند بداية النص (cursor + visibleText)
beforeText == 1 ? (cursor + spaces + visibleText) : (visibleText + spaces + cursor);
