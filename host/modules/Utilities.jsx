/**
 * TEXTORO - Utilities Module
 * الدوال المساعدة والأدوات المشتركة
 * v1.2.0
 * 
 * Dependencies: None (base module)
 * 
 * This module provides:
 * - Response helpers (success, error)
 * - Validation helpers (validateNumber, validateBoolean)
 * - Color conversion (hexToRgb, rgbToHex)
 * - Composition helpers (getActiveComp, getCompInfo)
 * - Layer helpers (getSelectedTextLayer, getSelectedTextLayers)
 * - Effect helpers (addSlider, addCheckbox, addColor, findEffectControl)
 * - Marker helpers (getTextFromMarker, removeMarkers)
 * - ID System (generateBaseId, parseLayerName, buildLayerName)
 * - Path helpers (getExtensionPath, _normalizePath)
 * - Safe JSON parsing (safeJSONParse)
 */

if (typeof CONFIG !== "undefined" && CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Loading Utilities module...");

/**
 * طباعة رسائل تصحيح فقط عندما يكون DEBUG مفعلاً
 * @param {string} msg
 */
function _debugLog(msg) {
    if (typeof CONFIG !== "undefined" && CONFIG && CONFIG.DEBUG) {
        $.writeln(msg);
    }
}

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});


// ═══════════════════════════════════════════════════════════════════
// RESPONSE HELPERS - دوال الاستجابة
// ═══════════════════════════════════════════════════════════════════

/**
 * إرجاع استجابة ناجحة
 * @param {string} msg - الرسالة
 * @param {*} data - البيانات (اختياري)
 * @returns {string} JSON response
 */
function success(msg, data) {
    var result = { success: true, message: msg };
    if (data !== undefined && data !== null) result.data = data;
    return JSON.stringify(result);
}

/**
 * إرجاع استجابة خطأ
 * @param {string} msg - رسالة الخطأ
 * @returns {string} JSON response
 */
function error(msg, extra) {
    var result = { success: false, error: msg };
    if (extra && typeof extra === "object") {
        for (var ek in extra) {
            if (extra.hasOwnProperty(ek) && ek !== "success" && ek !== "error") {
                result[ek] = extra[ek];
            }
        }
    }
    return JSON.stringify(result);
}

/**
 * غلاف موحد وآمن لإدارة مجموعات Undo في After Effects (يضمن إغلاق Undo Group دائماً)
 */
function withUndoGroup(label, fn, skipUndo) {
    var started = false;
    try {
        if (!skipUndo) {
            app.beginUndoGroup(label || "TEXTORO");
            started = true;
        }
        var out = fn();
        if (started) {
            app.endUndoGroup();
            started = false;
        }
        return out;
    } catch (e) {
        if (started) {
            try { app.endUndoGroup(); } catch (_eU) {}
        }
        throw e;
    }
}

/**
 * فحص ما إذا كان النص يحتوي على أحرف عربية
 * @param {string} text - النص المراد فحصه
 * @returns {boolean} true إذا كان النص عربياً
 */
function isArabicText(text) {
    if (!text) return false;
    var str = String(text);
    for (var i = 0; i < str.length && i < 2000; i++) {
        var code = str.charCodeAt(i);
        if ((code >= 0x0600 && code <= 0x06FF) ||
            (code >= 0x0750 && code <= 0x077F) ||
            (code >= 0x08A0 && code <= 0x08FF) ||
            (code >= 0xFB50 && code <= 0xFDFF) ||
            (code >= 0xFE70 && code <= 0xFEFC)) {
            return true;
        }
    }
    return false;
}

/**
 * تحديد اتجاه الفقرة الغالب (أغلبية العربية مقابل اللاتينية) للنصوص المختلطة
 * @param {string} text
 * @returns {string} "rtl" | "ltr"
 */
function detectDominantDirection(text) {
    if (!text) return "ltr";
    var str = String(text);
    var ar = 0, lat = 0;
    for (var i = 0; i < str.length && i < 2000; i++) {
        var c = str.charCodeAt(i);
        if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0x0750 && c <= 0x077F) ||
            (c >= 0x08A0 && c <= 0x08FF) || (c >= 0xFB50 && c <= 0xFDFF) ||
            (c >= 0xFE70 && c <= 0xFEFC)) {
            ar++;
        } else if ((c >= 0x0041 && c <= 0x005A) || (c >= 0x0061 && c <= 0x007A) ||
                   (c >= 0x00C0 && c <= 0x024F) || (c >= 0x0370 && c <= 0x04FF)) {
            lat++;
        }
    }
    return (ar > 0 && ar >= lat) ? "rtl" : "ltr";
}

// ═══════════════════════════════════════════════════════════════════
// ES3-SAFE POLYFILLS (F-03) - بدائل آمنة لدوال ES5 غير المتوفرة في ExtendScript
// ═══════════════════════════════════════════════════════════════════

/**
 * عدّاد مفاتيح Object بديل عن Object.keys(obj).length
 * @param {Object} obj
 * @returns {number}
 */
function txKeyCount(obj) {
    var n = 0, k;
    for (k in obj) {
        if (obj.hasOwnProperty(k)) n++;
    }
    return n;
}

/**
 * فحص Array بديل عن Array.isArray(value)
 * @param {*} v
 * @returns {boolean}
 */
function txIsArray(v) {
    return !!v && (v instanceof Array ||
        (typeof v === "object" && v.constructor && v.constructor === Array));
}

/**
 * قص الفراغات بديل عن String.prototype.trim()
 * @param {string} s
 * @returns {string}
 */
function txTrim(s) {
    return String(s).replace(/^\s+|\s+$/g, "");
}

/**
 * فك ترميز اسم الملف في ExtendScript بأمان (يمنع %20 و%D8% للأسماء العربية والمسافات)
 * @param {File|Folder} fileObj
 * @returns {string}
 */
function txDecodeFileName(fileObj) {
    if (!fileObj) return "";
    try {
        if (fileObj.displayName && String(fileObj.displayName).length > 0) {
            return String(fileObj.displayName);
        }
    } catch(_eDN) {}
    var raw = "";
    try { raw = String(fileObj.name || ""); } catch(_eRN) { raw = ""; }
    if (!raw) return "";
    try { return decodeURI(raw); } catch(_eDec) { return raw; }
}

/**
 * تجريد رموز المؤشر من النص والتأكد من عدم إعادة رمز المؤشر فقط
 * @param {string} text
 * @returns {string}
 */
function txStripCursor(text) {
    if (!text) return "";
    var s = String(text);
    var cursorChars = ["|", "_", "\u2588", "\u258C", "\u258E", "\u25CF", "\u25C6", "\u200D"];
    var trimmed = txTrim(s);
    for (var i = 0; i < cursorChars.length; i++) {
        if (trimmed === cursorChars[i]) {
            return "";
        }
    }
    for (var j = 0; j < cursorChars.length; j++) {
        var c = cursorChars[j];
        if (trimmed.length > c.length && trimmed.substring(trimmed.length - c.length) === c) {
            trimmed = txTrim(trimmed.substring(0, trimmed.length - c.length));
            break;
        }
        if (trimmed.length > c.length && trimmed.substring(0, c.length) === c) {
            trimmed = txTrim(trimmed.substring(c.length));
            break;
        }
    }
    return trimmed;
}

// ═══════════════════════════════════════════════════════════════════
// VALIDATION HELPERS - دوال التحقق
// ═══════════════════════════════════════════════════════════════════

/**
 * التحقق من رقم وتحديده ضمن نطاق
 * @param {*} value - القيمة
 * @param {number} min - الحد الأدنى
 * @param {number} max - الحد الأقصى
 * @param {number} defaultVal - القيمة الافتراضية
 * @returns {number}
 */
function validateNumber(value, min, max, defaultVal) {
    var num = parseFloat(value);
    if (isNaN(num)) return defaultVal;
    return Math.max(min, Math.min(max, num));
}

/**
 * التحقق من قيمة boolean
 * @param {*} value - القيمة
 * @param {boolean} defaultVal - القيمة الافتراضية
 * @returns {boolean}
 */
function validateBoolean(value, defaultVal) {
    if (typeof value === "boolean") return value;
    if (value === 1 || value === "1" || value === "true") return true;
    if (value === 0 || value === "0" || value === "false") return false;
    return defaultVal;
}

// ═══════════════════════════════════════════════════════════════════
// COLOR HELPERS - دوال الألوان
// ═══════════════════════════════════════════════════════════════════

/**
 * تحويل لون من hex إلى RGB array [0-1]
 * @param {string|Array} color - اللون (hex string أو RGB array)
 * @returns {Array} - [r, g, b] بقيم 0-1
 */
function hexToRgb(color) {
    // إذا كان array بالفعل، أرجعه
    if (color instanceof Array) {
        return color;
    }
    
    // إذا كان string
    if (typeof color === "string") {
        // إزالة # إن وجد
        var hex = color.replace("#", "");
        
        // دعم الألوان المختصرة بثلاث خانات مثل #FFF أو #F00
        if (hex.length === 3) {
            hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
        }
        
        // تحويل من hex إلى RGB
        var r = parseInt(hex.substring(0, 2), 16) / 255;
        var g = parseInt(hex.substring(2, 4), 16) / 255;
        var b = parseInt(hex.substring(4, 6), 16) / 255;
        
        if (isNaN(r) || isNaN(g) || isNaN(b)) return [1, 1, 1];
        return [r, g, b];
    }
    
    // افتراضي: أبيض
    return [1, 1, 1];
}

/**
 * تحويل RGB array إلى hex string
 * @param {Array} rgb - [r, g, b] بقيم 0-1
 * @returns {string} hex color
 */
function rgbToHex(rgb) {
    if (!rgb || rgb.length < 3) return "#FFFFFF";
    
    function clampByte(v) {
        var n = Math.round((Number(v) || 0) * 255);
        if (n < 0) n = 0;
        if (n > 255) n = 255;
        var h = n.toString(16);
        return h.length === 1 ? "0" + h : h;
    }
    
    return "#" + (clampByte(rgb[0]) + clampByte(rgb[1]) + clampByte(rgb[2])).toUpperCase();
}

/**
 * تحويل قيمة رقمية بشكل آمن مع الحفاظ على الصفر الصريح
 * @param {*} val
 * @param {number} fallback
 * @returns {number}
 */
function toFiniteNumber(val, fallback) {
    if (val === undefined || val === null || val === "") return fallback;
    var n = Number(val);
    return (isNaN(n) || !isFinite(n)) ? fallback : n;
}

// ═══════════════════════════════════════════════════════════════════
// DATE HELPERS - دوال التاريخ
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على التاريخ بصيغة ISO
 * ExtendScript لا يدعم toISOString
 * @returns {string} ISO date string
 */
function _getISODate() {
    var d = new Date();
    function pad(n) { return n < 10 ? '0' + n : n; }
    // DATA-03: مكونات UTC حقيقية مع لاحقة Z (كانت مكونات محلية موسومة UTC خطأً)
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) +
           'T' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()) + 'Z';
}

// ═══════════════════════════════════════════════════════════════════
// COMPOSITION HELPERS - دوال الـ Composition
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على الـ Composition النشط
 * @returns {CompItem|null}
 */
function getActiveComp() {
    var comp = app.project.activeItem;
    if (!comp || !(comp instanceof CompItem)) return null;
    return comp;
}

/**
 * الحصول على معلومات الـ Composition
 * @returns {string} JSON response with comp info
 */
