/**
 * TEXTORO - Typewriter Manager Module
 * إدارة تأثير الآلة الكاتبة
 * v1.4.0 - ControllerManager Integration with Smart Fallback
 * 
 * Dependencies: Config.jsx, Utilities.jsx, ControllerManager.jsx, ExpressionLoader.jsx
 * 
 * Changes in v1.4.0:
 * - Smart integration with ControllerManager
 * - Checks if createControllersFromRegistry succeeds, falls back to direct creation if not
 * - Better error logging for debugging
 * 
 * ملاحظة: الدوال المشتركة مثل getOriginalText, setOriginalText, clearOriginalText
 * موجودة في Utilities.jsx (قسم ID System)
 */

// Module load flag for verification
var TYPEWRITERMANAGER_MODULE_LOADED = true;

_debugLog("[TEXTORO] Loading TypewriterManager module...");

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});


// ═══════════════════════════════════════════════════════════════════
// TYPEWRITER PUBLIC API - الواجهة العامة
// ═══════════════════════════════════════════════════════════════════

/**
 * تطبيق تأثير Typewriter على طبقة نصية
 * @param {string} optsJSON - JSON string containing options
 * @returns {string} JSON result
 */
function applyTypewriter(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var textLayer = getSelectedTextLayer(comp);
        if (textLayer && textLayer.locked) return error("Selected text layer is locked");
        
        var createdNewLayer = false;
        if (!textLayer) {
            // إنشاء طبقة نص جديدة وفرض خصائص TEXTORO كاملة عليها (إلغاء بقايا AE اللزجة)
            app.beginUndoGroup("TEXTORO - Create");
            undoStarted = true;
            var txt = _getDefaultText(opts);
            textLayer = comp.layers.addText(txt);
            textLayer.name = "TEXTORO";
            textLayer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width/2, comp.height/2]);
            createdNewLayer = true;
            var newDir = (opts.direction === "rtl" || opts.direction === "ltr")
                ? opts.direction
                : ((typeof isArabicText === "function" && isArabicText(txt)) ? "rtl" : "ltr");
            opts.direction = newDir;
            var enforceNewColor = (opts.applyTextColor !== false);
            if (enforceNewColor) {
                opts.applyTextColor = true;
                if (!opts.textColor) opts.textColor = "#ffffff";
            }
            var defNewFs = (CONFIG && CONFIG.DEFAULTS && CONFIG.DEFAULTS.FONT_SIZE > 0) ? CONFIG.DEFAULTS.FONT_SIZE : 64;
            var newFontSize = (opts.fontSize !== undefined && opts.fontSize !== null && Number(opts.fontSize) > 0) ? Number(opts.fontSize) : defNewFs;
            if (opts.fontSize === undefined || opts.fontSize === null) opts.fontSize = newFontSize;
            if (typeof enforceTextDocumentProperties === "function") {
                enforceTextDocumentProperties(textLayer, {
                    isNewLayer: true,
                    direction: newDir,
                    enforceJustification: true,
                    fontSize: newFontSize,
                    applyTextColor: enforceNewColor,
                    textColor: opts.textColor || "#ffffff"
                });
            }
        } else {
            app.beginUndoGroup("TEXTORO - Typewriter");
            undoStarted = true;
            // إزالة التأثير القديم أولاً حتى لا يستعيد النص القديم فوق opts.customText عند Live Text == 0
            _removeTypewriter(textLayer);
            // إذا أدخل المستخدم نص مخصص، استخدمه بعد التنظيف بأمان عبر نقطة الفرض الموحدة
            if (_hasCustomText(opts)) {
                if (typeof enforceTextDocumentProperties === "function") {
                    enforceTextDocumentProperties(textLayer, {
                        text: String(opts.customText),
                        direction: (opts.direction === "rtl" || opts.direction === "ltr") ? opts.direction : undefined,
                        enforceJustification: (opts.direction === "rtl" || opts.direction === "ltr")
                    });
                } else {
                    var textProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
                    var doc = textProp.valueAtTime(comp.time, true);
                    doc.text = String(opts.customText);
                    if (typeof setTextDocumentSafe === "function") setTextDocumentSafe(textProp, doc, comp.time);
                    else if (textProp.numKeys > 0) textProp.setValueAtTime(comp.time, doc);
                    else textProp.setValue(doc);
                }
            }
        }
        
        // تطبيق التأثير الجديد
        _applyTypewriter(textLayer, opts);
        if (typeof hasBox === "function" && hasBox(textLayer, comp) && typeof _updateBoxLockValues === "function") {
            try { _updateBoxLockValues(textLayer); } catch(_eUpBox) {}
        }
        
        app.endUndoGroup();
        undoStarted = false;
        return success("Done!");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * إزالة تأثير Typewriter
 * @returns {string} JSON result
 */
