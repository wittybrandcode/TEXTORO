// TEXTORO Cursor Blink Opacity Expression v1.1
// وميض المؤشر مع دعم التوقيتات السالبة (time < inPoint)، فصل BLINK_START/END عن Blink In Hold، وحماية Reverse Hold
// ═══════════════════════════════════════════════════════════════════

var showCursor = 1;
try { showCursor = effect("Show Cursor")(1).value; } catch(e) { showCursor = 1; }
var typeBlurVal = 0;
try { typeBlurVal = effect("Type Blur")(1).value; } catch(e) { typeBlurVal = 0; }
if (typeBlurVal > 0) showCursor = 0;

if (showCursor == 0) {
    100;
} else {
    var blinkSpeed = 2;
    try { blinkSpeed = Math.max(0.1, effect("Blink Speed")(1).value); } catch(e) { blinkSpeed = 2; }

    var blinkInHold = 1;
    try { blinkInHold = effect("Blink In Hold")(1).value; } catch(e) { blinkInHold = 1; }

    var auto = 1;
    try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }
    var twProg = 0;
    try { twProg = effect("TW Progress")(1).value; } catch(e) { twProg = 0; }
    var isRev = 0;
    try { isRev = effect("TW Reverse")(1).value; } catch(e) { isRev = 0; }

    // قراءة Markers بمؤشرات منطقية (تدعم inPoint < 0)
    var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;
    var blinkStart = 0, blinkEnd = 0;
    var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;
    var hasBlinkStart = false, hasBlinkEnd = false;
    var m = thisLayer.marker;

    if (m && m.numKeys > 0) {
        for (var i = 1; i <= m.numKeys; i++) {
            var comment = m.key(i).comment;
            var t = m.key(i).time - inPoint;
            if (comment == "IN_START") { inStart = t; hasInStart = true; }
            else if (comment == "IN_END") { inEnd = t; hasInEnd = true; }
            else if (comment == "OUT_START") { outStart = t; hasOutStart = true; }
            else if (comment == "OUT_END") { outEnd = t; hasOutEnd = true; }
            else if (comment == "BLINK_START") { blinkStart = t; hasBlinkStart = true; }
            else if (comment == "BLINK_END") { blinkEnd = t; hasBlinkEnd = true; }
        }
    }

    var currentTime = time - inPoint;
    var effInStart = hasInStart ? inStart : 0;
    var shouldBlink = false;

    if (auto == 0) {
        if ((twProg > 0 && twProg < 100) || (blinkInHold == 1 && ((isRev == 0 && twProg >= 100) || (isRev == 1 && twProg <= 0)))) {
            shouldBlink = true;
        }
    } else {
        var effInEnd = (hasInEnd && inEnd > effInStart) ? inEnd : (effInStart + 2);
        var effOutEnd = hasOutStart ? ((hasOutEnd && outEnd > outStart) ? outEnd : (outStart + 2)) : -1;
        var inHoldPhase = (isRev == 0)
            ? (currentTime >= effInEnd && (!hasOutStart || currentTime < outStart))
            : (currentTime < effInStart || (hasOutStart && currentTime >= effOutEnd));
        var inEmptyPhase = (isRev == 1) && (currentTime >= effInEnd && (!hasOutStart || currentTime < outStart));

        // 1. وميض أثناء الكتابة (IN phase)
        if (currentTime >= effInStart && currentTime < effInEnd) {
            shouldBlink = true;
        }
        // 2. وميض أثناء الحذف (OUT phase)
        if (hasOutStart && currentTime >= outStart && currentTime < effOutEnd) {
            shouldBlink = true;
        }
        // 3. نافذة BLINK_START..BLINK_END الصريحة (فصل وجود الماركرز عن حدود الوقت لمنع تجاوز BLINK_END مع Blink In Hold)
        var hasAnyBlinkMk = (hasBlinkStart || hasBlinkEnd);
        var withinBlinkBounds = (!hasBlinkStart || currentTime >= blinkStart) && (!hasBlinkEnd || currentTime < blinkEnd);
        if (hasAnyBlinkMk) {
            if (withinBlinkBounds) {
                if (inEmptyPhase) {
                    shouldBlink = false;
                } else if (inHoldPhase) {
                    if (blinkInHold == 1) shouldBlink = true;
                } else {
                    var inExplicitPre = (isRev == 0 && currentTime < effInStart && hasBlinkStart && currentTime >= blinkStart);
                    var inExplicitPost = (isRev == 0 && hasOutStart && currentTime >= effOutEnd && hasBlinkEnd && currentTime < blinkEnd);
                    if (inExplicitPre || inExplicitPost) shouldBlink = true;
                }
            }
        } else if (blinkInHold == 1 && inHoldPhase) {
            // 4. وميض في فترة الانتظار الافتراضية عند غياب BLINK_START/BLINK_END
            shouldBlink = true;
        }
    }

    if (!shouldBlink) {
        0;
    } else {
        var halfPeriod = 0.5 / blinkSpeed;
        var phaseIdx = Math.floor(currentTime / halfPeriod);
        (((phaseIdx % 2) + 2) % 2 == 0) ? 100 : 0;
    }
}