function getCompInfo() {
    try {
        var comp = getActiveComp();
        if (!comp) return error("No active composition");
        
        return success("", {
            fps: comp.frameRate,
            frameDuration: comp.frameDuration,
            duration: comp.duration,
            width: comp.width,
            height: comp.height
        });
        
    } catch(e) {
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// LAYER HELPERS - دوال الطبقات
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على طبقة النص المحددة
 * @param {CompItem} comp - الـ Composition
 * @returns {TextLayer|null}
 */
function getSelectedTextLayer(comp) {
    var sel = comp.selectedLayers;
    if (sel.length === 0) return null;
    for (var i = 0; i < sel.length; i++) {
        if (sel[i] instanceof TextLayer) return sel[i];
    }
    for (var j = 0; j < sel.length; j++) {
        if (sel[j].parent && (sel[j].parent instanceof TextLayer)) return sel[j].parent;
        try {
            var fx = sel[j].property("ADBE Effect Parade");
            if (fx) {
                var tt = fx.property("Target Text");
                if (tt) {
                    var targetIdx = tt.property(1).value;
                    if (targetIdx >= 1 && targetIdx <= comp.numLayers) {
                        var targetLayer = comp.layer(targetIdx);
                        if (targetLayer instanceof TextLayer) return targetLayer;
                    }
                }
            }
        } catch (_eTT) {}
    }
    return null;
}

/**
 * الحصول على كل الطبقات المحددة
 * @param {CompItem} comp - الـ Composition
 * @returns {Array} array of layers
 */
function getSelectedLayers(comp) {
    return comp.selectedLayers;
}

/**
 * الحصول على طبقات النص المحددة فقط
 * @param {CompItem} comp - الـ Composition
 * @returns {Array} array of TextLayers
 */
function getSelectedTextLayers(comp) {
    var sel = comp.selectedLayers;
    var textLayers = [];
    function _pushUnique(tl) {
        if (!tl || !(tl instanceof TextLayer)) return;
        for (var j = 0; j < textLayers.length; j++) {
            if (textLayers[j] === tl) return;
        }
        textLayers.push(tl);
    }
    for (var i = 0; i < sel.length; i++) {
        if (sel[i] instanceof TextLayer) {
            _pushUnique(sel[i]);
        } else if (sel[i].parent && (sel[i].parent instanceof TextLayer)) {
            _pushUnique(sel[i].parent);
        } else {
            try {
                var fx = sel[i].property("ADBE Effect Parade");
                if (fx) {
                    var tt = fx.property("Target Text");
                    if (tt) {
                        var targetIdx = tt.property(1).value;
                        if (targetIdx >= 1 && targetIdx <= comp.numLayers) {
                            _pushUnique(comp.layer(targetIdx));
                        }
                    }
                }
            } catch (_eTTL) {}
        }
    }
    return textLayers;
}

// ═══════════════════════════════════════════════════════════════════
// EFFECT HELPERS - دوال الـ Effects
// ═══════════════════════════════════════════════════════════════════

/**
 * البحث عن Effect Control بالاسم
 * @param {PropertyGroup} fx - Effect Parade
 * @param {string} name - اسم الـ Effect
 * @returns {Property|null}
 */
function findEffectControl(fx, name) {
    for (var i = 1; i <= fx.numProperties; i++) {
        if (fx.property(i).name === name) return fx.property(i);
    }
    return null;
}

function getEffectControlMap(fx) {
    var map = {};
    if (!fx) return map;
    for (var i = 1; i <= fx.numProperties; i++) {
        var prop = fx.property(i);
        try { map[prop.name] = prop; } catch (e) {}
    }
    return map;
}

function findEffectControlFast(map, name) {
    return (map && map.hasOwnProperty(name)) ? map[name] : null;
}

/**
 * فهرس أرقام خصائص Effects الآمن ضد تغير المراجع بعد addProperty (name -> 1-based propertyIndex)
 */
function createEffectIndex(fx) {
    var idx = {};
    if (!fx) return idx;
    for (var i = 1; i <= fx.numProperties; i++) {
        try { idx[fx.property(i).name] = i; } catch (e) {}
    }
    return idx;
}

function findEffectControlByIndex(fx, fxIdx, name) {
    if (!fx || !fxIdx || !fxIdx.hasOwnProperty(name)) return null;
    var entry = fxIdx[name];
    if (typeof entry === "number") {
        if (entry >= 1 && entry <= fx.numProperties) {
            try {
                var p = fx.property(entry);
                if (p && p.name === name) return p;
            } catch (_eI) {}
        }
        var fb = findEffectControl(fx, name);
        if (fb) {
            try { fxIdx[name] = fb.propertyIndex; } catch (_eF) {}
        } else {
            delete fxIdx[name];
        }
        return fb;
    }
    return entry || null;
}

/**
 * إضافة Slider Control (مع التحقق من الموجود والتحقق من النوع)
 * @param {PropertyGroup} fx - Effect Parade
 * @param {string} name - اسم الـ Slider
 * @param {number} value - القيمة
 * @returns {Property}
 */
function addSlider(fx, name, value, fxMap) {
    // Type validation
    var numValue = parseFloat(value);
    if (isNaN(numValue)) {
        _debugLog("[TEXTORO] addSlider: Invalid value for " + name + ", using 0");
        numValue = 0;
    }
    
    var existing = fxMap ? findEffectControlByIndex(fx, fxMap, name) : findEffectControl(fx, name);
    if (existing) {
        // تحديث القيمة إذا كان موجوداً بدون كسر الـ Keyframes
        var sp = existing.property(1);
        if (sp.numKeys === 0) sp.setValue(numValue);
        _debugLog("[TEXTORO addSlider] Updated existing: " + name + " = " + numValue);
        return existing;
    }
    var ctrl = fx.addProperty("ADBE Slider Control");
    ctrl.name = name;
    ctrl.property(1).setValue(numValue);
    if (fxMap) fxMap[name] = fx.numProperties;
    _debugLog("[TEXTORO addSlider] Created new: " + name + " = " + numValue);
    return ctrl;
}

/**
 * إضافة Checkbox Control (مع التحقق من الموجود والتحقق من النوع)
 * @param {PropertyGroup} fx - Effect Parade
 * @param {string} name - اسم الـ Checkbox
 * @param {boolean} value - القيمة
 * @returns {Property}
 */
function addCheckbox(fx, name, value, fxMap) {
    // Type validation
    var boolValue = false;
    if (typeof value === 'boolean') {
        boolValue = value;
    } else if (value === 1 || value === '1' || value === 'true') {
        boolValue = true;
    } else if (value === 0 || value === '0' || value === 'false' || value === null || value === undefined) {
        boolValue = false;
    } else {
        _debugLog("[TEXTORO] addCheckbox: Invalid value for " + name + ", using false");
    }
    
    var existing = fxMap ? findEffectControlByIndex(fx, fxMap, name) : findEffectControl(fx, name);
    if (existing) {
        // تحديث القيمة إذا كان موجوداً بدون كسر الـ Keyframes
        var cp = existing.property(1);
        if (cp.numKeys === 0) cp.setValue(boolValue ? 1 : 0);
        return existing;
    }
    var ctrl = fx.addProperty("ADBE Checkbox Control");
    ctrl.name = name;
    ctrl.property(1).setValue(boolValue ? 1 : 0);
    if (fxMap) fxMap[name] = fx.numProperties;
    return ctrl;
}

/**
 * إضافة Color Control (مع التحقق من الموجود + تحويل hex + التحقق من النوع)
 * @param {PropertyGroup} fx - Effect Parade
 * @param {string} name - اسم الـ Color
 * @param {string|Array} value - اللون (hex أو RGB array)
 * @returns {Property}
 */
function addColor(fx, name, value, fxMap) {
    // Type validation & 0-255 normalization
    var rgb;
    var isArr = (typeof txIsArray === "function") ? txIsArray(value) : (value instanceof Array);
    if (isArr && value.length >= 3) {
        var r = parseFloat(value[0]); if (isNaN(r)) r = 0;
        var g = parseFloat(value[1]); if (isNaN(g)) g = 0;
        var b = parseFloat(value[2]); if (isNaN(b)) b = 0;
        if (r > 1 || g > 1 || b > 1) {
            r /= 255; g /= 255; b /= 255;
        }
        rgb = [
            Math.max(0, Math.min(1, r)),
            Math.max(0, Math.min(1, g)),
            Math.max(0, Math.min(1, b))
        ];
    } else if (typeof value === 'string') {
        rgb = hexToRgb(value);
    } else {
        _debugLog("[TEXTORO] addColor: Invalid value for " + name + ", using white");
        rgb = [1, 1, 1];
    }
    
    var existing = fxMap ? findEffectControlByIndex(fx, fxMap, name) : findEffectControl(fx, name);
    if (existing) {
        // تحديث القيمة إذا كان موجوداً (مع دعم Keyframes)
        var cProp = existing.property(1);
        if (cProp.numKeys > 0) {
            var compTime = 0;
            try { compTime = fx.propertyGroup(1).containingComp.time; } catch(_eTime) {}
            cProp.setValueAtTime(compTime, rgb);
        } else {
            cProp.setValue(rgb);
        }
        return existing;
    }
    var ctrl = fx.addProperty("ADBE Color Control");
    ctrl.name = name;
    ctrl.property(1).setValue(rgb);
    if (fxMap) fxMap[name] = fx.numProperties;
    return ctrl;
}

/**
 * تطبيع لون (Hex أو مصفوفة 0-1 أو 0-255) إلى مصفوفة [r, g, b] ضمن [0..1]
 */
function _normalizeColorToRgb01(textColor) {
    if (txIsArray(textColor) && textColor.length >= 3) {
        var r = parseFloat(textColor[0]); if (isNaN(r)) r = 0;
        var g = parseFloat(textColor[1]); if (isNaN(g)) g = 0;
        var b = parseFloat(textColor[2]); if (isNaN(b)) b = 0;
        if (r > 1 || g > 1 || b > 1) { r /= 255; g /= 255; b /= 255; }
        return [Math.max(0, Math.min(1, r)), Math.max(0, Math.min(1, g)), Math.max(0, Math.min(1, b))];
    } else if (typeof textColor === "string" && textColor.length > 0) {
        return hexToRgb(textColor);
    }
    return null;
}

/**
 * قراءة TextDocument الأصلي (Pre-Expression) بأمان تام في AE 2020-2025
 * يعطّل expressionEnabled مؤقتاً داخل try/finally لأن AE يعيد أحياناً النص المقيّم (مع المؤشر "|")
 * من valueAtTime(t, true) عندما يستخدم التعبير style.setText(...)!
 * @param {Property} textProp - خاصية ADBE Text Document
 * @param {number} [sampleT] - الزمن عند وجود Keyframes
 * @returns {TextDocument|null}
 */
function readPreExpressionTextDoc(textProp, sampleT) {
    if (!textProp) return null;
    var wasExpr = false;
    var disabledOk = false;
    try { wasExpr = !!textProp.expressionEnabled; } catch(_eWE) {}
    if (wasExpr) {
        try {
            textProp.expressionEnabled = false;
            disabledOk = !textProp.expressionEnabled;
        } catch(_eOff) {
            disabledOk = false;
        }
    }
    var doc = null;
    try {
        var usePreTime = (!disabledOk && wasExpr) || (sampleT !== undefined && sampleT !== null && textProp.numKeys > 0);
        if (usePreTime) {
            var tUse = (sampleT !== undefined && sampleT !== null) ? sampleT : 0;
            doc = textProp.valueAtTime(tUse, true);
        } else {
            doc = textProp.value;
        }
    } catch(_eRd) {
        try { doc = textProp.value; } catch(_eRd2) { doc = null; }
    } finally {
        if (wasExpr && disabledOk) {
            try { textProp.expressionEnabled = true; } catch(_eOn) {}
        }
    }
    return doc;
}

/**
 * قراءة اتجاه الفقرة الفعلي لطبقة نصية من TextDocument.direction أو المحاذاة/محتوى النص
 * @param {Layer} textLayer
 * @returns {string} "rtl" | "ltr"
 */
function getLayerTextDirection(textLayer) {
    try {
        if (!textLayer || !(textLayer instanceof TextLayer)) return "ltr";
        var tp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
        if (!tp) return "ltr";
        var sampleT = 0;
        try { sampleT = textLayer.containingComp ? textLayer.containingComp.time : (textLayer.inPoint || 0); } catch(_eT) {}
        var doc = readPreExpressionTextDoc(tp, sampleT);
        if (doc) {
            var rtlVal = (typeof ParagraphDirection !== "undefined" && ParagraphDirection.DIRECTION_RIGHT_TO_LEFT !== undefined)
                ? ParagraphDirection.DIRECTION_RIGHT_TO_LEFT : 10213;
            var ltrVal = (typeof ParagraphDirection !== "undefined" && ParagraphDirection.DIRECTION_LEFT_TO_RIGHT !== undefined)
                ? ParagraphDirection.DIRECTION_LEFT_TO_RIGHT : 10212;
            try {
                if (doc.direction === rtlVal) return "rtl";
                if (doc.direction === ltrVal) return "ltr";
            } catch(_eDirR) {}
            try {
                if (typeof ParagraphJustification !== "undefined" && doc.justification === ParagraphJustification.RIGHT_JUSTIFY) return "rtl";
            } catch(_eJR) {}
            try {
                if (doc.text && typeof isArabicText === "function" && isArabicText(doc.text)) return "rtl";
            } catch(_eArR) {}
        }
    } catch(_eGTD) {}
    return "ltr";
}

/**
 * نقطة الفرض الموحدة لخصائص TextDocument في After Effects (Single Source of Truth)
 * تفرض اتجاه الفقرة (ParagraphDirection) ومحرك التشكيل (ComposerEngine.UNIVERSAL_TYPE_ENGINE)
 * والمحاذاة (ParagraphJustification) والتعبئة واللون (applyFill / fillColor) وتنظف بقايا AE اللزجة
 * للطبقات الجديدة بأمان كامل مع Keyframed Source Text والتعبيرات.
 * @param {Layer} textLayer
 * @param {Object} opts - { isNewLayer, direction, boxRTL, autoDetectDirection, enforceJustification, justification, text, applyTextColor, textColor, resetStickyStyle }
 * @returns {Object} { applied, direction, fillColor }
 */
function enforceTextDocumentProperties(textLayer, opts) {
    var result = { applied: false, direction: null, fillColor: null };
    if (!textLayer || textLayer.locked) return result;
    opts = opts || {};
    var textProp = null;
    try { textProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document"); } catch(_eTP) {}
    if (!textProp) return result;

    var sampleT = 0;
    try { sampleT = textLayer.containingComp ? textLayer.containingComp.time : (textLayer.inPoint || 0); } catch(_eST) {}

    var wasExpr = false;
    var disabledOk = false;
    try { wasExpr = !!textProp.expressionEnabled; } catch(_eWE) {}
    // CRITICAL (Verified AE 25.3.2): Always disable expressionEnabled BEFORE reading & writing Source Text!
    // When sourceText.js returns style.setFontSize(...).setText(outText), AE's valueAtTime(t, true)
    // can return the post-expression evaluated text (with cursor "|"), baking extra cursors into Source Text!
    if (wasExpr) {
        try {
            textProp.expressionEnabled = false;
            disabledOk = !textProp.expressionEnabled;
        } catch(_eDisE) {
            disabledOk = false;
        }
    }

    function _mutateDoc(d, applyTextChange) {
        var didChange = false;
        if (applyTextChange && opts.text !== undefined && opts.text !== null) {
            var nextText = String(opts.text);
            if (d.text !== nextText) {
                d.text = nextText;
                didChange = true;
            }
        }
        if (opts.isNewLayer === true || opts.resetStickyStyle === true) {
            try { d.applyFill = true; didChange = true; } catch(_eAF) {}
            if (opts.preserveStroke !== true) {
                try { d.applyStroke = false; didChange = true; } catch(_eAS) {}
            }
            var defaultNewFs = (opts.fontSize !== undefined && opts.fontSize !== null && Number(opts.fontSize) > 0)
                ? Number(opts.fontSize)
                : ((typeof CONFIG !== "undefined" && CONFIG && CONFIG.DEFAULTS && CONFIG.DEFAULTS.FONT_SIZE > 0) ? CONFIG.DEFAULTS.FONT_SIZE : 64);
            try { d.fontSize = defaultNewFs; didChange = true; } catch(_eDFS) {}
            try { d.fauxBold = false; } catch(_eFB) {}
            try { d.fauxItalic = false; } catch(_eFI) {}
            try { d.allCaps = false; } catch(_eAC) {}
            try { d.smallCaps = false; } catch(_eSC) {}
            try { d.tracking = 0; } catch(_eTR) {}
            try { d.baselineShift = 0; } catch(_eBS) {}
        }

        var resolvedDir = null;
        if (opts.direction === "rtl" || opts.direction === "ltr") {
            resolvedDir = opts.direction;
        } else if (opts.boxRTL !== undefined && opts.boxRTL !== null) {
            resolvedDir = opts.boxRTL ? "rtl" : "ltr";
        } else if (opts.isNewLayer === true || opts.autoDetectDirection === true) {
            var probeStr = (applyTextChange && opts.text !== undefined && opts.text !== null) ? String(opts.text) : (d.text || "");
            resolvedDir = (typeof detectDominantDirection === "function")
                ? detectDominantDirection(probeStr)
                : ((typeof isArabicText === "function" && isArabicText(probeStr)) ? "rtl" : "ltr");
        }

        if (resolvedDir !== null) {
            result.direction = resolvedDir;
            var isRTL = (resolvedDir === "rtl");
            var probeForArabic = (applyTextChange && opts.text !== undefined && opts.text !== null) ? String(opts.text) : (d.text || "");
            var needsUniversalEngine = isRTL || (typeof isArabicText === "function" && isArabicText(probeForArabic));

            if (needsUniversalEngine) {
                try {
                    var uEngine = (typeof ComposerEngine !== "undefined" && ComposerEngine.UNIVERSAL_TYPE_ENGINE !== undefined)
                        ? ComposerEngine.UNIVERSAL_TYPE_ENGINE : 10413;
                    d.composerEngine = uEngine;
                    didChange = true;
                } catch(_eCE) {}
            }

            try {
                var targetDirVal = isRTL
                    ? ((typeof ParagraphDirection !== "undefined" && ParagraphDirection.DIRECTION_RIGHT_TO_LEFT !== undefined)
                        ? ParagraphDirection.DIRECTION_RIGHT_TO_LEFT : 10213)
                    : ((typeof ParagraphDirection !== "undefined" && ParagraphDirection.DIRECTION_LEFT_TO_RIGHT !== undefined)
                        ? ParagraphDirection.DIRECTION_LEFT_TO_RIGHT : 10212);
                d.direction = targetDirVal;
                didChange = true;
            } catch(_ePD) {}

            var shouldEnforceJust = (opts.justification !== undefined && opts.justification !== null)
                || opts.isNewLayer === true
                || opts.enforceJustification === true;
            if (shouldEnforceJust) {
                try {
                    if (opts.justification !== undefined && opts.justification !== null) {
                        d.justification = opts.justification;
                        didChange = true;
                    } else if (typeof ParagraphJustification !== "undefined") {
                        d.justification = ParagraphJustification.LEFT_JUSTIFY;
                        didChange = true;
                    }
                } catch(_ePJ) {}
            }
        }

        if (opts.applyTypography === true && opts.typography && typeof opts.typography === "object") {
            var typ = opts.typography;
            if (typ.font && typeof typ.font === "string" && typ.font.length > 0) {
                try { d.font = typ.font; didChange = true; } catch(_eTypFont) {}
            }
            if (typ.fontSize !== undefined && typ.fontSize !== null) {
                var fsNum = parseFloat(typ.fontSize);
                if (!isNaN(fsNum) && isFinite(fsNum) && fsNum > 0) {
                    try { d.fontSize = fsNum; didChange = true; } catch(_eTypFS) {}
                    try {
                        var fxFsSync = textLayer.property("ADBE Effect Parade");
                        var fsEffSync = (fxFsSync && typeof findEffectControl === "function") ? findEffectControl(fxFsSync, "Font Size") : null;
                        if (fsEffSync && fsEffSync.property(1) && fsEffSync.property(1).numKeys === 0) fsEffSync.property(1).setValue(fsNum);
                    } catch(_eFxFsSync) {}
                }
            }
            if (typ.tracking !== undefined && typ.tracking !== null) {
                var trNum = parseFloat(typ.tracking);
                if (!isNaN(trNum) && isFinite(trNum)) {
                    try { d.tracking = trNum; didChange = true; } catch(_eTypTr) {}
                }
            }
            if (typ.leading !== undefined && typ.leading !== null) {
                var ldNum = parseFloat(typ.leading);
                if (!isNaN(ldNum) && isFinite(ldNum) && ldNum > 0) {
                    try { d.autoLeading = false; d.leading = ldNum; didChange = true; } catch(_eTypLd) {}
                }
            }
            if (typ.justification !== undefined && typ.justification !== null) {
                try {
                    var jVal = typ.justification;
                    if (typeof jVal === "string" && typeof ParagraphJustification !== "undefined") {
                        var rtlNow = false;
                        try {
                            var rtlCheck = (typeof ParagraphDirection !== "undefined" && ParagraphDirection.DIRECTION_RIGHT_TO_LEFT !== undefined)
                                ? ParagraphDirection.DIRECTION_RIGHT_TO_LEFT : 10213;
                            rtlNow = (d.direction === rtlCheck);
                        } catch(_eDrC) {}
                        if (jVal === "center") jVal = ParagraphJustification.CENTER_JUSTIFY;
                        else if (jVal === "left") jVal = rtlNow ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY;
                        else if (jVal === "right") jVal = rtlNow ? ParagraphJustification.LEFT_JUSTIFY : ParagraphJustification.RIGHT_JUSTIFY;
                    }
                    if (typeof jVal === "number") {
                        d.justification = jVal;
                        didChange = true;
                    }
                } catch(_eTypJ) {}
            }
            if (typ.fauxBold !== undefined) { try { d.fauxBold = !!typ.fauxBold; didChange = true; } catch(_eTFB) {} }
            if (typ.fauxItalic !== undefined) { try { d.fauxItalic = !!typ.fauxItalic; didChange = true; } catch(_eTFI) {} }
            if (typ.allCaps !== undefined) { try { d.allCaps = !!typ.allCaps; didChange = true; } catch(_eTAC) {} }
        }

        var wantsColor = (opts.applyTextColor === true) || (opts.isNewLayer === true && opts.applyTextColor !== false && opts.textColor !== undefined);
        if (wantsColor) {
            var rgb = _normalizeColorToRgb01(opts.textColor) || [1, 1, 1];
            try {
                d.applyFill = true;
                d.fillColor = [rgb[0], rgb[1], rgb[2]];
                result.fillColor = rgb;
                didChange = true;
            } catch(_eFC) {}
        }
        return didChange;
    }

    try {
        if (textProp.numKeys > 0) {
            var hasExplicitText = (opts.text !== undefined && opts.text !== null);
            var matchedKeyAtSample = false;
            for (var ki = 1; ki <= textProp.numKeys; ki++) {
                try {
                    var kt = textProp.keyTime(ki);
                    var isAtSample = hasExplicitText && Math.abs(kt - sampleT) < 1e-4;
                    if (isAtSample) matchedKeyAtSample = true;
                    var kDoc = textProp.keyValue(ki);
                    if (kDoc && _mutateDoc(kDoc, isAtSample)) {
                        textProp.setValueAtKey(ki, kDoc);
                        result.applied = true;
                    }
                } catch(_eKDoc) {}
            }
            if (hasExplicitText && !matchedKeyAtSample) {
                var newKDoc = null;
                try { newKDoc = textProp.valueAtTime(sampleT, true); } catch(_eNK) {}
                if (newKDoc && _mutateDoc(newKDoc, true)) {
                    try {
                        textProp.setValueAtTime(sampleT, newKDoc);
                        result.applied = true;
                    } catch(_eSetK) {}
                }
            }
        } else {
            var doc = null;
            try {
                doc = (!disabledOk && wasExpr) ? textProp.valueAtTime(sampleT, true) : textProp.value;
            } catch(_ePre) {
                try { doc = textProp.value; } catch(_eVal) { doc = null; }
            }
            if (!doc) return result;
            if (_mutateDoc(doc, true)) {
                try {
                    if (typeof setTextDocumentSafe === "function") setTextDocumentSafe(textProp, doc, sampleT);
                    else textProp.setValue(doc);
                    result.applied = true;
                } catch(_eSetDoc) {}
            }
        }
    } finally {
        if (wasExpr && disabledOk) {
            try { textProp.expressionEnabled = true; } catch(_eRe1) {}
        }
    }
    return result;
}

/**
 * استخراج خصائص الخط والتنسيق الأساسية من طبقة نصية بأمان (لخيار Include Typography في البريسات)
 * @param {Layer} textLayer
 * @returns {Object|null}
 */
function extractLayerTypography(textLayer) {
    try {
        if (!textLayer || !(textLayer instanceof TextLayer)) return null;
        var tp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
        if (!tp) return null;
        var sampleT = 0;
        try { sampleT = textLayer.containingComp ? textLayer.containingComp.time : (textLayer.inPoint || 0); } catch(_eT) {}
        var doc = readPreExpressionTextDoc(tp, sampleT);
        if (!doc) return null;
        var justStr = "left";
        try {
            if (typeof ParagraphJustification !== "undefined") {
                var rtlExt = false;
                try {
                    var rtlConstExt = (typeof ParagraphDirection !== "undefined" && ParagraphDirection.DIRECTION_RIGHT_TO_LEFT !== undefined)
                        ? ParagraphDirection.DIRECTION_RIGHT_TO_LEFT : 10213;
                    rtlExt = (doc.direction === rtlConstExt);
                } catch(_eDrE) {}
                if (doc.justification === ParagraphJustification.CENTER_JUSTIFY) justStr = "center";
                else if (doc.justification === ParagraphJustification.RIGHT_JUSTIFY) justStr = rtlExt ? "left" : "right";
                else justStr = rtlExt ? "right" : "left";
            }
        } catch(_eJ) {}
        var out = {
            font: "",
            fontSize: 50,
            tracking: 0,
            leading: 0,
            justification: justStr,
            fauxBold: false,
            fauxItalic: false,
            allCaps: false
        };
        try { if (doc.font) out.font = String(doc.font); } catch(_eF) {}
        try { if (typeof doc.fontSize === "number" && isFinite(doc.fontSize)) out.fontSize = doc.fontSize; } catch(_eFS) {}
        try { if (typeof doc.tracking === "number" && isFinite(doc.tracking)) out.tracking = doc.tracking; } catch(_eTr) {}
        try { if (!doc.autoLeading && typeof doc.leading === "number" && isFinite(doc.leading) && doc.leading > 0) out.leading = doc.leading; } catch(_eLd) {}
        try { out.fauxBold = !!doc.fauxBold; } catch(_eFB) {}
        try { out.fauxItalic = !!doc.fauxItalic; } catch(_eFI) {}
        try { out.allCaps = !!doc.allCaps; } catch(_eAC) {}
        return out;
    } catch(_eET) {
        return null;
    }
}

/**
 * مزامنة وإصلاح Color Control Animator ولون النص بالكامل
 * يضمن تفعيل التعبئة (applyFill) ومزامنة fillColor الأساسي في TextDocument (لمنع تسرب لون AE الافتراضي)
 * وتحديث Selector (مع Smoothness = 0) وتجاوز ألوان النص الأساسية والأنيميتورات السابقة
 * @param {Layer} textLayer
 * @param {PropertyGroup} animators
 * @param {PropertyGroup} fx
 * @param {string|Array|null} textColor
 */
function syncTextColorAnimator(textLayer, animators, fx, textColor) {
    var rgbValue = _normalizeColorToRgb01(textColor);

    // قراءة لون الطبقة الحالي بأمان كقيمة افتراضية عند عدم تمرير لون، وتفعيل التعبئة (applyFill) ومزامنة fillColor
    var textProp = null;
    var sampleT = 0;
    try {
        if (textLayer) {
            textProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
            if (textLayer.containingComp) sampleT = textLayer.containingComp.time;
            else if (textLayer.inPoint !== undefined) sampleT = textLayer.inPoint;
        }
    } catch(_eTP) { textProp = null; }

    if (!rgbValue) {
        try {
            var readDoc = textProp ? readPreExpressionTextDoc(textProp, sampleT) : null;
            if (readDoc && readDoc.applyFill !== false && readDoc.fillColor) {
                rgbValue = readDoc.fillColor;
            }
        } catch(_eReadFill) {}
        if (!rgbValue) rgbValue = [1, 1, 1];
    }

    // مزامنة fillColor وتفعيل applyFill على TextDocument (مع حماية الطبقات ذات Keyframes على Source Text)
    if (textProp) {
        try {
            var doc = readPreExpressionTextDoc(textProp, sampleT);
            var needFillSync = doc && (doc.applyFill === false || textProp.numKeys === 0);
            if (needFillSync) {
                var wasExpr = false;
                try { wasExpr = !!textProp.expressionEnabled; } catch(_eWE2) {}
                if (wasExpr) { try { textProp.expressionEnabled = false; } catch(_eDE2) {} }
                try {
                    if (textProp.numKeys > 0) {
                        // Update existing keyframes in-place rather than injecting an unwanted extra keyframe at CTI!
                        for (var ki = 1; ki <= textProp.numKeys; ki++) {
                            var kDoc = textProp.keyValue(ki);
                            if (kDoc && kDoc.applyFill === false) {
                                kDoc.applyFill = true;
                                kDoc.fillColor = [rgbValue[0], rgbValue[1], rgbValue[2]];
                                textProp.setValueAtKey(ki, kDoc);
                            }
                        }
                    } else {
                        var editDoc = textProp.value;
                        if (editDoc) {
                            editDoc.applyFill = true;
                            editDoc.fillColor = [rgbValue[0], rgbValue[1], rgbValue[2]];
                            textProp.setValue(editDoc);
                        }
                    }
                } catch(_eEnableFill) {}
                if (wasExpr) {
                    try { textProp.expressionEnabled = true; } catch(_eRestoreExpr) {}
                }
            }
        } catch(_eFillCheck) {}
    }

    // إعادة جلب Effect Parade وتحديث/إنشاء Effect Control "Text Color"
    if (textLayer) {
        try { fx = textLayer.property("ADBE Effect Parade"); } catch(_eFx) {}
    }
    if (fx) {
        addColor(fx, "Text Color", rgbValue);
    }

    // إعادة جلب Animators مباشرة من الطبقة بعد addProperty/setValue لتفادي خطأ "Object is invalid" في AE
    if (textLayer) {
        try {
            animators = textLayer.property("ADBE Text Properties").property("ADBE Text Animators");
        } catch(_eReAnim) {}
    }
    if (!animators) return;

    // إزالة التكرار إن وجد وإيجاد "Color Control" الوحيد
    var foundIdx = -1;
    for (var i = animators.numProperties; i >= 1; i--) {
        try {
            if (animators.property(i).name === "Color Control") {
                if (foundIdx === -1) {
                    foundIdx = i;
                } else {
                    animators.property(i).remove();
                    if (foundIdx > i) foundIdx--;
                }
            }
        } catch(_eLoop) {}
    }

    var colorAnimator = null;
    if (foundIdx !== -1) {
        if (foundIdx < animators.numProperties) {
            try {
                animators.property(foundIdx).moveTo(animators.numProperties);
                colorAnimator = animators.property(animators.numProperties);
            } catch(_eMove) {
                colorAnimator = animators.property(foundIdx);
            }
        } else {
            colorAnimator = animators.property(foundIdx);
        }
    } else {
        colorAnimator = animators.addProperty("ADBE Text Animator");
        colorAnimator.name = "Color Control";
    }

    var selectors = colorAnimator.property("ADBE Text Selectors");
    var colorSelector = null;
    if (selectors.numProperties >= 1) {
        try {
            var existingSel = selectors.property(1);
            if (existingSel && existingSel.property("ADBE Text Percent Start")) {
                colorSelector = existingSel;
            }
        } catch(_eSelChk) {}
    }
    if (!colorSelector) {
        colorSelector = selectors.addProperty("ADBE Text Selector");
    }

    // ضمان ضبط الوحدات المتقدمة أولاً (النسبة، الأحرف، Add، 100%، Smoothness=0) قبل تعديل Offset أو Start/End
    // لأن ADBE Text Percent Offset/Start/End تكون مخفية في AE إذا كانت Units = Index (2)
    try {
        var adv = colorSelector.property("ADBE Text Range Advanced");
        if (adv) {
            try { if (adv.property("ADBE Text Range Units")) adv.property("ADBE Text Range Units").setValue(1); } catch(_eU) {}
            try { if (adv.property("ADBE Text Range Type2")) adv.property("ADBE Text Range Type2").setValue(1); } catch(_eB) {}
            try { if (adv.property("ADBE Text Selector Mode")) adv.property("ADBE Text Selector Mode").setValue(1); } catch(_eM) {}
            try { if (adv.property("ADBE Text Selector Smoothness")) adv.property("ADBE Text Selector Smoothness").setValue(0); } catch(_eSmC) {}
            try {
                var amtProp = adv.property("ADBE Text Selector Max Amount");
                if (amtProp) {
                    if (amtProp.expressionEnabled) amtProp.expressionEnabled = false;
                    if (amtProp.numKeys === 0) amtProp.setValue(100);
                }
            } catch(_eA) {}
        }
        var offProp = colorSelector.property("ADBE Text Percent Offset");
        if (offProp) {
            if (offProp.expressionEnabled) offProp.expressionEnabled = false;
            if (offProp.numKeys === 0) offProp.setValue(0);
        }
    } catch(_eAdvReset) {}

    // عزل المؤشر فقط عندما يكون Typewriter مفعلاً والمؤشر ظاهراً فعلياً (Type Blur == 0 و Show Cursor == 1)
    // يستخدم _aeCharCount (Unicode Code Points) مع استبعاد \u0003 ليطابق AE Range Selector 100% مع الإيموجي!
    var cursorGuardPrefix =
        'var _aeCnt = function(s){var c=0;for(var i=0;i<s.length;i++){var u=s.charCodeAt(i);if(u>=0xD800&&u<=0xDBFF&&i+1<s.length){var l=s.charCodeAt(i+1);if(l>=0xDC00&&l<=0xDFFF)i++;}c++;}return c;}; ' +
        'var hasTw = 0; try { hasTw = (effect("TW Auto")(1).value >= 0) ? 1 : 0; } catch(e) { hasTw = 0; } ' +
        'var show = 0; if (hasTw == 1) { try { show = effect("Show Cursor")(1).value; } catch(e) { show = 0; } } ' +
        'if (show == 1) { var blur = 0; try { blur = effect("Type Blur")(1).value; } catch(e) { blur = 0; } if (blur > 0) show = 0; } ';

    var cursorLenCalc =
        'var curLen = 1; var ct = 0; try { ct = Math.round(effect("Cursor Type")(1).value); } catch(eCt) { ct = 0; } ' +
        'if (ct == -1) { try { var pm = thisLayer.marker; if (pm && pm.numKeys > 0) { for (var mi = 1; mi <= pm.numKeys; mi++) { var mc = pm.key(mi).comment; if (mc && mc.indexOf("CURSOR_CHAR:") == 0 && mc.length > 12) { curLen = Math.max(1, _aeCnt(mc.substring(12).replace(/[\\r\\n\\u0003]/g, ""))); break; } } } } catch(eC) {} } ' +
        'var _stP = text.sourceText; var txt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP).replace(/[\\r\\n\\u0003]/g, ""); var len = _aeCnt(txt); ';

    colorSelector.property("ADBE Text Percent Start").expression =
        cursorGuardPrefix +
        'if (show != 1) { 0; } else { var before = 0; try { before = effect("Cursor Before Text")(1).value; } catch(e) {} ' +
        'if (before != 1) { 0; } else { ' + cursorLenCalc + 'len > 0 ? Math.min(100, (curLen / len) * 100) : 0; } }';

    colorSelector.property("ADBE Text Percent End").expression =
        cursorGuardPrefix +
        'if (show != 1) { 100; } else { var before = 0; try { before = effect("Cursor Before Text")(1).value; } catch(e) {} ' +
        'if (before != 0) { 100; } else { ' + cursorLenCalc + 'len > 0 ? Math.max(0, ((len - curLen) / len) * 100) : 100; } }';

    var animProps = colorAnimator.property("ADBE Text Animator Properties");
    var colorProp = null;
    // في After Effects، ترجع animProps.property("ADBE Text Fill Color") خاصية مخفية غير فارغة
    // حتى قبل إضافتها للـ Animator، فيفشل تعيين expression عليها بخطأ "property is hidden".
    // لذلك يجب استدعاء addProperty("ADBE Text Fill Color") لإظهارها وتفعيلها أولاً.
    try {
        if (typeof animProps.canAddProperty !== "function" || animProps.canAddProperty("ADBE Text Fill Color")) {
            colorProp = animProps.addProperty("ADBE Text Fill Color");
        }
    } catch(_eAddFC) {}
    if (!colorProp) {
        try { colorProp = animProps.property("ADBE Text Fill Color"); } catch(_eGetFC) {}
    }
    if (!colorProp) {
        colorProp = animProps.addProperty("ADBE Text Fill Color");
    }
    try {
        if (colorProp.numKeys === 0) {
            colorProp.setValue([rgbValue[0], rgbValue[1], rgbValue[2], 1]);
        }
    } catch(_eSetStatic) {
        try {
            if (colorProp.numKeys === 0) colorProp.setValue([rgbValue[0], rgbValue[1], rgbValue[2]]);
        } catch(_eSetStatic3) {}
    }
    try {
        colorProp.expression = 'effect("Text Color")(1);';
    } catch(_eExprHidden) {
        // محاولة أخيرة: إظهار الخاصية المخفية عبر addProperty ثم إعادة ربط التعبير
        colorProp = animProps.addProperty("ADBE Text Fill Color");
        try {
            if (colorProp.numKeys === 0) colorProp.setValue([rgbValue[0], rgbValue[1], rgbValue[2], 1]);
        } catch(_eSetRetry) {}
        colorProp.expression = 'effect("Text Color")(1);';
    }
    try { colorProp.expressionEnabled = true; } catch(_eEnExpr) {}
}

/**
 * إضافة Point Control
 * @param {PropertyGroup} fx - Effect Parade
 * @param {string} name - اسم الـ Point
 * @param {Array} point - [x, y]
 * @returns {Property}
 */
function addPoint(fx, name, point, fxMap) {
    var existing = fxMap ? findEffectControlByIndex(fx, fxMap, name) : findEffectControl(fx, name);
    if (existing) {
        var pp = existing.property(1);
        if (pp.numKeys === 0) pp.setValue(point);
        return existing;
    }
    var pointCtrl = fx.addProperty("ADBE Point Control");
    pointCtrl.name = name;
    pointCtrl.property(1).setValue(point);
    if (fxMap) fxMap[name] = fx.numProperties;
    return pointCtrl;
}

/**
 * الحصول على قيمة Effect Control
 * @param {Layer} layer - الطبقة
 * @param {string} name - اسم الـ Effect
 * @param {string} propName - اسم الخاصية (Slider, Checkbox, Color, Point)
 * @returns {*} القيمة أو null
 */
function getEffectValue(layer, name, propName) {
    try {
        var fx = layer.property("ADBE Effect Parade");
        var effect = fx.property(name);
        if (!effect) return null;
        return effect.property(propName).value;
    } catch(e) {
        return null;
    }
}

/**
 * تعيين قيمة Effect Control
 * @param {Layer} layer - الطبقة
 * @param {string} name - اسم الـ Effect
 * @param {string} propName - اسم الخاصية
 * @param {*} value - القيمة الجديدة
 * @returns {boolean} نجاح العملية
 */
function setEffectValue(layer, name, propName, value) {
    try {
        var fx = layer.property("ADBE Effect Parade");
        var effect = fx.property(name);
        if (!effect) return false;
        effect.property(propName).setValue(value);
        return true;
    } catch(e) {
        return false;
    }
}

/**
 * التحقق من وجود Effect
 * @param {Layer} layer - الطبقة
 * @param {string} name - اسم الـ Effect
 * @returns {boolean}
 */
function hasEffect(layer, name) {
    try {
        var fx = layer.property("ADBE Effect Parade");
        return fx.property(name) !== null;
    } catch(e) {
        return false;
    }
}

/**
 * إزالة Effect
 * @param {Layer} layer - الطبقة
 * @param {string} name - اسم الـ Effect
 * @returns {boolean}
 */
function removeEffect(layer, name) {
    try {
        var fx = layer.property("ADBE Effect Parade");
        var effect = fx.property(name);
        if (effect) {
            effect.remove();
            return true;
        }
        return false;
    } catch(e) {
        return false;
    }
}

/**
 * إزالة عدة Effect Controls بالأسماء
 * @param {PropertyGroup} fx - Effect Parade
 * @param {Array} names - مصفوفة أسماء الـ Effects
 */
function removeEffectControls(fx, names) {
    if (!fx || !names) return;
    for (var i = fx.numProperties; i >= 1; i--) {
        var prop = fx.property(i);
        for (var j = 0; j < names.length; j++) {
            if (prop.name === names[j]) { prop.remove(); break; }
        }
    }
}

// ═══════════════════════════════════════════════════════════════════
// MARKER HELPERS - دوال الـ Markers
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على النص من Marker (للتوافق مع الطبقات القديمة)
 * النظام الجديد يستخدم getOriginalText(layer)
 * @param {Property} markers - خاصية الـ Markers
 * @returns {string|null}
 */
function getTextFromMarker(markers) {
    if (!markers) return null;
    for (var i = 1; i <= markers.numKeys; i++) {
        var c = markers.keyValue(i).comment;
        if (c && c.indexOf("TW_TEXT:") === 0) return c.substring(8);
    }
    return null;
}

/**
 * إزالة Markers بأنماط معينة
 * @param {Property} markers - خاصية الـ Markers
 * @param {Array} patterns - مصفوفة الأنماط للبحث عنها
 */
function removeMarkers(markers, patterns) {
    if (!markers || !patterns) return;
    for (var i = markers.numKeys; i >= 1; i--) {
        var c = markers.keyValue(i).comment || "";
        for (var j = 0; j < patterns.length; j++) {
            var pat = String(patterns[j] || "");
            if (!pat) continue;
            var isPrefix = (pat.charAt(pat.length - 1) === ":");
            if (isPrefix ? (c.indexOf(pat) === 0) : (c === pat)) {
                markers.removeKey(i);
                break;
            }
        }
    }
}

/**
 * تطبيع التوقيت النسبي ومنع تطابق الماركرز عبر فجوة فريم كاملة (GAP = 0.04s)
 * @param {Object} opts
 * @param {boolean} hasCursor - عند التعطيل لا يتم دفع IN_START خلف BLINK_START
 * @returns {Object}
 */
function txNormalizeTiming(opts, hasCursor) {
    opts = opts || {};
    var defInS = (opts.defaultInStart !== undefined) ? opts.defaultInStart : 2;
    var defInE = (opts.defaultInEnd !== undefined) ? opts.defaultInEnd : 3;
    var inStart = toFiniteNumber(opts.inStart, defInS);
    var inEnd = toFiniteNumber(opts.inEnd, defInE);
    var outStart = toFiniteNumber(opts.outStart, -1);
    var outEnd = toFiniteNumber(opts.outEnd, -1);
    var blinkStart = toFiniteNumber(opts.blinkStart, 1);
    var blinkEnd = toFiniteNumber(opts.blinkEnd, 10);
    var noOut = (opts.noOut === true || opts.outEnable === false);
    var includeBlink = (hasCursor === true);
    var frameStep = txGetCompFrameStep(opts.comp || null, opts.frameDuration);

    blinkStart = Math.max(blinkStart, 0);
    inStart = includeBlink ? Math.max(inStart, blinkStart + frameStep) : Math.max(inStart, 0);
    inEnd = Math.max(inEnd, inStart + frameStep);

    if (!noOut && outStart >= 0 && outEnd >= 0) {
        outStart = Math.max(outStart, inEnd + frameStep);
        outEnd = Math.max(outEnd, outStart + frameStep);
        blinkEnd = Math.max(blinkEnd, outEnd + frameStep);
    } else {
        outStart = -1;
        outEnd = -1;
        noOut = true;
        blinkEnd = Math.max(blinkEnd, inEnd + frameStep);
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

/**
 * قراءة الماركرز من الطبقة بمؤشرات منطقية (تدعم inPoint < 0 وبادئة M_ للحركة)
 * @param {Layer} layer
 * @param {string} [prefix] - "" لماركرز النص أو "M_" لماركرز Motion
 * @returns {Object}
 */
function txReadLayerMarkers(layer, prefix) {
    var pfx = prefix || "";
    var out = {
        inStart: 0, inEnd: 0, outStart: 0, outEnd: 0, blinkStart: 0, blinkEnd: 0,
        absInStart: 0, absInEnd: 0, absOutStart: 0, absOutEnd: 0,
        hasInStart: false, hasInEnd: false, hasOutStart: false, hasOutEnd: false,
        hasBlinkStart: false, hasBlinkEnd: false, hasAny: false
    };
    if (!layer) return out;
    try {
        var markers = layer.property("ADBE Marker");
        if (!markers || markers.numKeys === 0) return out;
        var inPt = (layer.inPoint !== undefined) ? layer.inPoint : 0;
        var kInS = pfx + "IN_START";
        var kInE = pfx + "IN_END";
        var kOutS = pfx + "OUT_START";
        var kOutE = pfx + "OUT_END";
        for (var i = 1; i <= markers.numKeys; i++) {
            var c = markers.keyValue(i).comment || "";
            var absT = markers.keyTime(i);
            var relT = absT - inPt;
            if (c === kInS) { out.inStart = relT; out.absInStart = absT; out.hasInStart = true; out.hasAny = true; }
            else if (c === kInE) { out.inEnd = relT; out.absInEnd = absT; out.hasInEnd = true; out.hasAny = true; }
            else if (c === kOutS) { out.outStart = relT; out.absOutStart = absT; out.hasOutStart = true; out.hasAny = true; }
            else if (c === kOutE) { out.outEnd = relT; out.absOutEnd = absT; out.hasOutEnd = true; out.hasAny = true; }
            else if (!pfx && c === "BLINK_START") { out.blinkStart = relT; out.hasBlinkStart = true; out.hasAny = true; }
            else if (!pfx && c === "BLINK_END") { out.blinkEnd = relT; out.hasBlinkEnd = true; out.hasAny = true; }
        }
    } catch (_eRdMk) {}
    return out;
}

/**
 * المرجع الزمني الموحد للـ Composition: فريم واحد دقيق (comp.frameDuration)
 */
function txGetCompFrameStep(comp, explicitFd) {
    if (explicitFd !== undefined && explicitFd !== null) {
        var efd = Number(explicitFd);
        if (!isNaN(efd) && isFinite(efd) && efd > 0) return efd;
    }
    try {
        if (comp && comp.frameDuration) {
            var fd = Number(comp.frameDuration);
            if (!isNaN(fd) && isFinite(fd) && fd > 0) return fd;
        }
    } catch (_eCfd) {}
    try {
        if (typeof app !== "undefined" && app.project && app.project.activeItem && app.project.activeItem.frameDuration) {
            var afd = Number(app.project.activeItem.frameDuration);
            if (!isNaN(afd) && isFinite(afd) && afd > 0) return afd;
        }
    } catch (_eAfd) {}
    return 1001 / 24000; // افتراضي آمن >= فريم واحد عند 23.976
}

function txSnapTimeToComp(comp, tSec) {
    var step = txGetCompFrameStep(comp);
    var k = tSec >= 0 ? Math.floor((tSec / step) + 0.5 + 1e-12) : Math.ceil((tSec / step) - 0.5 - 1e-12);
    return k * step;
}

function txGetMarkerSafeStep(layer) {
    var compRef = null;
    try { if (layer && layer.containingComp) compRef = layer.containingComp; } catch (_eCr) {}
    return txGetCompFrameStep(compRef);
}

/**
 * استنساخ خصائص MarkerValue المخصّصة (label / duration / chapter / url / frameTarget / cuePointName / protectedRegion)
 * حتى لا تضيع بيانات المستخدم عند تحديث توقيت الماركر
 */
function txCloneOrCreateMarkerValue(existingVal, comment, defaultLabel) {
    var mv = new MarkerValue(comment);
    if (existingVal) {
        try { if (existingVal.duration !== undefined) mv.duration = existingVal.duration; } catch (_eD) {}
        try { if (existingVal.chapter !== undefined) mv.chapter = existingVal.chapter; } catch (_eCh) {}
        try { if (existingVal.url !== undefined) mv.url = existingVal.url; } catch (_eU) {}
        try { if (existingVal.frameTarget !== undefined) mv.frameTarget = existingVal.frameTarget; } catch (_eFt) {}
        try { if (existingVal.cuePointName !== undefined) mv.cuePointName = existingVal.cuePointName; } catch (_eCp) {}
        try { if (existingVal.protectedRegion !== undefined) mv.protectedRegion = existingVal.protectedRegion; } catch (_ePr) {}
        try {
            if (existingVal.label !== undefined && existingVal.label !== null) mv.label = existingVal.label;
            else if (defaultLabel !== undefined) mv.label = defaultLabel;
        } catch (_eLb) {
            if (defaultLabel !== undefined) { try { mv.label = defaultLabel; } catch (_eLb2) {} }
        }
    } else if (defaultLabel !== undefined) {
        try { mv.label = defaultLabel; } catch (_eLb3) {}
    }
    return mv;
}

/**
 * كتابة Marker بأمان تمنع استبداله أو تراكبه داخل نفس الفريم (tol = 0.5 * comp.frameDuration)
 */
function txSetMarkerSafe(markers, absTime, markerVal, layerRef) {
    if (!markers || !markerVal) return;
    var hasRealFd = false;
    var step = 1 / 25;
    try {
        if (layerRef && layerRef.containingComp && layerRef.containingComp.frameDuration) {
            var rfd = Number(layerRef.containingComp.frameDuration);
            if (!isNaN(rfd) && isFinite(rfd) && rfd > 0) { step = rfd; hasRealFd = true; }
        }
    } catch (_eRf) {}
    var t = absTime;
    var k = 0;
    if (hasRealFd) {
        k = absTime >= 0 ? Math.floor((absTime / step) + 0.5 + 1e-12) : Math.ceil((absTime / step) - 0.5 - 1e-12);
        t = k * step;
    }
    var tol = step * 0.5;
    for (var attempt = 0; attempt < 500; attempt++) {
        var collision = false;
        for (var i = 1; i <= markers.numKeys; i++) {
            if (Math.abs(markers.keyTime(i) - t) < tol) {
                var existingComment = "";
                try { existingComment = markers.keyValue(i).comment || ""; } catch (_eMkC) {}
                if (existingComment !== markerVal.comment) {
                    collision = true;
                    break;
                }
            }
        }
        if (!collision) break;
        if (hasRealFd) { k += 1; t = k * step; }
        else { t += step; }
    }
    markers.setValueAtTime(t, markerVal);
    return t;
}

/**
 * كتابة موحّدة وآمنة للماركرز مع عزل نطاق كل نظام (Text vs Blink vs Motion) وحفظ MarkerValue
 * @param {Layer} layer
 * @param {Object} opts - { timing, prefix, includeBlink, clearBlink }
 * @returns {Object|null} الأزمنة النسبية الفعلية بعد حل التصادمات
 */
function txWriteLayerMarkers(layer, opts) {
    if (!layer) return null;
    opts = opts || {};
    var markers = layer.property("ADBE Marker");
    if (!markers) return null;

    var pfx = opts.prefix || "";
    var isMotionScope = (pfx === "M_");
    var inPt = (layer.inPoint !== undefined) ? layer.inPoint : 0;
    var t = opts.timing || opts;

    var clearList = [pfx + "IN_START", pfx + "IN_END", pfx + "OUT_START", pfx + "OUT_END"];
    if (!isMotionScope && (opts.includeBlink || opts.clearBlink)) {
        clearList.push("BLINK_START", "BLINK_END");
    }

    // حفظ خصائص MarkerValue الموجودة قبل الإزالة
    var preserved = {};
    for (var pi = 1; pi <= markers.numKeys; pi++) {
        try {
            var pVal = markers.keyValue(pi);
            if (pVal && pVal.comment) preserved[pVal.comment] = pVal;
        } catch (_ePres) {}
    }

    removeMarkers(markers, clearList);

    var inLabel = isMotionScope ? 10 : 3;
    var outLabel = isMotionScope ? 11 : 1;
    var blinkLabel = 9;
    var placed = { inStart: null, inEnd: null, outStart: null, outEnd: null, blinkStart: null, blinkEnd: null };

    if (!isMotionScope && opts.includeBlink) {
        var mBlinkS = txCloneOrCreateMarkerValue(preserved["BLINK_START"], "BLINK_START", blinkLabel);
        var absBS = txSetMarkerSafe(markers, inPt + t.blinkStart, mBlinkS, layer);
        if (absBS !== undefined) placed.blinkStart = absBS - inPt;
    }

    var mInS = txCloneOrCreateMarkerValue(preserved[pfx + "IN_START"], pfx + "IN_START", inLabel);
    var absIS = txSetMarkerSafe(markers, inPt + t.inStart, mInS, layer);
    if (absIS !== undefined) placed.inStart = absIS - inPt;

    var mInE = txCloneOrCreateMarkerValue(preserved[pfx + "IN_END"], pfx + "IN_END", inLabel);
    var absIE = txSetMarkerSafe(markers, inPt + t.inEnd, mInE, layer);
    if (absIE !== undefined) placed.inEnd = absIE - inPt;

    if (!t.noOut && t.outStart >= 0 && t.outEnd >= 0) {
        var mOutS = txCloneOrCreateMarkerValue(preserved[pfx + "OUT_START"], pfx + "OUT_START", outLabel);
        var absOS = txSetMarkerSafe(markers, inPt + t.outStart, mOutS, layer);
        if (absOS !== undefined) placed.outStart = absOS - inPt;

        var mOutE = txCloneOrCreateMarkerValue(preserved[pfx + "OUT_END"], pfx + "OUT_END", outLabel);
        var absOE = txSetMarkerSafe(markers, inPt + t.outEnd, mOutE, layer);
        if (absOE !== undefined) placed.outEnd = absOE - inPt;
    }

    if (!isMotionScope && opts.includeBlink) {
        var mBlinkE = txCloneOrCreateMarkerValue(preserved["BLINK_END"], "BLINK_END", blinkLabel);
        var absBE = txSetMarkerSafe(markers, inPt + t.blinkEnd, mBlinkE, layer);
        if (absBE !== undefined) placed.blinkEnd = absBE - inPt;
    }
    return placed;
}

/**
 * التحقق مما إذا كانت طبقة تحتوي Motion متزامناً مع ماركرز النص (Sync Mode == 1)
 */
function txIsMotionSyncedToTextMarkers(layer) {
    if (!layer) return false;
    try {
        var fx = layer.property("ADBE Effect Parade");
        if (!fx) return false;
        var mIn = findEffectControl(fx, "Motion In Start");
        var mSync = findEffectControl(fx, "Motion Sync Mode");
        return !!(mIn && mSync && Math.round(mSync.property(1).value) === 1);
    } catch (_eMS) {}
    return false;
}

/**
 * إزالة آمنة لماركرز نطاق معيّن بدون تخريب أنظمة أخرى ما زالت نشطة على الطبقة
 * @param {Layer} layer
 * @param {string} scope - "text" | "blink" | "motion"
 */
function txRemoveMarkersSafe(layer, scope) {
    if (!layer) return;
    var markers = layer.property("ADBE Marker");
    if (!markers) return;

    if (scope === "motion") {
        removeMarkers(markers, ["M_IN_START", "M_IN_END", "M_OUT_START", "M_OUT_END"]);
        return;
    }
    if (scope === "blink") {
        removeMarkers(markers, ["BLINK_START", "BLINK_END"]);
        return;
    }
    if (scope === "text") {
        removeMarkers(markers, ["BLINK_START", "BLINK_END", "TW_TEXT:", "CURSOR_CHAR:"]);
        if (!txIsMotionSyncedToTextMarkers(layer)) {
            removeMarkers(markers, ["IN_START", "IN_END", "OUT_START", "OUT_END"]);
        }
    }
}

// ═══════════════════════════════════════════════════════════════════
// ANIMATOR HELPERS - دوال الـ Animators
// ═══════════════════════════════════════════════════════════════════

/**
 * إزالة Animators بالأسماء
 * @param {PropertyGroup} animators - Text Animators
 * @param {Array} names - مصفوفة أسماء الـ Animators
 */
function removeAnimatorsByName(animators, names) {
    // إزالة من الآخر للأول لتجنب مشاكل الفهرسة
    for (var i = animators.numProperties; i >= 1; i--) {
        try {
            var anim = animators.property(i);
            if (!anim) continue;
            var animName = anim.name;
            for (var j = 0; j < names.length; j++) {
                if (animName === names[j]) { 
                    anim.remove(); 
                    break; 
                }
            }
        } catch(e) {
            // تجاهل الأخطاء عند الإزالة
            _debugLog("[TEXTORO] Error removing animator: " + e.toString());
        }
    }
}

// ═══════════════════════════════════════════════════════════════════
// TEXT HELPERS - دوال النص
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على نص الطبقة
 * API-01: أُعيدت التسمية من getLayerText - كان يتعارض مع دالة المضيف العامة
 * في TypewriterManager بعقد إرجاع مختلف، ولا يوجد مستدعون لها.
 * @param {TextLayer} layer - طبقة النص
 * @returns {string}
 */
function _getTextLayerContent(layer) {
    try {
        var textProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        return textProp.value.text;
    } catch(e) {
        return "";
    }
}

/**
 * تعيين نص الطبقة
 * @param {TextLayer} layer - طبقة النص
 * @param {string} text - النص الجديد
 * @returns {boolean}
 */
function setTextDocumentSafe(textProp, doc, timeOpt) {
    if (!textProp) return;
    if (textProp.numKeys > 0) {
        var t = (timeOpt !== undefined && timeOpt !== null) ? timeOpt : 0;
        textProp.setValueAtTime(t, doc);
    } else {
        textProp.setValue(doc);
    }
}

function setLayerText(layer, text) {
    var textProp = null;
    var wasExpr = false;
    try {
        textProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        if (!textProp) return false;
        try { wasExpr = !!textProp.expressionEnabled; } catch(_eWE) {}
        if (wasExpr) { try { textProp.expressionEnabled = false; } catch(_eOff) {} }
        var t = 0;
        try { if (layer.containingComp) t = layer.containingComp.time; } catch(_eT) {}
        var doc = (textProp.numKeys > 0) ? textProp.valueAtTime(t, true) : textProp.value;
        doc.text = text;
        setTextDocumentSafe(textProp, doc, t);
        return true;
    } catch(e) {
        return false;
    } finally {
        if (wasExpr && textProp) {
            try { textProp.expressionEnabled = true; } catch(_eOn) {}
        }
    }
}

/**
 * فحص جاهزية الطبقة العربية للـ RTL ومحرك Universal Type Engine (للقراءة فقط)
 * يحتفظ بجميع إشارات ParagraphDirection/ComposerEngine داخل Utilities.jsx وفق القانون الثالث
 * @param {TextLayer} textLayer
 * @returns {Object} { isArabic: bool, isRTL: bool, isUniversal: bool, rtlReady: bool }
 */
function inspectLayerRtlReadiness(textLayer) {
    var out = { isArabic: false, isRTL: false, isUniversal: false, rtlReady: true };
    if (!textLayer) return out;
    try {
        var textProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
        if (!textProp) return out;
        var sampleT = 0;
        try { if (textLayer.containingComp) sampleT = textLayer.containingComp.time; } catch(_eSt) {}
        var doc = readPreExpressionTextDoc(textProp, sampleT);
        if (!doc) return out;
        var probe = "";
        try {
            var fxRtl = textLayer.property("ADBE Effect Parade");
            var liveEffRtl = fxRtl ? findEffectControl(fxRtl, "Live Text") : null;
            var isLiveRtl = (!liveEffRtl) || (liveEffRtl.property(1).value >= 0.5);
            var liveDocStr = String(doc.text || "");
            if (isLiveRtl && liveDocStr.length > 0) {
                probe = liveDocStr;
            } else {
                var orig = getOriginalText(textLayer);
                probe = orig ? String(orig) : liveDocStr;
            }
        } catch(_ePr) { probe = String(doc.text || ""); }
        out.isArabic = isArabicText(probe);
        var rtlCode = (typeof ParagraphDirection !== "undefined" && ParagraphDirection.DIRECTION_RIGHT_TO_LEFT !== undefined)
            ? ParagraphDirection.DIRECTION_RIGHT_TO_LEFT : 10213;
        var uniCode = (typeof ComposerEngine !== "undefined" && ComposerEngine.UNIVERSAL_TYPE_ENGINE !== undefined)
            ? ComposerEngine.UNIVERSAL_TYPE_ENGINE : 10413;
        try { out.isRTL = (doc.direction === rtlCode); } catch(_eDr) {}
        try { out.isUniversal = (doc.composerEngine === uniCode); } catch(_eCe) {}
        out.rtlReady = !out.isArabic || (out.isRTL && out.isUniversal);
    } catch(_eAll) {}
    return out;
}

/**
 * الحصول على خصائص النص
 * @param {TextLayer} layer - طبقة النص
 * @returns {Object} text properties
 */
function getTextProperties(layer) {
    try {
        var textProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        var doc = textProp.value;
        
        return {
            text: doc.text,
            font: doc.font,
            fontSize: doc.fontSize,
            fillColor: doc.fillColor,
            strokeColor: doc.strokeColor,
            strokeWidth: doc.strokeWidth,
            tracking: doc.tracking,
            leading: doc.leading,
            justification: doc.justification
        };
    } catch(e) {
        return null;
    }
}

// ═══════════════════════════════════════════════════════════════════
// PATH HELPERS - دوال المسارات
// ═══════════════════════════════════════════════════════════════════

/**
 * تطبيع المسار (forward slashes)
 * @param {string} path - المسار
 * @returns {string} المسار المطبّع
 */
function _normalizePath(path) {
    return path.replace(/\\/g, "/");
}

/**
 * الحصول على مسار الإضافة ديناميكياً
 * @returns {string} مسار جذر الإضافة
 */
var _extPathCache = null;

function getExtensionPath() {
    if (_extPathCache) return _extPathCache;
    // Method 1: From script file location ($.fileName points to index.jsx)
    try {
        var scriptFile = new File($.fileName);
        _debugLog("[TEXTORO] getExtensionPath - $.fileName: " + $.fileName);
        
        if (scriptFile.exists && scriptFile.parent) {
            // $.fileName قد يشير إلى host/index.jsx أو host/modules/Utilities.jsx
            var hostFolder = scriptFile.parent;
            if (hostFolder.name === "modules" && hostFolder.parent) {
                hostFolder = hostFolder.parent;
            }
            var extensionFolder = hostFolder.parent;
            
            _debugLog("[TEXTORO] getExtensionPath - hostFolder: " + hostFolder.fsName);
            _debugLog("[TEXTORO] getExtensionPath - extensionFolder: " + (extensionFolder ? extensionFolder.fsName : "null"));
            
            if (extensionFolder && extensionFolder.exists) {
                var path = _normalizePath(extensionFolder.fsName) + "/";
                if ((new Folder(path + "config")).exists) {
                    _debugLog("[TEXTORO] getExtensionPath - returning: " + path);
                    _extPathCache = path;
                    return path;
                }
            }
        }
    } catch(e) {
        _debugLog("[TEXTORO] getExtensionPath Method 1 error: " + e.toString());
    }
    
    // Method 2: Try to find from #include path (index.jsx location)
    try {
        // In CEP, we can try to find the extension folder from known structure
        var scriptPath = $.fileName;
        if (scriptPath && scriptPath.indexOf("host") !== -1) {
            // Extract path up to and including TEXTORO folder
            var parts = scriptPath.replace(/\\/g, "/").split("/");
            var textoroIndex = -1;
            for (var p = 0; p < parts.length; p++) {
                if (parts[p] === "TEXTORO") {
                    textoroIndex = p;
                    break;
                }
            }
            if (textoroIndex !== -1) {
                var basePath = parts.slice(0, textoroIndex + 1).join("/") + "/";
                var testFolder = new Folder(basePath);
                if (testFolder.exists) {
                    _debugLog("[TEXTORO] getExtensionPath Method 2 - returning: " + basePath);
                    _extPathCache = basePath;
                    return basePath;
                }
            }
        }
    } catch(e) {
        _debugLog("[TEXTORO] getExtensionPath Method 2 error: " + e.toString());
    }
    
    // Method 3: Platform-specific fallbacks
    var platform = $.os.indexOf("Windows") !== -1 ? "win" : "mac";
    _debugLog("[TEXTORO] getExtensionPath - trying platform fallbacks for: " + platform);
    
    if (platform === "win") {
        var winPaths = [
            _normalizePath(Folder.userData.fsName) + "/Adobe/CEP/extensions/TEXTORO/",
            "C:/Program Files (x86)/Common Files/Adobe/CEP/extensions/TEXTORO/",
            "C:/Program Files/Common Files/Adobe/CEP/extensions/TEXTORO/"
        ];
        for (var i = 0; i < winPaths.length; i++) {
            _debugLog("[TEXTORO] getExtensionPath - checking: " + winPaths[i]);
            var folder = new Folder(winPaths[i]);
            if (folder.exists) {
                _debugLog("[TEXTORO] getExtensionPath - found: " + winPaths[i]);
                _extPathCache = winPaths[i];
                return winPaths[i];
            }
        }
    } else {
        var macPaths = [
            "~/Library/Application Support/Adobe/CEP/extensions/TEXTORO/",
            "/Library/Application Support/Adobe/CEP/extensions/TEXTORO/"
        ];
        for (var j = 0; j < macPaths.length; j++) {
            _debugLog("[TEXTORO] getExtensionPath - checking: " + macPaths[j]);
            var folder = new Folder(macPaths[j]);
            if (folder.exists) {
                _debugLog("[TEXTORO] getExtensionPath - found: " + macPaths[j]);
                _extPathCache = macPaths[j];
                return macPaths[j];
            }
        }
    }
    
    _debugLog("[TEXTORO] getExtensionPath - WARNING: No valid path found!");
    return "";
}

// ═══════════════════════════════════════════════════════════════════
// SAFE JSON PARSING - تحليل JSON الآمن
// ═══════════════════════════════════════════════════════════════════

/**
 * تحليل JSON بشكل آمن
 * @param {string} str - نص JSON
 * @param {*} defaultVal - القيمة الافتراضية عند الفشل
 * @returns {*} الكائن المحلل أو القيمة الافتراضية
 */
function safeJSONParse(str, defaultVal) {
    if (str === null || str === undefined) {
        return defaultVal !== undefined ? defaultVal : {};
    }
    if (typeof str !== 'string') {
        _debugLog("[TEXTORO] safeJSONParse: Expected string, got " + typeof str);
        return defaultVal !== undefined ? defaultVal : {};
    }
    if (str.replace(/\s/g, '') === '') {
        return defaultVal !== undefined ? defaultVal : {};
    }
    try {
        return JSON.parse(str);
    } catch(e) {
        _debugLog("[TEXTORO] JSON parse error: " + e.toString());
        _debugLog("[TEXTORO] Input preview: " + str.substring(0, 100));
        return defaultVal !== undefined ? defaultVal : {};
    }
}

_debugLog("[TEXTORO] Utilities module loaded!");

// علامة تثبت أن الوحدة تم تحميلها
var UTILITIES_MODULE_LOADED = true;
var UTILITIES_MODULE_VERSION = "1.2.0";

// ═══════════════════════════════════════════════════════════════════
// ID SYSTEM - نظام المعرفات الذكية
// ═══════════════════════════════════════════════════════════════════
// Layer Name: tx_abc123_T, tx_abc123_B, tx_abc123_TB
// Layer Comment: النص الأصلي (للـ Typewriter)
// Box Name: tx_abc123_Box
// ═══════════════════════════════════════════════════════════════════

/**
 * إنشاء معرف فريد أساسي
 * @returns {string} - معرف مثل "tx_m5k8j2abc"
 */
function generateBaseId() {
    return "tx_" + (new Date()).getTime().toString(36) + Math.random().toString(36).substring(2, 6);
}

/**
 * تحليل اسم الطبقة للحصول على المعرف الأساسي والـ flags
 * @param {string} layerName - اسم الطبقة مثل "tx_abc123_TB"
 * @returns {Object} - {baseId: "tx_abc123", hasT: bool, hasB: bool, isTextoro: bool}
 */
function parseLayerName(layerName) {
    if (!layerName || layerName.indexOf("tx_") !== 0) {
        return { baseId: null, hasT: false, hasB: false, hasM: false, isTextoro: false };
    }
    
    var hasT = false, hasB = false, hasM = false;
    var baseId = layerName;
    var match = layerName.match(/_([TBM]+)$/);
    if (match) {
        var flags = match[1];
        hasT = flags.indexOf("T") !== -1;
        hasB = flags.indexOf("B") !== -1;
        hasM = flags.indexOf("M") !== -1;
        baseId = layerName.substring(0, layerName.length - match[0].length);
    }
    
    return { baseId: baseId, hasT: hasT, hasB: hasB, hasM: hasM, isTextoro: true };
}

/**
 * بناء اسم الطبقة من الأجزاء
 */
function buildLayerName(baseId, hasT, hasB, hasM) {
    var flags = "";
    if (hasT) flags += "T";
    if (hasB) flags += "B";
    if (hasM) flags += "M";
    return flags ? (baseId + "_" + flags) : baseId;
}

/**
 * الحصول على المعرف الأساسي من الطبقة
 */
function getBaseId(layer) {
    var parsed = parseLayerName(layer.name);
    return parsed.baseId;
}

/**
 * الحصول على النص الأصلي من Layer Comment
 */
function getOriginalText(layer) {
    var comment = layer.comment;
    if (!comment || comment.indexOf("TEXTORO_TEXT:") !== 0) return null;
    return comment.substring(13);
}

/**
 * تخزين النص الأصلي في Layer Comment
 */
function setOriginalText(layer, text) {
    layer.comment = "TEXTORO_TEXT:" + text;
}

/**
 * مسح النص الأصلي من Layer Comment
 */
function clearOriginalText(layer) {
    if (layer.comment && layer.comment.indexOf("TEXTORO_TEXT:") === 0) {
        layer.comment = "";
    }
}

/**
 * تحديث اسم الطبقة مع الـ flags المناسبة
 */
function updateLayerFlags(layer, addT, addB, addM) {
    var parsed = parseLayerName(layer.name);
    var baseId = parsed.isTextoro ? parsed.baseId : generateBaseId();
    var hasT = parsed.hasT || !!addT;
    var hasB = parsed.hasB || !!addB;
    var hasM = parsed.hasM || !!addM;
    layer.name = buildLayerName(baseId, hasT, hasB, hasM);
    return baseId;
}

/**
 * إزالة flag من اسم الطبقة
 */
function removeLayerFlag(layer, flagToRemove, originalName) {
    var parsed = parseLayerName(layer.name);
    if (!parsed.isTextoro) return;
    
    var hasT = flagToRemove === "T" ? false : parsed.hasT;
    var hasB = flagToRemove === "B" ? false : parsed.hasB;
    var hasM = flagToRemove === "M" ? false : parsed.hasM;
    
    if (!hasT && !hasB && !hasM) {
        layer.name = originalName ? originalName : parsed.baseId;
    } else {
        layer.name = buildLayerName(parsed.baseId, hasT, hasB, hasM);
    }
}

/**
 * الحصول على حالة التأثيرات من اسم الطبقة
 */
function getLayerStatus(layer) {
    var parsed = parseLayerName(layer.name);
    return { 
        hasTypewriter: parsed.hasT, 
        hasBox: parsed.hasB, 
        hasMotion: parsed.hasM,
        isFree: !parsed.hasT && !parsed.hasB && !parsed.hasM,
        isTextoro: parsed.isTextoro
    };
}

/**
 * البحث عن طبقة Box بالـ ID الأساسي
 */
function findBoxLayerById(comp, baseId) {
    var boxName = baseId + "_Box";
    for (var i = 1; i <= comp.numLayers; i++) {
        if (comp.layer(i).name === boxName) return comp.layer(i);
    }
    return null;
}

/**
 * مسح واحد O(N) يبني خريطة ربط طبقات النصوص بطبقات الصناديق المقترنة (textLayer.index -> boxLayer)
 * بأولوية: Parented > Target Text > baseId > الاسم القديم
 */
function buildBoxLayerMap(comp) {
    var byTextIdx = {};
    var byBaseName = {};
    if (!comp) return { byTextIdx: byTextIdx, byBaseName: byBaseName };
    var i, lyr;
    for (i = 1; i <= comp.numLayers; i++) {
        try {
            lyr = comp.layer(i);
            if (!lyr || !lyr.name || lyr.name.indexOf("_Box") === -1) continue;
            if (lyr.parent && lyr.parent.index) {
                if (!byTextIdx[lyr.parent.index]) byTextIdx[lyr.parent.index] = lyr;
            } else {
                var fx = lyr.property("ADBE Effect Parade");
                var tt = fx ? findEffectControl(fx, "Target Text") : null;
                if (tt && tt.property(1)) {
                    var tIdx = Math.round(Number(tt.property(1).value) || 0);
                    if (tIdx >= 1 && !byTextIdx[tIdx]) byTextIdx[tIdx] = lyr;
                }
                if (!byBaseName[lyr.name]) byBaseName[lyr.name] = lyr;
            }
        } catch (_eBM) {}
    }
    return {
        byTextIdx: byTextIdx,
        byBaseName: byBaseName,
        getForLayer: function(textLayer) {
            if (!textLayer) return null;
            if (byTextIdx[textLayer.index]) return byTextIdx[textLayer.index];
            var baseId = getBaseId(textLayer);
            if (baseId && byBaseName[baseId + "_Box"]) return byBaseName[baseId + "_Box"];
            if (byBaseName[textLayer.name + "_Box"]) return byBaseName[textLayer.name + "_Box"];
            return null;
        }
    };
}

// ═══════════════════════════════════════════════════════════════════
// ATOMIC FILE I/O WITH NTFS RECOVERY JOURNAL (PRE-005)
// ═══════════════════════════════════════════════════════════════════

function _getFileBaseName(filePath) {
    var s = String(filePath || "");
    var idx = Math.max(s.lastIndexOf("/"), s.lastIndexOf("\\"));
    return idx >= 0 ? s.substring(idx + 1) : s;
}

/**
 * استعادة آمنة في حالة توقف الكتابة الذرية سابقاً بين مرحلتي rename على Windows/NTFS
 */
function _recoverAtomicFile(targetFile) {
    if (!targetFile) return false;
    var basePath = targetFile.fsName || targetFile.fullName;
    if (!basePath) return false;
    var targetName = _getFileBaseName(basePath);
    var bakFile = new File(basePath + ".bak");
    var tmpFile = new File(basePath + ".tmp");
    var journalFile = new File(basePath + ".journal");
    try {
        if (!targetFile.exists && bakFile.exists) {
            if (bakFile.rename(targetName)) {
                try { if (tmpFile.exists) tmpFile.remove(); } catch(_eT) {}
                try { if (journalFile.exists) journalFile.remove(); } catch(_eJ) {}
                return true;
            }
            return false;
        }
        // تنظيف بقايا سابقة إذا كان الملف الأصلي سليماً
        if (targetFile.exists && journalFile.exists) {
            try { if (tmpFile.exists) tmpFile.remove(); } catch(_eT2) {}
            try { if (bakFile.exists) bakFile.remove(); } catch(_eB2) {}
            try { journalFile.remove(); } catch(_eJ2) {}
        }
        return targetFile.exists;
    } catch(_eRec) {
        return false;
    }
}

/**
 * كتابة JSON ذرية حقيقية: .tmp -> تحقق من write() والـ JSON -> .journal -> .bak -> rename -> تنظيف
 * تحافظ على النسخة الأصلية سليمة عند أي فشل جزئي.
 */
function _atomicWriteJsonFile(targetFile, dataObj) {
    if (!targetFile) return false;
    // Guard against accidental double-stringify (passing an already-serialized JSON string)
    if (!dataObj || typeof dataObj !== "object") return false;
    var basePath = targetFile.fsName || targetFile.fullName;
    if (!basePath) return false;
    var targetName = _getFileBaseName(basePath);
    var tmpFile = new File(basePath + ".tmp");
    var bakFile = new File(basePath + ".bak");
    var journalFile = new File(basePath + ".journal");

    var payload = "";
    try {
        payload = JSON.stringify(dataObj, null, 2);
        if (!payload || payload.length < 2) return false;
    } catch(_eSer) {
        return false;
    }

    // 1. الكتابة إلى .tmp مع التحقق الصارم من نتيجة write() وطول الملف وصحة JSON
    try {
        tmpFile.encoding = "UTF-8";
        if (!tmpFile.open("w")) return false;
        var writeOk = tmpFile.write(payload);
        tmpFile.close();
        if (writeOk === false || !tmpFile.exists || tmpFile.length <= 0) {
            try { tmpFile.remove(); } catch(_eRm1) {}
            return false;
        }
        tmpFile.encoding = "UTF-8";
        if (!tmpFile.open("r")) {
            try { tmpFile.remove(); } catch(_eRm2) {}
            return false;
        }
        var verifyRaw = tmpFile.read();
        tmpFile.close();
        if (safeJSONParse(verifyRaw, null) === null) {
            try { tmpFile.remove(); } catch(_eRm3) {}
            return false;
        }
    } catch(_eTmp) {
        try { if (tmpFile.exists) tmpFile.remove(); } catch(_eRm4) {}
        return false;
    }

    // 2. تسجيل Journal قبل مرحلة التبديل
    try {
        journalFile.encoding = "UTF-8";
        if (journalFile.open("w")) {
            journalFile.write("COMMITTING:" + targetName);
            journalFile.close();
        }
    } catch(_eJrn) {}

    // 3. نسخ احتياطي آمن للملف الحالي قبل التبديل (لأن ExtendScript File.rename يفشل إن وُجد الهدف)
    var hadOriginal = false;
    try {
        if (bakFile.exists) bakFile.remove();
        if (targetFile.exists) {
            if (!targetFile.rename(targetName + ".bak")) {
                try { if (tmpFile.exists) tmpFile.remove(); } catch(_eC1) {}
                try { if (journalFile.exists) journalFile.remove(); } catch(_eC2) {}
                return false;
            }
            hadOriginal = true;
        }
        // 4. اعتماد .tmp كملف نهائي
        if (!tmpFile.rename(targetName)) {
            // استعادة فورية للملف الأصلي من .bak عند فشل rename
            if (hadOriginal && bakFile.exists) {
                try { bakFile.rename(targetName); } catch(_eRb) {}
            }
            try { if (tmpFile.exists) tmpFile.remove(); } catch(_eC3) {}
            try { if (journalFile.exists) journalFile.remove(); } catch(_eC4) {}
            return false;
        }
        // 5. نجاح الاعتماد: حذف .bak و .journal
        try { if (bakFile.exists) bakFile.remove(); } catch(_eC5) {}
        try { if (journalFile.exists) journalFile.remove(); } catch(_eC6) {}
        return true;
    } catch(_eCommit) {
        // Re-instantiate File(basePath) because targetFile.rename() mutates targetFile's path in-place!
        var freshTarget = new File(basePath);
        if (hadOriginal && !freshTarget.exists && bakFile.exists) {
            try { bakFile.rename(targetName); } catch(_eRb2) {}
        }
        return false;
    }
}