function removeTypewriter() {
    var undoStarted = false;
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var textLayer = getSelectedTextLayer(comp);
        if (!textLayer) return error("Select a text layer");
        if (textLayer.locked) return error("Selected text layer is locked");
        
        app.beginUndoGroup("TEXTORO - Remove");
        undoStarted = true;
        _removeTypewriter(textLayer);
        app.endUndoGroup();
        undoStarted = false;
        
        return success("Removed successfully");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * جلب النص من الطبقة المحددة
 * @returns {string} JSON result with text
 */
function getLayerText() {
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var textLayer = getSelectedTextLayer(comp);
        if (!textLayer) return error("Select a text layer");
        
        var textProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
        var fxTW = textLayer.property("ADBE Effect Parade");
        var liveCtrl = (fxTW && typeof findEffectControl === "function") ? findEffectControl(fxTW, "Live Text") : null;
        var isLiveRead = liveCtrl ? (liveCtrl.property(1).value == 1) : false;

        // 0. Live Text: قراءة النص الحر المباشر قبل تطبيق التعبير حتى تظهر تعديلات التايملاين فوراً (بما فيها النص الفارغ "")
        if (isLiveRead && textProp) {
            try {
                var livePreDoc = (typeof readPreExpressionTextDoc === "function")
                    ? readPreExpressionTextDoc(textProp, comp.time)
                    : textProp.valueAtTime(comp.time, true);
                if (livePreDoc && livePreDoc.text !== undefined && livePreDoc.text !== null) {
                    return success("Success", String(livePreDoc.text));
                }
            } catch(_eLivePre) {}
        }

        // 1. الأولوية الأولى: جلب النص الأصلي من Layer Comment
        var textFromComment = (typeof getOriginalText === "function") ? getOriginalText(textLayer) : null;
        if (textFromComment && textFromComment.length > 0) {
            return success("Success", textFromComment);
        }
        
        // 2. الأولوية الثانية: جلب النص الأصلي من Marker القديم (TW_TEXT:)
        var markers = textLayer.property("ADBE Marker");
        var textFromMarker = (typeof getTextFromMarker === "function") ? getTextFromMarker(markers) : null;
        if (textFromMarker && textFromMarker.length > 0) {
            return success("Success", textFromMarker);
        }
        
        // 3. Fallback: جلب النص قبل التعبير عبر readPreExpressionTextDoc
        var fallbackDoc = (typeof readPreExpressionTextDoc === "function") ? readPreExpressionTextDoc(textProp, comp.time) : (textProp ? textProp.value : null);
        var currentText = (fallbackDoc && fallbackDoc.text !== undefined) ? String(fallbackDoc.text) : "";
        var cleanText = (typeof txStripCursor === "function") ? txStripCursor(currentText) : currentText;
        return success("Success", cleanText);
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * تحديث النص في الطبقة المحددة
 * @param {string} optsJSON - {text: string}
 * @returns {string} JSON result
 */
function updateLayerText(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        if (opts.text === undefined || opts.text === null) return error("Missing text parameter");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var textLayer = getSelectedTextLayer(comp);
        if (!textLayer) return error("Select a text layer");
        if (textLayer.locked) return error("Selected text layer is locked");
        
        app.beginUndoGroup("TEXTORO - Update Text");
        undoStarted = true;
        
        var hasTW = hasTypewriter(textLayer);
        
        var currentDirBefore = (typeof getLayerTextDirection === "function") ? getLayerTextDirection(textLayer) : "ltr";
        var resolvedUpdDir = (opts.direction === "rtl" || opts.direction === "ltr")
            ? opts.direction
            : ((typeof detectDominantDirection === "function")
                ? detectDominantDirection(String(opts.text))
                : ((typeof isArabicText === "function" && isArabicText(String(opts.text))) ? "rtl" : undefined));
        var shouldEnforceUpdJust = (opts.enforceJustification === true)
            || (resolvedUpdDir !== undefined && resolvedUpdDir !== currentDirBefore);

        if (hasTW) {
            // تحديث Layer Comment (للتخزين)
            setOriginalText(textLayer, opts.text);

            // تحديث Marker (للـ Expression)
            _updateTextMarker(textLayer.property("ADBE Marker"), opts.text, textLayer);

            // N-04: وضع Live Text - نحدّث نص الطبقة نفسه ونفرض الاتجاه ومحرك التشكيل دون تخريب المحاذاة الوسطى
            try {
                var fxForLive = textLayer.property("ADBE Effect Parade");
                var liveCtl = (typeof findEffectControl === "function")
                    ? findEffectControl(fxForLive, "Live Text") : null;
                if (liveCtl && liveCtl.property(1).value === 1) {
                    if (typeof enforceTextDocumentProperties === "function") {
                        enforceTextDocumentProperties(textLayer, {
                            text: String(opts.text),
                            direction: resolvedUpdDir,
                            enforceJustification: shouldEnforceUpdJust
                        });
                    } else {
                        var tpDoc = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
                        var docVal = (typeof readPreExpressionTextDoc === "function") ? readPreExpressionTextDoc(tpDoc, comp.time) : tpDoc.value;
                        docVal.text = String(opts.text);
                        if (typeof setTextDocumentSafe === "function") setTextDocumentSafe(tpDoc, docVal, comp.time);
                        else if (tpDoc.numKeys > 0) tpDoc.setValueAtTime(comp.time, docVal);
                        else tpDoc.setValue(docVal);
                    }
                } else if (resolvedUpdDir !== undefined && typeof enforceTextDocumentProperties === "function") {
                    enforceTextDocumentProperties(textLayer, {
                        direction: resolvedUpdDir,
                        enforceJustification: shouldEnforceUpdJust
                    });
                }
                if (resolvedUpdDir !== undefined) {
                    var rtlCtl = (typeof findEffectControl === "function") ? findEffectControl(fxForLive, "Box RTL") : null;
                    if (rtlCtl) rtlCtl.property(1).setValue(resolvedUpdDir === "rtl" ? 1 : 0);
                }
            } catch (_liveErr) {
                _debugLog("[TEXTORO] updateLayerText live-sync skipped: " + _liveErr.toString());
            }
        } else {
            // تحديث النص مباشرة وفرض الاتجاه دون تدمير المحاذاة الوسطى/اليمنى إن لم يتغير الاتجاه
            if (typeof enforceTextDocumentProperties === "function") {
                enforceTextDocumentProperties(textLayer, {
                    text: String(opts.text),
                    direction: resolvedUpdDir,
                    enforceJustification: shouldEnforceUpdJust
                });
            } else {
                var textProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
                var doc = textProp.value;
                doc.text = opts.text;
                if (typeof setTextDocumentSafe === "function") setTextDocumentSafe(textProp, doc, comp.time);
                else if (textProp.numKeys > 0) textProp.setValueAtTime(comp.time, doc);
                else textProp.setValue(doc);
            }
        }
        
        // تحديث قيم Lock للصندوق (إن وجد)
        _updateBoxLockValues(textLayer);
        
        app.endUndoGroup();
        undoStarted = false;
        return success("Text updated successfully");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * التحقق من وجود Typewriter على الطبقة
 * @param {Layer} layer - الطبقة
 * @returns {boolean}
 */
/**
 * تحديث خصائص المؤشر مباشرة في الطبقة المحددة دون إعادة إنشاء التأثير بالكامل
 * @param {string} optsJSON - خيارات المؤشر
 * @returns {string} JSON result
 */
function updateTypewriterCursor(optsJSON) {
    var undoStarted = false;
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var textLayer = getSelectedTextLayer(comp);
        if (!textLayer) return error("Select a text layer");
        if (textLayer.locked) return error("Selected text layer is locked");
        if (!hasTypewriter(textLayer)) return error("Layer does not contain Typewriter");
        
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var fx = textLayer.property("ADBE Effect Parade");
        if (!fx) return error("No effect parade");
        
        app.beginUndoGroup("TEXTORO - Update Cursor");
        undoStarted = true;
        
        // تحديث سلايدر نوع المؤشر
        var cursorTypeSlider = fx.property("Cursor Type");
        if (cursorTypeSlider && opts.type !== undefined) {
            var parsedType = parseInt(opts.type, 10);
            if (isNaN(parsedType)) parsedType = 0;
            cursorTypeSlider.property(1).setValue(parsedType);
        }
        
        // تحديث لون المؤشر
        var cursorColorProp = fx.property("Cursor Color");
        if (cursorColorProp && opts.color) {
            try {
                if (typeof hexToRgb === "function") {
                    cursorColorProp.property(1).setValue(hexToRgb(opts.color));
                }
            } catch(_eColor) {}
        }
        
        // تحديث رمز المؤشر المخصص في الـ Markers
        if ((opts.type === -1 || parseInt(opts.type, 10) === -1) && opts.custom !== undefined) {
            var markers = textLayer.property("ADBE Marker");
            if (markers) {
                var found = false;
                for (var i = 1; i <= markers.numKeys; i++) {
                    var mVal = markers.keyValue(i);
                    if (mVal.comment && mVal.comment.indexOf("CURSOR_CHAR:") === 0) {
                        mVal.comment = "CURSOR_CHAR:" + opts.custom;
                        markers.setValueAtKey(i, mVal);
                        found = true;
                        break;
                    }
                }
                if (!found && opts.custom !== "") {
                    var newMarker = new MarkerValue("CURSOR_CHAR:" + opts.custom);
                    newMarker.label = 9;
                    var curMetaT = Math.min(-11.0, ((textLayer.inPoint !== undefined) ? textLayer.inPoint : 0) - 11.0);
                    if (typeof txSetMarkerSafe === "function") txSetMarkerSafe(markers, curMetaT, newMarker, textLayer);
                    else markers.setValueAtTime(curMetaT, newMarker);
                }
            }
        }
        
        app.endUndoGroup();
        undoStarted = false;
        return success("Cursor updated successfully");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

function hasTypewriter(layer) {
    if (!layer) return false;
    
    // النظام الجديد: التحقق من اسم الطبقة
    var status = getLayerStatus(layer);
    if (status.hasTypewriter) return true;
    
    // التوافق مع الطبقات القديمة: التحقق من Marker
    var markers = layer.property("ADBE Marker");
    return getTextFromMarker(markers) !== null;
}

// ═══════════════════════════════════════════════════════════════════
// TYPEWRITER INTERNAL - الدوال الداخلية
// ═══════════════════════════════════════════════════════════════════

/**
 * تطبيق Typewriter داخلياً
 */
function _applyTypewriter(textLayer, opts) {
    if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _applyTypewriter called");
    
    var fx = textLayer.property("ADBE Effect Parade");
    var textProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
    var markers = textLayer.property("ADBE Marker");
    var animators = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");
    
    // الحصول على النص الأصلي (Pre-Expression دائماً)
    var rawPreDoc = (typeof readPreExpressionTextDoc === "function")
        ? readPreExpressionTextDoc(textProp, textLayer.containingComp ? textLayer.containingComp.time : 0)
        : textProp.value;
    var originalText = rawPreDoc ? String(rawPreDoc.text || "") : "";
    
    // تخزين النص في Layer Comment
    setOriginalText(textLayer, originalText);
    
    // تحديث اسم الطبقة مع flag T
    updateLayerFlags(textLayer, true, false);
    
    // استخراج الخيارات
    var typeBlur = _numOrDefault(opts.typeBlur, 0);
    var cursorOpts = _extractCursorOptions(opts);
    if (typeBlur > 0) {
        cursorOpts.show = false; // تعطيل المؤشر تماماً عند تفعيل الـ Blur لعدم التوافق البصري
    }
    var timing = _extractTiming(opts, cursorOpts.show);
    var explicitDir = (opts.direction === "rtl" || opts.direction === "ltr")
        ? opts.direction
        : ((opts.boxRTL !== undefined && opts.boxRTL !== null) ? (opts.boxRTL ? "rtl" : "ltr") : null);
    var isRTL = (explicitDir !== null)
        ? (explicitDir === "rtl")
        : ((typeof detectDominantDirection === "function")
            ? (detectDominantDirection(originalText) === "rtl")
            : (typeof isArabicText === "function" && isArabicText(originalText)));

    // فرض اتجاه الفقرة ومحرك التشكيل والمحاذاة والخط الاختياري على TextDocument لضمان عدم تغلّب افتراضيات AE
    var explicitFontSize = _numOrDefault(opts.fontSize, 0);
    var mergedTypo = (opts.applyTypography === true && opts.typography) ? opts.typography : null;
    if (explicitFontSize > 0) {
        if (!mergedTypo) mergedTypo = { fontSize: explicitFontSize };
        else if (!mergedTypo.fontSize) mergedTypo.fontSize = explicitFontSize;
    }
    var shouldEnforceJust = (opts.preserveJustification === true) ? false : (explicitDir !== null || isRTL);
    if (typeof enforceTextDocumentProperties === "function") {
        enforceTextDocumentProperties(textLayer, {
            direction: isRTL ? "rtl" : "ltr",
            enforceJustification: shouldEnforceJust,
            applyTypography: (opts.applyTypography === true || explicitFontSize > 0),
            typography: mergedTypo
        });
    }
    
    // تهيئة متحكم Font Size بـ 0 (= وراثة تلقائية من الطبقة للحفاظ على الأنماط المختلطة ولوحة Character)
    // إلا إذا مرّر المستخدم أو البريست حجماً صريحاً > 0
    var resolvedFontSize = (explicitFontSize > 0) ? explicitFontSize : 0;
    if (resolvedFontSize <= 0 && opts.applyTypography === true && mergedTypo && mergedTypo.fontSize > 0) {
        resolvedFontSize = Math.round(mergedTypo.fontSize);
    }

    // ─────────────────────────────────────────────────────────────
    // Effect Controls - استخدام ControllerManager مع Fallback ذكي
    // ─────────────────────────────────────────────────────────────
    if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Creating typewriter controllers...");
    
    var resolvedTwProgress = _numOrDefault(opts.twProgress, 0);
    var resolvedTwAuto = (opts.twAuto !== undefined && opts.twAuto !== null) ? !!opts.twAuto : true;

    // تحضير القيم للـ Controllers
    var controllerValues = {
        "TW Progress": resolvedTwProgress,
        "TW Auto": resolvedTwAuto,
        "TW Reverse": opts.reverse || false,
        "Word Mode": opts.wordMode || false,
        "Random Speed": _numOrDefault(opts.randomSpeed, 0),
        "Font Size": resolvedFontSize,
        "Type Blur": typeBlur,
        "Blur Out": (opts.blurOut !== false),
        "Show Cursor": (typeBlur > 0) ? false : cursorOpts.show,
        "Cursor Before Text": cursorOpts.before,
        "Cursor Type": cursorOpts.type,
        "Cursor Color": cursorOpts.color,
        "Cursor Spacing": cursorOpts.spacing,
        "Blink Speed": cursorOpts.blinkSpeed,
        "Blink In Hold": cursorOpts.blinkInHold,
        "Box RTL": isRTL,
        "Live Text": (opts.liveText !== false), // N-04: مفعل افتراضياً
        "Easing Type": _numOrDefault(opts.easingType, 1),
        "Easing Strength": _numOrDefault(opts.easingStrength, 100)
    };
    
    // محاولة استخدام ControllerManager
    var useControllerManager = false;
    if (typeof createControllersFromRegistry === "function") {
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Attempting ControllerManager for typewriter...");
        useControllerManager = createControllersFromRegistry(textLayer, "typewriter", controllerValues);
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] ControllerManager result: " + useControllerManager);
    }
    
    // Fallback إذا فشل ControllerManager
    if (!useControllerManager) {
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Using direct controller creation (fallback)");
        addSlider(fx, "TW Progress", resolvedTwProgress);
        addCheckbox(fx, "TW Auto", resolvedTwAuto);
        addCheckbox(fx, "TW Reverse", opts.reverse || false);
        addCheckbox(fx, "Word Mode", opts.wordMode || false);
        addSlider(fx, "Random Speed", _numOrDefault(opts.randomSpeed, 0));
        addSlider(fx, "Font Size", resolvedFontSize);
        addSlider(fx, "Type Blur", typeBlur);
        addCheckbox(fx, "Blur Out", opts.blurOut !== false);
        addCheckbox(fx, "Show Cursor", (typeBlur > 0) ? false : cursorOpts.show);
        addCheckbox(fx, "Cursor Before Text", cursorOpts.before);
        addSlider(fx, "Cursor Type", cursorOpts.type);
        addColor(fx, "Cursor Color", cursorOpts.color);
        addSlider(fx, "Cursor Spacing", cursorOpts.spacing);
        addSlider(fx, "Blink Speed", cursorOpts.blinkSpeed);
        addCheckbox(fx, "Blink In Hold", cursorOpts.blinkInHold);
        addCheckbox(fx, "Box RTL", isRTL);
        addCheckbox(fx, "Live Text", opts.liveText !== false); // N-04
        addSlider(fx, "Easing Type", _numOrDefault(opts.easingType, 1));
        addSlider(fx, "Easing Strength", _numOrDefault(opts.easingStrength, 100));
    }

    if (opts.tracking !== undefined && opts.tracking !== null && !isNaN(Number(opts.tracking))) {
        addSlider(fx, "Tracking", Number(opts.tracking));
    }
    if (opts.lineSpacing !== undefined && opts.lineSpacing !== null && Number(opts.lineSpacing) > 0) {
        addSlider(fx, "Line Spacing", Number(opts.lineSpacing));
    }
    
    if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Typewriter controllers created successfully");
    
    // ─────────────────────────────────────────────────────────────
    // Markers
    // ─────────────────────────────────────────────────────────────
    _createTypewriterMarkers(textLayer, markers, originalText, timing, cursorOpts);
    
    // ─────────────────────────────────────────────────────────────
    // sourceText Expression
    // ─────────────────────────────────────────────────────────────
    textProp.expression = buildSourceTextExpr();
    
    // ─────────────────────────────────────────────────────────────
    // Animators (Cursor Blink & Type Blur) - إعادة جلب المراجع بعد إضافة الـ Controllers
    // ─────────────────────────────────────────────────────────────
    // Animators (Cursor Blink & Type Blur) - إنشاء دائم في حالة خاملة لدعم التبديل الحي والـ MOGRT
    fx = textLayer.property("ADBE Effect Parade");
    animators = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");
    removeAnimatorsByName(animators, ["Cursor Blink", "Type Blur"]);
    _createCursorAnimator(animators, cursorOpts);
    _createTypeBlurAnimator(animators, typeBlur);
    
    // ─────────────────────────────────────────────────────────────
    // Text Color (إذا كان مفعلاً)
    // ─────────────────────────────────────────────────────────────
    if (opts.applyTextColor) {
        _applyTextColorAnimator(textLayer, animators, fx, opts.textColor);
    }
}

/**
 * إزالة Typewriter داخلياً
 */
function _removeTypewriter(textLayer) {
    var textProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
    var fx = textLayer.property("ADBE Effect Parade");
    var animators = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");
    var markers = textLayer.property("ADBE Marker");
    
    // فحص وضع Live Text قبل إزالة الكنترولات حتى لا نفقد تعديلات النص الحي للمستخدم
    var isLiveMode = false;
    try {
        var liveCtrl = findEffectControl(fx, "Live Text");
        if (liveCtrl && liveCtrl.property(1).value == 1) {
            isLiveMode = true;
        }
    } catch(_eLive) {}
    
    // استرجاع النص الأصلي للطبقات المجمدة فقط (Live Text == 0)
    var originalText = null;
    if (!isLiveMode) {
        originalText = getOriginalText(textLayer);
        if (!originalText) {
            originalText = getTextFromMarker(markers);
        }
    }
    
    // إزالة Expression دائماً حتى لو كان معطّلاً مؤقتاً لمنع تراكم التعابير
    try {
        textProp.expression = "";
        textProp.expressionEnabled = false;
    } catch(_eRmExpr) {}
    
    // استعادة النص الأصلي فقط إذا لم يكن النص حياً (مع حماية Keyframed Source Text)
    if (!isLiveMode && originalText) {
        var restoreTime = 0;
        try { restoreTime = textLayer.containingComp ? textLayer.containingComp.time : textLayer.inPoint; } catch(_eRT) {}
        var doc = textProp.valueAtTime(restoreTime, true);
        doc.text = originalText;
        if (typeof setTextDocumentSafe === "function") setTextDocumentSafe(textProp, doc, restoreTime);
        else if (textProp.numKeys > 0) textProp.setValueAtTime(restoreTime, doc);
        else textProp.setValue(doc);
    }
    
    var keepBoxShared = false;
    try {
        if (textLayer.containingComp && typeof hasBox === "function") {
            keepBoxShared = hasBox(textLayer, textLayer.containingComp);
        }
    } catch(_eKB) {}
    var sharedExclude = keepBoxShared ? ["Box RTL", "Text Color"] : null;

    // ═══════════════════════════════════════════════════════════════
    // إزالة Controllers - استخدام ControllerManager مع Fallback
    // ═══════════════════════════════════════════════════════════════
    var removed = false;
    if (typeof removeControllersFromRegistry === "function") {
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Attempting ControllerManager to remove typewriter controllers...");
        removed = removeControllersFromRegistry(textLayer, "typewriter", sharedExclude);
    }
    
    // Fallback: إزالة مباشرة
    if (!removed) {
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Using direct controller removal (fallback)");
        var controls = [
            "TW Progress", "TW Auto", "TW Reverse", "Random Speed", "Font Size", "Tracking", "Line Spacing",
            "Show Cursor", "Cursor Before Text", "Cursor Type", "Cursor Color", "Cursor Spacing",
            "Blink Speed", "Blink In Hold", "Easing Type", "Easing Strength", "Word Mode", "Live Text", "Type Blur", "Blur Out"
        ];
        if (!keepBoxShared) {
            controls.push("Box RTL");
            controls.push("Text Color");
        }
        removeEffectControls(fx, controls);
    }

    // إزالة أي Proxy Dropdown متبقٍ من تصدير MOGRT قديم
    try { removeEffectControls(fx, ["Cursor Style Menu", "Type Easing Menu"]); } catch(_eRMT) {}
    
    // إزالة Animators (الإبقاء على Color Control عند وجود صندوق)
    removeAnimatorsByName(animators, keepBoxShared ? ["Cursor Blink", "Type Blur"] : ["Cursor Blink", "Color Control", "Type Blur"]);
    
    // إزالة Markers بأمان (مع حماية IN/OUT إذا كان Motion متزامناً معها)
    if (typeof txRemoveMarkersSafe === "function") {
        txRemoveMarkersSafe(textLayer, "text");
    } else {
        removeMarkers(markers, ["IN_START", "IN_END", "OUT_START", "OUT_END", "BLINK_START", "BLINK_END", "TW_TEXT:", "CURSOR_CHAR:"]);
    }
    
    // مسح النص من Layer Comment
    clearOriginalText(textLayer);
    
    // إزالة flag T من اسم الطبقة
    removeLayerFlag(textLayer, "T");
}

// ═══════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS - دوال مساعدة
// ═══════════════════════════════════════════════════════════════════

function _hasCustomText(opts) {
    return (opts.customText != null && opts.customText != undefined && String(opts.customText).length > 0);
}

function _getDefaultText(opts) {
    if (_hasCustomText(opts)) {
        return String(opts.customText);
    }
    var cfg = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : ((typeof CONFIG !== "undefined" && CONFIG) ? CONFIG : null);
    var rtlDefault = (cfg && cfg.TEXT && cfg.TEXT.RTL) ? cfg.TEXT.RTL : "\u0623\u0637\u0644\u0642 \u0627\u0644\u0646\u0635 \u0623\u0637\u0644\u0642 \u0627\u0644\u062B\u0648\u0631";
    var ltrDefault = (cfg && cfg.TEXT && cfg.TEXT.LTR) ? cfg.TEXT.LTR : "Unleash the Text";
    return (opts.direction == "rtl") ? rtlDefault : ltrDefault;
}

function _extractTiming(opts, hasCursor) {
    if (typeof txNormalizeTiming === "function") {
        return txNormalizeTiming(opts, hasCursor);
    }
    var inStart = _toNumberOrDefault(opts.inStart, 2);
    var inEnd = _toNumberOrDefault(opts.inEnd, 3);
    var outStart = _toNumberOrDefault(opts.outStart, -1);
    var outEnd = _toNumberOrDefault(opts.outEnd, -1);
    var blinkStart = _toNumberOrDefault(opts.blinkStart, 1);
    var blinkEnd = _toNumberOrDefault(opts.blinkEnd, 10);
    var noOut = (opts.noOut === true);
    var includeBlink = (hasCursor !== false);
    var GAP = 0.04;

    blinkStart = Math.max(blinkStart, 0);
    inStart   = includeBlink ? Math.max(inStart, blinkStart + GAP) : Math.max(inStart, 0);
    inEnd     = Math.max(inEnd,     inStart   + GAP);

    if (!noOut && outStart >= 0) {
        outStart  = Math.max(outStart, inEnd   + GAP);
        outEnd    = Math.max(outEnd,   outStart + GAP);
        blinkEnd  = Math.max(blinkEnd, outEnd  + GAP);
    } else {
        blinkEnd  = Math.max(blinkEnd, inEnd   + GAP);
    }

    return {
        inStart: inStart,
        inEnd: inEnd,
        outStart: outStart,
        outEnd: outEnd,
        blinkStart: blinkStart,
        blinkEnd: blinkEnd,
        noOut: noOut
    };
}

function _numOrDefault(val, fallback) {
    if (val === "" || val === null || val === undefined || typeof val === "boolean") {
        return fallback;
    }
    var n = Number(val);
    return isNaN(n) ? fallback : n;
}

function _toNumberOrDefault(value, defaultValue) {
    if (value === null || value === undefined || value === "") return defaultValue;
    var n = parseFloat(value);
    return isNaN(n) ? defaultValue : n;
}

function _extractCursorOptions(opts) {
    return {
        show: (opts.showCursor !== false),
        before: (opts.cursorBefore === true),
        type: parseInt(opts.cursorType, 10) || 0,
        custom: (opts.customCursor || ""),
        color: (opts.cursorColor || "#ffffff"),
        spacing: _toNumberOrDefault(opts.cursorSpacing, 0),
        blinkSpeed: _toNumberOrDefault(opts.blinkSpeed, 2),
        blinkInHold: (opts.blinkInHold !== false)
    };
}

function _createTypewriterMarkers(textLayer, markers, originalText, timing, cursorOpts) {
    if (!markers && textLayer) markers = textLayer.property("ADBE Marker");
    if (!markers) return;
    var MARKER_COLORS = { TEXT: 16, CURSOR: 9, IN: 3, OUT: 1, BLINK: 9 };
    var inPoint = (textLayer && textLayer.inPoint !== undefined) ? textLayer.inPoint : 0;
    
    var metaBaseT = Math.min(-10, inPoint - 10);
    // TW_TEXT marker (في زمن سالب معزول لمنع التصادم مع BLINK_START / IN_START عند 0)
    var twTextMarker = new MarkerValue("TW_TEXT:" + originalText);
    twTextMarker.label = MARKER_COLORS.TEXT;
    if (typeof txSetMarkerSafe === "function") txSetMarkerSafe(markers, metaBaseT, twTextMarker, textLayer);
    else markers.setValueAtTime(metaBaseT, twTextMarker);
    
    // Custom cursor marker (يحفظ الرمز المخصص حتى لو كان المؤشر مخفياً مبدئياً بسبب Type Blur)
    if (cursorOpts && cursorOpts.type === -1 && cursorOpts.custom !== "") {
        var cursorMarker = new MarkerValue("CURSOR_CHAR:" + cursorOpts.custom);
        cursorMarker.label = MARKER_COLORS.CURSOR;
        if (typeof txSetMarkerSafe === "function") txSetMarkerSafe(markers, metaBaseT - 1.0, cursorMarker, textLayer);
        else markers.setValueAtTime(metaBaseT - 1.0, cursorMarker);
    }

    if (typeof txWriteLayerMarkers === "function") {
        txWriteLayerMarkers(textLayer, {
            timing: timing,
            prefix: "",
            includeBlink: !!(cursorOpts && cursorOpts.show),
            clearBlink: !(cursorOpts && cursorOpts.show)
        });
        return;
    }

    if (cursorOpts && cursorOpts.show) {
        var blinkStartMarker = new MarkerValue("BLINK_START");
        blinkStartMarker.label = MARKER_COLORS.BLINK;
        markers.setValueAtTime(inPoint + timing.blinkStart, blinkStartMarker);
    }
    var inStartMarker = new MarkerValue("IN_START");
    inStartMarker.label = MARKER_COLORS.IN;
    markers.setValueAtTime(inPoint + timing.inStart, inStartMarker);
    var inEndMarker = new MarkerValue("IN_END");
    inEndMarker.label = MARKER_COLORS.IN;
    markers.setValueAtTime(inPoint + timing.inEnd, inEndMarker);
    if (!timing.noOut && timing.outStart >= 0 && timing.outEnd >= 0) {
        var outStartMarker = new MarkerValue("OUT_START");
        outStartMarker.label = MARKER_COLORS.OUT;
        markers.setValueAtTime(inPoint + timing.outStart, outStartMarker);
        var outEndMarker = new MarkerValue("OUT_END");
        outEndMarker.label = MARKER_COLORS.OUT;
        markers.setValueAtTime(inPoint + timing.outEnd, outEndMarker);
    }
    if (cursorOpts && cursorOpts.show) {
        var blinkEndMarker = new MarkerValue("BLINK_END");
        blinkEndMarker.label = MARKER_COLORS.BLINK;
        markers.setValueAtTime(inPoint + timing.blinkEnd, blinkEndMarker);
    }
}

function _createCursorAnimator(animators, cursorOpts) {
    var cursorAnim = animators.addProperty("ADBE Text Animator");
    cursorAnim.name = "Cursor Blink";
    
    var cursorSel = cursorAnim.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    cursorSel.property("ADBE Text Percent Start").expression = buildCursorRangeExpr();
    cursorSel.property("ADBE Text Percent End").expression = buildCursorRangeEndExpr();
    
    try {
        var advanced = cursorSel.property("ADBE Text Range Advanced");
        if (advanced) {
            try {
                var smoothProp = advanced.property("ADBE Text Selector Smoothness");
                if (smoothProp) smoothProp.setValue(0);
            } catch(_eSm) {}
            if (advanced.property("ADBE Text Selector Max Amount")) {
                advanced.property("ADBE Text Selector Max Amount").expression = 
                    'var show = 1; try { show = effect("Show Cursor")(1).value; } catch(e) { show = 1; }; var tb = 0; try { tb = effect("Type Blur")(1).value; } catch(e) { tb = 0; }; (show == 1 && tb <= 0) ? 100 : 0;';
            }
        }
    } catch(e) {}
    
    var animProps = cursorAnim.property("ADBE Text Animator Properties");
    
    // Opacity - الوميض
    var cursorOpacity = animProps.addProperty("ADBE Text Opacity");
    cursorOpacity.expression = buildCursorBlinkExpr();
    
    // Fill Color - لون المؤشر (ضبط قيمة ثابتة أولية لمنع وميض اللون الأحمر الافتراضي في AE)
    var cursorFillColor = animProps.addProperty("ADBE Text Fill Color");
    try {
        var cRgb = (cursorOpts && cursorOpts.color && typeof _normalizeColorToRgb01 === "function")
            ? _normalizeColorToRgb01(cursorOpts.color) : [1, 1, 1];
        if (!cRgb) cRgb = [1, 1, 1];
        cursorFillColor.setValue([cRgb[0], cRgb[1], cRgb[2], 1]);
    } catch(_eCFC) {
        try { cursorFillColor.setValue([1, 1, 1]); } catch(_eCFC2) {}
    }
    cursorFillColor.expression = 'effect("Cursor Color")(1)';
}

function _createTypeBlurAnimator(animators, blurAmount) {
    var blurAnim = animators.addProperty("ADBE Text Animator");
    blurAnim.name = "Type Blur";
    
    var blurSel = blurAnim.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    if (typeof buildBlurRangeExpr === "function") {
        blurSel.property("ADBE Text Percent Start").expression = buildBlurRangeExpr();
    }
    if (typeof buildBlurRangeEndExpr === "function") {
        blurSel.property("ADBE Text Percent End").expression = buildBlurRangeEndExpr();
    }
    
    try {
        var advanced = blurSel.property("ADBE Text Range Advanced");
        if (advanced) {
            if (advanced.property("ADBE Text Range Shape")) {
                advanced.property("ADBE Text Range Shape").setValue(2); // Ramp Up (enum 2) — blurs active leading characters
            }
            if (advanced.property("ADBE Text Selector Max Amount")) {
                advanced.property("ADBE Text Selector Max Amount").expression = (typeof buildBlurRangeAmountExpr === "function")
                    ? buildBlurRangeAmountExpr()
                    : 'var b = 0; try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }; if (b <= 0) { 0; } else { var auto = 1; try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }; var blurOut = 1; try { blurOut = effect("Blur Out")(1).value; } catch(eBO) { blurOut = 1; }; if (auto == 1) { var inStart = -1, inEnd = -1, outStart = -1, outEnd = -1; var m = thisLayer.marker; if (m && m.numKeys > 0) { for (var i = 1; i <= m.numKeys; i++) { var c = m.key(i).comment; var mt = m.key(i).time - inPoint; if (c == "IN_START") inStart = mt; else if (c == "IN_END") inEnd = mt; else if (c == "OUT_START") outStart = mt; else if (c == "OUT_END") outEnd = mt; } }; if (inStart < 0 && inEnd > 0) inStart = 0; var curT = time - inPoint; var inAct = (inStart >= 0 && inEnd > inStart && curT >= inStart && curT < inEnd); var outAct = (blurOut == 1 && outStart >= 0 && curT >= outStart && (outEnd <= outStart ? curT < outStart + 2 : curT < outEnd)); (inAct || outAct) ? 100 : 0; } else { var p = 0; try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }; (p > 0 && p < 100) ? 100 : 0; } };';
            }
        }
    } catch (_advErr) {}
    
    var animProps = blurAnim.property("ADBE Text Animator Properties");
    var blurProp = animProps.addProperty("ADBE Text Blur");
    if (typeof buildBlurAmountExpr === "function") {
        blurProp.expression = buildBlurAmountExpr();
    } else {
        blurProp.expression = 'var b = 0; try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }; [b, b];';
    }
}

function _applyTextColorAnimator(textLayer, animators, fx, textColor) {
    syncTextColorAnimator(textLayer, animators, fx, textColor);
}

function _updateTextMarker(markers, newText, textLayer) {
    if (!markers) return;
    // إزالة كل TW_TEXT: القديمة بدون التوقف عند الأول
    for (var m = markers.numKeys; m >= 1; m--) {
        var comment = markers.keyValue(m).comment;
        if (comment && comment.indexOf("TW_TEXT:") === 0) {
            markers.removeKey(m);
        }
    }
    var inPt = (textLayer && textLayer.inPoint !== undefined) ? textLayer.inPoint : 0;
    var metaT = Math.min(-10, inPt - 10);
    var mVal = new MarkerValue("TW_TEXT:" + newText);
    mVal.label = 16;
    if (typeof txSetMarkerSafe === "function") {
        txSetMarkerSafe(markers, metaT, mVal, textLayer);
    } else {
        markers.setValueAtTime(metaT, mVal);
    }
}

function _updateBoxLockValues(textLayer) {
    var fx = textLayer.property("ADBE Effect Parade");
    
    var lockedRight = findEffectControl(fx, "Locked Right");
    if (!lockedRight) return;
    
    var isRev = false;
    try {
        var revCtrl = findEffectControl(fx, "TW Reverse");
        if (revCtrl) isRev = !!revCtrl.property(1).value;
    } catch(_eRv) {}

    var sampleTime = textLayer.inPoint;
    if (typeof txReadLayerMarkers === "function") {
        var rm = txReadLayerMarkers(textLayer, "");
        if (isRev && rm.hasInStart) sampleTime = rm.absInStart;
        else if (!isRev && rm.hasInEnd) sampleTime = rm.absInEnd;
    } else {
        try {
            var markers = textLayer.property("ADBE Marker");
            if (markers && markers.numKeys > 0) {
                var inStartT = 0, inEndT = 0, hasIS = false, hasIE = false;
                for (var mi = 1; mi <= markers.numKeys; mi++) {
                    var mc = markers.keyValue(mi).comment;
                    var mt = markers.keyTime(mi);
                    if (mc === "IN_START") { inStartT = mt; hasIS = true; }
                    else if (mc === "IN_END") { inEndT = mt; hasIE = true; }
                }
                if (isRev && hasIS) sampleTime = inStartT;
                else if (!isRev && hasIE) sampleTime = inEndT;
            }
        } catch(e) {}
    }
    
    var isManualPartial = false;
    var twProgPropLk = null;
    var savedManualProg = 0;
    try {
        var twAutoLk = findEffectControl(fx, "TW Auto");
        var twProgLk = findEffectControl(fx, "TW Progress");
        if (twAutoLk && twAutoLk.property(1).value == 0 && twProgLk) {
            twProgPropLk = twProgLk.property(1);
            savedManualProg = twProgPropLk.value;
            isManualPartial = isRev ? (savedManualProg > 0) : (savedManualProg < 100);
        }
    } catch(_eManLk) {}

    var textRect = null;
    if (isManualPartial && twProgPropLk && twProgPropLk.numKeys === 0 && !twProgPropLk.expressionEnabled) {
        try {
            twProgPropLk.setValue(isRev ? 0 : 100);
            textRect = textLayer.sourceRectAtTime(sampleTime, false);
        } finally {
            try { twProgPropLk.setValue(savedManualProg); } catch(_eResP) {}
        }
    } else {
        textRect = textLayer.sourceRectAtTime(sampleTime, false);
    }
    if (!textRect || textRect.width <= 1 || isManualPartial) {
        if (!textRect || textRect.width <= 1) {
            try {
                var compTime = textLayer.containingComp ? textLayer.containingComp.time : (textLayer.inPoint + 0.1);
                var altRect = textLayer.sourceRectAtTime(compTime, false);
                if (!textRect || altRect.width > textRect.width) textRect = altRect;
            } catch(_eAltL) {}
        }
        if (!textRect || textRect.width <= 1) {
            try {
                var tpLk = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
                if (tpLk && tpLk.expressionEnabled) {
                    tpLk.expressionEnabled = false;
                    try {
                        var unExprLk = textLayer.sourceRectAtTime(sampleTime, false);
                        if (!textRect || unExprLk.width > textRect.width) textRect = unExprLk;
                    } finally {
                        try { tpLk.expressionEnabled = true; } catch(_eReLk) {}
                    }
                }
            } catch(_eUnLk) {}
        }
    }
    
    var lockedLeft = findEffectControl(fx, "Locked Left");
    var lockedWidth = findEffectControl(fx, "Locked Width");
    var lockedHeight = findEffectControl(fx, "Locked Height");
    var lockedTop = findEffectControl(fx, "Locked Top");
    
    if (lockedLeft) lockedLeft.property(1).setValue(textRect.left);
    if (lockedRight) lockedRight.property(1).setValue(textRect.left + textRect.width);
    if (lockedWidth) lockedWidth.property(1).setValue(textRect.width);
    if (lockedHeight) lockedHeight.property(1).setValue(textRect.height);
    if (lockedTop) lockedTop.property(1).setValue(textRect.top);
}

// ═══════════════════════════════════════════════════════════════════
// NOTE: Layer Text Storage functions (getOriginalText, setOriginalText, clearOriginalText)
// are defined in index.jsx (ID System section) as they are shared with BoxManager
// ═══════════════════════════════════════════════════════════════════

_debugLog("[TEXTORO] TypewriterManager module loaded!");
