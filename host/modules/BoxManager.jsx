/**
 * TEXTORO - Box Manager Module
 * إدارة تأثير الصندوق
 * v1.5.0 - ControllerManager Integration with Smart Fallback
 * 
 * Dependencies: Config.jsx, Utilities.jsx, ControllerManager.jsx, ExpressionLoader.jsx
 * 
 * Changes in v1.5.0:
 * - Smart integration with ControllerManager
 * - Checks if createControllersFromRegistry succeeds, falls back to direct creation if not
 * - Better error logging for debugging
 * 
 * ملاحظة: BOX_CONFIG موجود في Config.jsx
 * ملاحظة: دوال Layer ID System موجودة في Utilities.jsx
 */

// Module load flag for verification
var BOXMANAGER_MODULE_LOADED = true;

_debugLog("[TEXTORO] Loading BoxManager module...");

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});


// ═══════════════════════════════════════════════════════════════════
// LAYER ID SYSTEM - الدوال موجودة في Utilities.jsx
// generateBaseId, parseLayerName, buildLayerName, getBaseId,
// updateLayerFlags, removeLayerFlag, getLayerStatus, findBoxLayerById
// ═══════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════
// LAYER TEXT STORAGE - تخزين النص الأصلي
// Note: getOriginalText, setOriginalText, clearOriginalText are in Utilities.jsx
// ═══════════════════════════════════════════════════════════════════

/**
 * جلب جميع طبقات TEXTORO في الـ Composition
 */
function getAllTextoroLayers(comp) {
    var result = [];
    for (var i = 1; i <= comp.numLayers; i++) {
        var layer = comp.layer(i);
        if (layer instanceof TextLayer) {
            var parsed = parseLayerName(layer.name);
            if (parsed.isTextoro) {
                result.push(layer);
            }
        }
    }
    return result;
}

// ═══════════════════════════════════════════════════════════════════
// BOX PUBLIC API - الواجهة العامة
// ═══════════════════════════════════════════════════════════════════

/**
 * إنشاء Box ديناميكي حول طبقة نصية
 */
function createBox(optsJSON) {
    var undoStarted = false; // F-05: نمط موحد يمنع إغلاق مجموعة Undo لم تُفتح
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");

        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");

        var textLayer = getSelectedTextLayer(comp);
        if (!textLayer) return error("Select a text layer");
        if (textLayer.locked) return error("Selected text layer is locked");

        app.beginUndoGroup("TEXTORO - Create Box");
        undoStarted = true;

        _removeBox(textLayer, comp);
        _createBox(textLayer, comp, opts);
        try { textLayer.selected = true; } catch(_eSelB) {}

        app.endUndoGroup();
        undoStarted = false;
        return success("Box created successfully!");

    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * إزالة Box
 */
function removeBox() {
    var undoStarted = false; // F-05
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");

        var textLayer = getSelectedTextLayer(comp);
        if (!textLayer) return error("Select a text layer");
        if (textLayer.locked) return error("Selected text layer is locked");

        app.beginUndoGroup("TEXTORO - Remove Box");
        undoStarted = true;
        _removeBox(textLayer, comp);
        app.endUndoGroup();
        undoStarted = false;

        return success("Box removed successfully");

    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * التحقق من وجود Box
 */
function hasBox(layer, comp) {
    if (!layer || !comp) return false;

    if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] hasBox called - layer: " + layer.name);

    // Method 1: التحقق من اسم الطبقة (الطريقة الجديدة)
    var status = getLayerStatus(layer);
    if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] hasBox - status.hasBox: " + status.hasBox);
    if (status.hasBox) {
        var baseId = getBaseId(layer);
        var boxLayer = findBoxLayerById(comp, baseId);
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] hasBox - baseId: " + baseId + ", boxLayer found: " + (boxLayer ? "yes" : "no"));
        if (baseId && boxLayer) return true;
    }
    
    // Method 2: التحقق من وجود Effect Controls للـ Box + طبقة صندوق فعلية
    var fx = layer.property("ADBE Effect Parade");
    if (fx) {
        var fxMap = (typeof getEffectControlMap === "function") ? getEffectControlMap(fx) : null;
        var paddingLeft = fxMap ? findEffectControlFast(fxMap, "Padding Left") : findEffectControl(fx, "Padding Left");
        var fillOpacity = fxMap ? findEffectControlFast(fxMap, "Fill Opacity") : findEffectControl(fx, "Fill Opacity");
        if (paddingLeft && fillOpacity) {
            // F-09: Effect Controls وحدها لا تثبت وجود الصندوق - نبحث عن الشيب لاير فعلياً
            var guessBaseId = getBaseId(layer);
            for (var i = 1; i <= comp.numLayers; i++) {
                var l = comp.layer(i);
                if (l.parent === layer && l.name.indexOf("_Box") !== -1) {
                    return true;
                }
                if (guessBaseId && l.name.indexOf(guessBaseId + "_Box") !== -1) {
                    return true;
                }
            }
            // F-09: تحكمات بلا طبقة = صندوق شبح (حُذف الشيب لاير يدوياً)
            if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] hasBox - ghost box detected (controls without shape layer)");
            return false;
        }
    }
    
    // Method 3: التوافق مع الطبقات القديمة
    var parsed = parseLayerName(layer.name);
    if (!parsed.isTextoro) {
        var oldBoxName = layer.name + "_Box";
        for (var j = 1; j <= comp.numLayers; j++) {
            var ol = comp.layer(j);
            if (ol.name === oldBoxName && ol.parent === layer) {
                if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] hasBox - Found old-style box: " + ol.name);
                return true;
            }
        }
    }
    
    if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] hasBox - No box found");
    return false;
}

// ═══════════════════════════════════════════════════════════════════
// BOX INTERNAL - CREATE
// ═══════════════════════════════════════════════════════════════════

/**
 * قياس أبعاد النص الكامل بدقة حتى عند وجود حركة Typewriter
 * يمنع اقتطاع الصندوق أو أخذ أبعاد لحظية فارغة عند الزمن 0
 */
function _getFullTextRect(textLayer, comp) {
    var sampleTime = textLayer.inPoint;
    var foundHoldTime = false;
    var isRev = 0;
    try {
        var fx = textLayer.property("ADBE Effect Parade");
        var revCtrl = fx ? findEffectControl(fx, "TW Reverse") : null;
        if (revCtrl) isRev = revCtrl.property(1).value ? 1 : 0;
    } catch(_eRev) {}
    
    // 1. فحص markers للطبقة للبحث عن زمن اكتمال النص (مع دعم inPoint < 0)
    try {
        if (typeof txReadLayerMarkers === "function") {
            var mk = txReadLayerMarkers(textLayer, "");
            if (isRev == 1) {
                if (mk.hasInStart) {
                    sampleTime = mk.absInStart;
                    foundHoldTime = true;
                }
            } else if (mk.hasInEnd) {
                sampleTime = (mk.hasOutStart && mk.absOutStart > mk.absInEnd) ? (mk.absInEnd + mk.absOutStart) / 2 : (mk.absInEnd + 0.1);
                foundHoldTime = true;
            }
        } else {
            var markers = textLayer.property("ADBE Marker");
            if (markers && markers.numKeys > 0) {
                var inStart = 0, inEnd = 0, outStart = 0;
                var hasIS = false, hasIE = false, hasOS = false;
                for (var i = 1; i <= markers.numKeys; i++) {
                    var c = markers.keyValue(i).comment;
                    var mt = markers.keyTime(i);
                    if (c === "IN_START") { inStart = mt; hasIS = true; }
                    if (c === "IN_END") { inEnd = mt; hasIE = true; }
                    if (c === "OUT_START") { outStart = mt; hasOS = true; }
                }
                if (isRev == 1) {
                    if (hasIS) {
                        sampleTime = inStart;
                        foundHoldTime = true;
                    }
                } else if (hasIE) {
                    sampleTime = (hasOS && outStart > inEnd) ? (inEnd + outStart) / 2 : (inEnd + 0.1);
                    foundHoldTime = true;
                }
            }
        }
    } catch(e) {}
    
    // 2. إذا لم نجد marker مناسباً، نستخدم زمن الـ Comp الحالي
    if (!foundHoldTime && comp) {
        sampleTime = comp.time;
    }
    
    var rect = textLayer.sourceRectAtTime(sampleTime, false);
    
    // 3. تحصين: إذا كان العرض صغيراً جداً (احتمال أن النص فارغ عند زمن العينة)، نجرب أزمنة بديلة
    if (rect.width <= 20) {
        var layerDur = Math.max(0.1, (textLayer.outPoint || 10) - (textLayer.inPoint || 0));
        var altTimes = [
            (comp ? comp.time : 0),
            textLayer.inPoint + layerDur / 2,
            textLayer.inPoint + 2,
            textLayer.inPoint + 1,
            textLayer.inPoint + 0.1,
            textLayer.inPoint,
            0
        ];
        for (var j = 0; j < altTimes.length; j++) {
            try {
                var altRect = textLayer.sourceRectAtTime(altTimes[j], false);
                if (altRect.width > rect.width) {
                    rect = altRect;
                }
            } catch(e) {}
        }
    }
    
    return rect;
}

function _createBox(textLayer, comp, opts) {
    var baseId = updateLayerFlags(textLayer, false, true);
    
    var shapeLayer = comp.layers.addShape();
    shapeLayer.name = baseId + "_Box";
    shapeLayer.label = BOX_CONFIG.LABEL_BOX;
    
    // دعم الطبقات ثلاثية الأبعاد قبل الربط أو تحديد الموضع
    try {
        if (textLayer.threeDLayer) shapeLayer.threeDLayer = true;
    } catch(e3d) {}

    // ربط الـ Box بطبقة النص أو عبر Target Text Layer Control (دون المساس بـ layer.comment)
    var is3D = false;
    try { is3D = !!shapeLayer.threeDLayer; } catch(_e3) {}
    if (opts.parentToText !== false) {
        try {
            shapeLayer.parent = textLayer;
            // إعادة ضبط التحويل المحلي بالكامل لإلغاء التحويل العكسي الذي يحقنه AE عند Parenting
            // دون فرض إزاحة Z عشوائية (Z=0 يحافظ على ترتيب الطبقات وتطابق الكاميرا)
            try { shapeLayer.transform.anchorPoint.setValue(is3D ? [0, 0, 0] : [0, 0]); } catch(_eAP) {}
            try { shapeLayer.transform.position.setValue(is3D ? [0, 0, 0] : [0, 0]); } catch(_ePos) {}
            try { shapeLayer.transform.scale.setValue(is3D ? [100, 100, 100] : [100, 100]); } catch(_eSc) {}
            if (is3D) {
                try { shapeLayer.transform.orientation.setValue([0, 0, 0]); } catch(_eOr) {}
                try { shapeLayer.transform.xRotation.setValue(0); } catch(_eXR) {}
                try { shapeLayer.transform.yRotation.setValue(0); } catch(_eYR) {}
                try { shapeLayer.transform.zRotation.setValue(0); } catch(_eZR) {}
            } else {
                try { shapeLayer.transform.rotation.setValue(0); } catch(_eRt) {}
            }
            if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Box parented to: " + textLayer.name);
        } catch(e) {
            _debugLog("[TEXTORO] ERROR: Could not parent box: " + e.toString());
        }
    } else {
        try {
            var shapeFx = shapeLayer.property("ADBE Effect Parade");
            var targetCtrl = shapeFx.addProperty("ADBE Layer Control");
            targetCtrl.name = "Target Text";
            targetCtrl.property(1).setValue(textLayer.index);
            // تتبّع موقع ومقياس ودوران النص في World/Comp Space عبر toWorld (3D) و toComp (2D)
            shapeLayer.transform.anchorPoint.setValue(is3D ? [0, 0, 0] : [0, 0]);
            var srcResUnp = 'var _src = null; try { _src = effect("Target Text")(1); if (_src && !_src.name && _src.value) _src = _src.value; } catch(e) {}\n';
            shapeLayer.transform.position.expression =
                srcResUnp +
                'if (_src && _src.name != "") {\n' +
                '    if (value.length > 2) {\n' +
                '        var _pw = _src.toWorld([0, 0, 0]);\n' +
                '        [_pw[0], _pw[1], _pw.length > 2 ? _pw[2] : 0];\n' +
                '    } else {\n' +
                '        var _pc = _src.toComp([0, 0]);\n' +
                '        [_pc[0], _pc[1]];\n' +
                '    }\n' +
                '} else { value; }';
            if (is3D) {
                shapeLayer.transform.scale.expression =
                    srcResUnp +
                    'if (_src && _src.name != "") {\n' +
                    '    var _o = _src.toWorld([0, 0, 0]);\n' +
                    '    var _vx = sub(_src.toWorld([1, 0, 0]), _o);\n' +
                    '    var _vy = sub(_src.toWorld([0, 1, 0]), _o);\n' +
                    '    var _vz = sub(_src.toWorld([0, 0, 1]), _o);\n' +
                    '    var _det = dot(cross(_vx, _vy), _vz);\n' +
                    '    [length(_vx) * 100, length(_vy) * 100, (_det < 0 ? -1 : 1) * length(_vz) * 100];\n' +
                    '} else { value; }';
                shapeLayer.transform.orientation.expression =
                    srcResUnp +
                    'if (_src && _src.name != "") {\n' +
                    '    var _o = _src.toWorld([0, 0, 0]);\n' +
                    '    var _vx = sub(_src.toWorld([1, 0, 0]), _o);\n' +
                    '    var _vy = sub(_src.toWorld([0, 1, 0]), _o);\n' +
                    '    var _vz = sub(_src.toWorld([0, 0, 1]), _o);\n' +
                    '    var _lx = length(_vx), _ly = length(_vy), _lz = length(_vz);\n' +
                    '    if (_lx > 1e-6 && _ly > 1e-6 && _lz > 1e-6) {\n' +
                    '        var _u = div(_vx, _lx);\n' +
                    '        var _v = div(_vy, _ly);\n' +
                    '        var _det = dot(cross(_vx, _vy), _vz);\n' +
                    '        var _w = div(_vz, (_det < 0 ? -_lz : _lz));\n' +
                    '        var _sb = clamp(_w[0], -1, 1);\n' +
                    '        var _b = Math.asin(_sb);\n' +
                    '        var _cb = Math.cos(_b);\n' +
                    '        var _a, _c;\n' +
                    '        if (Math.abs(_cb) > 1e-5) {\n' +
                    '            _c = -Math.atan2(_v[0], _u[0]);\n' +
                    '            _a = -Math.atan2(_w[1], _w[2]);\n' +
                    '        } else {\n' +
                    '            _a = (_sb < 0 ? -1 : 1) * Math.atan2(_u[1], _v[1]);\n' +
                    '            _c = 0;\n' +
                    '        }\n' +
                    '        [radiansToDegrees(_a), radiansToDegrees(_b), radiansToDegrees(_c)];\n' +
                    '    } else { value; }\n' +
                    '} else { value; }';
                try { shapeLayer.transform.xRotation.setValue(0); } catch(_eUxr) {}
                try { shapeLayer.transform.yRotation.setValue(0); } catch(_eUyr) {}
                try { shapeLayer.transform.zRotation.setValue(0); } catch(_eUzr) {}
            } else {
                shapeLayer.transform.scale.expression =
                    srcResUnp +
                    'if (_src && _src.name != "") {\n' +
                    '    var _o = _src.toComp([0, 0]);\n' +
                    '    var _vx = sub(_src.toComp([1, 0]), _o);\n' +
                    '    var _vy = sub(_src.toComp([0, 1]), _o);\n' +
                    '    var _det = _vx[0] * _vy[1] - _vx[1] * _vy[0];\n' +
                    '    [length(_vx) * 100, (_det < 0 ? -1 : 1) * length(_vy) * 100];\n' +
                    '} else { value; }';
                shapeLayer.transform.rotation.expression =
                    srcResUnp +
                    'if (_src && _src.name != "") {\n' +
                    '    var _o = _src.toComp([0, 0]);\n' +
                    '    var _vx = sub(_src.toComp([1, 0]), _o);\n' +
                    '    radiansToDegrees(Math.atan2(_vx[1], _vx[0]));\n' +
                    '} else { value; }';
            }
            if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Box created unparented via Target Text Layer Control");
        } catch(e) {}
    }
    
    var fx = textLayer.property("ADBE Effect Parade");
    var textRect = _getFullTextRect(textLayer, comp);
    
    // ─────────────────────────────────────────────────────────────
    // Effect Controls - استخدام ControllerManager مع Fallback ذكي
    // ─────────────────────────────────────────────────────────────
    if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Creating box controllers...");
    
    // تحضير القيم للـ Controllers - C-05: الافتراضيات من BOX_CONFIG.DEFAULTS
    var controllerValues = {
        // Padding
        "Padding Left": (opts.paddingLeft != null) ? opts.paddingLeft : BOX_CONFIG.DEFAULTS.PADDING_H,
        "Padding Right": (opts.paddingRight != null) ? opts.paddingRight : BOX_CONFIG.DEFAULTS.PADDING_H,
        "Padding Top": (opts.paddingTop != null) ? opts.paddingTop : BOX_CONFIG.DEFAULTS.PADDING_V,
        "Padding Bottom": (opts.paddingBottom != null) ? opts.paddingBottom : BOX_CONFIG.DEFAULTS.PADDING_V,
        // Stroke
        "Stroke Width": (opts.strokeWidth != null) ? opts.strokeWidth : BOX_CONFIG.DEFAULTS.STROKE_WIDTH,
        "Stroke Opacity": (opts.strokeOpacity != null) ? opts.strokeOpacity : BOX_CONFIG.DEFAULTS.OPACITY,
        "Stroke Color": opts.strokeColor || BOX_CONFIG.DEFAULTS.STROKE_COLOR,
        "Stroke Top": (opts.strokeTop !== undefined && opts.strokeTop !== null) ? (opts.strokeTop !== false && opts.strokeTop !== 0) : true,
        "Stroke Right": (opts.strokeRight !== undefined && opts.strokeRight !== null) ? (opts.strokeRight !== false && opts.strokeRight !== 0) : true,
        "Stroke Bottom": (opts.strokeBottom !== undefined && opts.strokeBottom !== null) ? (opts.strokeBottom !== false && opts.strokeBottom !== 0) : true,
        "Stroke Left": (opts.strokeLeft !== undefined && opts.strokeLeft !== null) ? (opts.strokeLeft !== false && opts.strokeLeft !== 0) : true,
        "Stroke Align": (opts.strokeAlign != null) ? opts.strokeAlign : BOX_CONFIG.DEFAULTS.STROKE_ALIGN,
        "Stroke Cap": (opts.strokeCap != null) ? opts.strokeCap : BOX_CONFIG.DEFAULTS.STROKE_CAP,
        "Stroke Join": (opts.strokeJoin != null) ? opts.strokeJoin : BOX_CONFIG.DEFAULTS.STROKE_JOIN,
        "Stroke Dash": (opts.strokeDash != null) ? opts.strokeDash : 0,
        "Stroke Gap": (opts.strokeGap != null) ? opts.strokeGap : 0,
        // Fill & Master Opacity
        "Box Opacity": (opts.boxOpacity != null) ? opts.boxOpacity : BOX_CONFIG.DEFAULTS.OPACITY,
        "Fill Opacity": (opts.fillOpacity != null) ? opts.fillOpacity : BOX_CONFIG.DEFAULTS.OPACITY,
        "Fill Color": opts.fillColor || BOX_CONFIG.DEFAULTS.FILL_COLOR,
        // Trim
        "Trim Start": (opts.trimStart != null) ? opts.trimStart : 0,
        "Trim End": (opts.trimEnd != null) ? opts.trimEnd : 100,
        "Trim Offset": (opts.trimOffset != null) ? opts.trimOffset : 0,
        "Path Offset": (opts.pathOffset != null) ? opts.pathOffset : 0,
        // Lock
        "Lock Box Size": (opts.autoResize === false) ? true : (opts.lockBoxSize === true),
        "Locked Width": textRect.width,
        "Locked Height": textRect.height,
        "Locked Left": textRect.left,
        "Locked Top": textRect.top,
        "Locked Right": textRect.left + textRect.width
    };
    
    // Corner - depends on use4Corners
    if (opts.use4Corners) {
        controllerValues["Corner TL"] = (opts.cornerTL !== null && opts.cornerTL !== undefined) ? opts.cornerTL : BOX_CONFIG.DEFAULTS.CORNER_RADIUS;
        controllerValues["Corner TR"] = (opts.cornerTR !== null && opts.cornerTR !== undefined) ? opts.cornerTR : BOX_CONFIG.DEFAULTS.CORNER_RADIUS;
        controllerValues["Corner BR"] = (opts.cornerBR !== null && opts.cornerBR !== undefined) ? opts.cornerBR : BOX_CONFIG.DEFAULTS.CORNER_RADIUS;
        controllerValues["Corner BL"] = (opts.cornerBL !== null && opts.cornerBL !== undefined) ? opts.cornerBL : BOX_CONFIG.DEFAULTS.CORNER_RADIUS;
    } else {
        controllerValues["Corner Radius"] = (opts.cornerRadius !== null && opts.cornerRadius !== undefined) ? opts.cornerRadius : BOX_CONFIG.DEFAULTS.CORNER_RADIUS;
    }
    
    // محاولة استخدام ControllerManager
    var useControllerManager = false;
    if (typeof createControllersFromRegistry === "function") {
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Attempting ControllerManager for box...");
        useControllerManager = createControllersFromRegistry(textLayer, "box", controllerValues);
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] ControllerManager result: " + useControllerManager);
    }
    
    // Fallback إذا فشل ControllerManager
    if (!useControllerManager) {
        _debugLog("[TEXTORO] Using direct controller creation for box (fallback)");
        
        // Padding
        addSlider(fx, "Padding Left", controllerValues["Padding Left"]);
        addSlider(fx, "Padding Right", controllerValues["Padding Right"]);
        addSlider(fx, "Padding Top", controllerValues["Padding Top"]);
        addSlider(fx, "Padding Bottom", controllerValues["Padding Bottom"]);
        
        // Corner
        if (opts.use4Corners) {
            addSlider(fx, "Corner TL", controllerValues["Corner TL"]);
            addSlider(fx, "Corner TR", controllerValues["Corner TR"]);
            addSlider(fx, "Corner BR", controllerValues["Corner BR"]);
            addSlider(fx, "Corner BL", controllerValues["Corner BL"]);
        } else {
            addSlider(fx, "Corner Radius", controllerValues["Corner Radius"]);
        }
        
        // Stroke & Fill
        addSlider(fx, "Stroke Width", controllerValues["Stroke Width"]);
        addSlider(fx, "Stroke Opacity", controllerValues["Stroke Opacity"]);
        addColor(fx, "Stroke Color", controllerValues["Stroke Color"]);
        addCheckbox(fx, "Stroke Top", controllerValues["Stroke Top"]);
        addCheckbox(fx, "Stroke Right", controllerValues["Stroke Right"]);
        addCheckbox(fx, "Stroke Bottom", controllerValues["Stroke Bottom"]);
        addCheckbox(fx, "Stroke Left", controllerValues["Stroke Left"]);
        addSlider(fx, "Stroke Align", controllerValues["Stroke Align"]);
        addSlider(fx, "Stroke Cap", controllerValues["Stroke Cap"]);
        addSlider(fx, "Stroke Join", controllerValues["Stroke Join"]);
        addSlider(fx, "Stroke Dash", controllerValues["Stroke Dash"]);
        addSlider(fx, "Stroke Gap", controllerValues["Stroke Gap"]);
        addSlider(fx, "Box Opacity", controllerValues["Box Opacity"]);
        addSlider(fx, "Fill Opacity", controllerValues["Fill Opacity"]);
        addColor(fx, "Fill Color", controllerValues["Fill Color"]);
        
        // Trim
        addSlider(fx, "Trim Start", controllerValues["Trim Start"]);
        addSlider(fx, "Trim End", controllerValues["Trim End"]);
        addSlider(fx, "Trim Offset", controllerValues["Trim Offset"]);
        addSlider(fx, "Path Offset", controllerValues["Path Offset"]);
        
        // Lock
        addCheckbox(fx, "Lock Box Size", controllerValues["Lock Box Size"]);
        addSlider(fx, "Locked Width", controllerValues["Locked Width"]);
        addSlider(fx, "Locked Height", controllerValues["Locked Height"]);
        addSlider(fx, "Locked Left", controllerValues["Locked Left"]);
        addSlider(fx, "Locked Top", controllerValues["Locked Top"]);
        addSlider(fx, "Locked Right", controllerValues["Locked Right"]);
    }
    
    _debugLog("[TEXTORO] Box controllers created successfully");
    
    // ─────────────────────────────────────────────────────────────
    // Shape Layer Contents (Box لا يمس النص أو لون النص)
    // ─────────────────────────────────────────────────────────────
    var contents = shapeLayer.property("ADBE Root Vectors Group");
    var rectGroup = contents.addProperty("ADBE Vector Group");
    rectGroup.name = "Box";
    var rectContents = rectGroup.property("ADBE Vectors Group");

    // 1. مجموعتا الحدود أولاً (فوق التعبئة كي يظهر الحد الداخلي Inside والوسط Center بوضوح تام)
    _createStrokeRunGroup(rectContents, "Stroke Primary", 1, opts);
    _createStrokeRunGroup(rectContents, "Stroke Secondary", 2, opts);

    // 2. مجموعة التعبئة (المسار المغلق + Path Offset + Fill)
    var fillGroup = rectContents.addProperty("ADBE Vector Group");
    fillGroup.name = "Fill";
    var fillContents = fillGroup.property("ADBE Vectors Group");
    if (opts.use4Corners) {
        _create4CornersBox(fillContents, opts);
    } else {
        _createSimpleBox(fillContents, opts);
    }
    var offsetPaths = fillContents.addProperty("ADBE Vector Filter - Offset");
    offsetPaths.property("ADBE Vector Offset Amount").expression = 'var p = null; try { if (parent != null && parent.name != "") p = parent; } catch(e) {} if (!p) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") p = _tt; } catch(eT) {} } (p && p.name != "") ? p.effect("Path Offset")(1) : value;';
    offsetPaths.property("ADBE Vector Offset Line Join").setValue(2);
    
    // ─────────────────────────────────────────────────────────────
    // Finalize (مزامنة نطاق الزمن inPoint/outPoint والشفافية مع طبقة النص)
    // ─────────────────────────────────────────────────────────────
    try {
        shapeLayer.startTime = textLayer.startTime;
        shapeLayer.inPoint = textLayer.inPoint;
        shapeLayer.outPoint = textLayer.outPoint;
    } catch(_eTime) {}
    // مزامنة شفافية الصندوق مع طبقة النص + متحكم الشفافية الرئيسي للصندوق (Box Opacity) للوضعين Parented و Unparented
    try {
        shapeLayer.transform.opacity.expression =
            'var hasParent = false; try { hasParent = (parent != null && parent.name != ""); } catch(e) {}\n' +
            'var _src = hasParent ? parent : null;\n' +
            'if (!_src) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") _src = _tt; } catch(eT) {} }\n' +
            'if (!_src || _src.name == "") { value; } else {\n' +
            '    var boxOp = 100; try { boxOp = hasParent ? clamp(parent.effect("Box Opacity")(1).value, 0, 100) : clamp(_src.effect("Box Opacity")(1).value, 0, 100); } catch(eB) {}\n' +
            '    hasParent ? (value * (parent.transform.opacity / 100) * (boxOp / 100)) : (value * (_src.transform.opacity / 100) * (boxOp / 100));\n' +
            '}';
    } catch(_eOp) {}
    shapeLayer.moveAfter(textLayer);
    try { shapeLayer.selected = false; } catch(_eDs) {}
    shapeLayer.locked = true;
    try { textLayer.selected = true; } catch(_eRs) {}
    
    return shapeLayer;
}

function syncBoxLayerSpan(textLayer, comp) {
    if (!textLayer || !comp) return false;
    var baseId = getBaseId(textLayer);
    if (!baseId) return false;
    var boxLayer = findBoxLayerById(comp, baseId);
    if (!boxLayer) return false;
    var wasLocked = boxLayer.locked;
    if (wasLocked) boxLayer.locked = false;
    try {
        if (textLayer.inPoint < boxLayer.inPoint) boxLayer.inPoint = textLayer.inPoint;
        if (textLayer.outPoint > boxLayer.outPoint) boxLayer.outPoint = textLayer.outPoint;
        return true;
    } catch(_eSp) {
        return false;
    } finally {
        if (wasLocked) boxLayer.locked = true;
    }
}

// ─────────────────────────────────────────────────────────────────
// Box Shape Helpers
// ─────────────────────────────────────────────────────────────────

function _create4CornersBox(rectContents, opts) {
    opts = opts || {};
    rectContents.addProperty("ADBE Vector Shape - Group");
    
    var fill = rectContents.addProperty("ADBE Vector Graphic - Fill");
    var srcRes = 'var p = null; try { if (parent != null && parent.name != "") p = parent; } catch(e) {} if (!p) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") p = _tt; } catch(eT) {} } ';
    fill.property("ADBE Vector Fill Color").expression = srcRes + '(p && p.name != "") ? p.effect("Fill Color")(1) : value;';
    fill.property("ADBE Vector Fill Opacity").expression = (opts.hideWhenEmpty === false)
        ? srcRes + 'if (!p || p.name == "") { value; } else { var _vis = true; try { _vis = (time >= p.inPoint && time < p.outPoint); } catch(eV) {} _vis ? clamp(p.effect("Fill Opacity")(1).value, 0, 100) : 0; }'
        : _buildHideWhenEmptyExpr("Fill Opacity");
    
    var loadedPathExpr = (typeof buildBoxPathExpr === "function") ? buildBoxPathExpr() : "";
    if (!loadedPathExpr) {
        loadedPathExpr = (typeof _build4CornersPathExpr === "function") ? _build4CornersPathExpr() : "";
    }
    rectContents.property(1).property("ADBE Vector Shape").expression = loadedPathExpr;
}

function _createSimpleBox(rectContents, opts) {
    opts = opts || {};
    var rectPath = rectContents.addProperty("ADBE Vector Shape - Rect");
    rectPath.name = "Path";
    
    var fill = rectContents.addProperty("ADBE Vector Graphic - Fill");
    var srcRes = 'var p = null; try { if (parent != null && parent.name != "") p = parent; } catch(e) {} if (!p) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") p = _tt; } catch(eT) {} } ';
    fill.property("ADBE Vector Fill Color").expression = srcRes + '(p && p.name != "") ? p.effect("Fill Color")(1) : value;';
    fill.property("ADBE Vector Fill Opacity").expression = (opts.hideWhenEmpty === false)
        ? srcRes + 'if (!p || p.name == "") { value; } else { var _vis = true; try { _vis = (time >= p.inPoint && time < p.outPoint); } catch(eV) {} _vis ? clamp(p.effect("Fill Opacity")(1).value, 0, 100) : 0; }'
        : _buildHideWhenEmptyExpr("Fill Opacity");
    
    var pathProp = rectContents.property(1);
    pathProp.property("ADBE Vector Rect Roundness").expression = srcRes + '(p && p.name != "") ? Math.max(0, p.effect("Corner Radius")(1).value) : value;';
    pathProp.property("ADBE Vector Rect Size").expression = _buildRectSizeExpr();
    pathProp.property("ADBE Vector Rect Position").expression = _buildRectPositionExpr();
}

function _createStrokeRunGroup(parentContents, groupName, runIdx, opts) {
    opts = opts || {};
    var sGroup = parentContents.addProperty("ADBE Vector Group");
    sGroup.name = groupName;
    var sContents = sGroup.property("ADBE Vectors Group");

    var shapePathGroup = sContents.addProperty("ADBE Vector Shape - Group");
    var pathExpr = (typeof _buildStrokePathExpr === "function") ? _buildStrokePathExpr(runIdx) : "";
    shapePathGroup.property("ADBE Vector Shape").expression = pathExpr;

    var srcRes = 'var p = null; try { if (parent != null && parent.name != "") p = parent; } catch(e) {} if (!p) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") p = _tt; } catch(eT) {} } ';
    var trimPaths = sContents.addProperty("ADBE Vector Filter - Trim");
    trimPaths.property("ADBE Vector Trim Start").expression = srcRes + '(p && p.name != "") ? p.effect("Trim Start")(1) : value;';
    trimPaths.property("ADBE Vector Trim End").expression = srcRes + '(p && p.name != "") ? p.effect("Trim End")(1) : value;';
    trimPaths.property("ADBE Vector Trim Offset").expression = srcRes + '(p && p.name != "") ? p.effect("Trim Offset")(1) : value;';

    var stroke = sContents.addProperty("ADBE Vector Graphic - Stroke");
    var capVal = (opts.strokeCap != null) ? Math.max(1, Math.min(3, Math.round(opts.strokeCap))) : 1;
    var joinVal = (opts.strokeJoin != null) ? Math.max(1, Math.min(3, Math.round(opts.strokeJoin))) : 1;
    try {
        var capProp = stroke.property("ADBE Vector Stroke Line Cap");
        capProp.setValue(capVal);
        try { capProp.expression = srcRes + '(p && p.name != "") ? clamp(Math.round(p.effect("Stroke Cap")(1).value), 1, 3) : value;'; } catch(_eCapEx) {}
    } catch(_eCap) {}
    try {
        var joinProp = stroke.property("ADBE Vector Stroke Line Join");
        joinProp.setValue(joinVal);
        try { joinProp.expression = srcRes + '(p && p.name != "") ? clamp(Math.round(p.effect("Stroke Join")(1).value), 1, 3) : value;'; } catch(_eJoinEx) {}
    } catch(_eJoin) {}
    stroke.property("ADBE Vector Stroke Color").expression = srcRes + '(p && p.name != "") ? p.effect("Stroke Color")(1) : value;';
    stroke.property("ADBE Vector Stroke Width").expression =
        srcRes + '\n' +
        'if (p && p.name != "") {\n' +
        '    var _sw = Math.max(0, p.effect("Stroke Width")(1).value);\n' +
        '    var _sa = 0; try { _sa = Math.round(p.effect("Stroke Align")(1).value); } catch(eA) {}\n' +
        '    var _po = 0; try { _po = p.effect("Path Offset")(1).value; } catch(ePO) {}\n' +
        '    var _sz = [0, 0];\n' +
        '    try { _sz = content("Box").content("Fill").content("Path").size; } catch(eSz) {\n' +
        '        try {\n' +
        '            var _sr = p.sourceRectAtTime(time, false);\n' +
        '            var _pL = 0, _pR = 0, _pT = 0, _pB = 0;\n' +
        '            try { _pL = Math.max(0, p.effect("Padding Left")(1).value); } catch(e0) {}\n' +
        '            try { _pR = Math.max(0, p.effect("Padding Right")(1).value); } catch(e1) {}\n' +
        '            try { _pT = Math.max(0, p.effect("Padding Top")(1).value); } catch(e2) {}\n' +
        '            try { _pB = Math.max(0, p.effect("Padding Bottom")(1).value); } catch(e3) {}\n' +
        '            _sz = [_sr.width + _pL + _pR, _sr.height + _pT + _pB];\n' +
        '        } catch(eFb) {}\n' +
        '    }\n' +
        '    var _fw = Math.max(0, (_sz[0] || 0) + 2 * _po);\n' +
        '    var _fh = Math.max(0, (_sz[1] || 0) + 2 * _po);\n' +
        '    if (_fw <= 0 || _fh <= 0) { 0; } else if (_sa == 1) { Math.min(_sw, Math.min(_fw, _fh)); } else { _sw; }\n' +
        '} else { value; }';
    if (opts.hideWhenEmpty === false) {
        var condGuard = (runIdx === 2)
            ? '((_sT&&_sB&&!_sR&&!_sL)||(_sR&&_sL&&!_sT&&!_sB))'
            : '(_sT||_sR||_sB||_sL)';
        stroke.property("ADBE Vector Stroke Opacity").expression =
            srcRes + '\n' +
            'if (!p || p.name == "") { value; } else {\n' +
            '    var _vis = true; try { _vis = (time >= p.inPoint && time < p.outPoint); } catch(eV) {}\n' +
            '    if (!_vis) { 0; } else {\n' +
            '        var _sT=1,_sR=1,_sB=1,_sL=1;\n' +
            '        try{_sT=p.effect("Stroke Top")(1).value?1:0;}catch(_e){}\n' +
            '        try{_sR=p.effect("Stroke Right")(1).value?1:0;}catch(_e){}\n' +
            '        try{_sB=p.effect("Stroke Bottom")(1).value?1:0;}catch(_e){}\n' +
            '        try{_sL=p.effect("Stroke Left")(1).value?1:0;}catch(_e){}\n' +
            '        ' + condGuard + ' ? clamp(p.effect("Stroke Opacity")(1).value, 0, 100) : 0;\n' +
            '    }\n' +
            '}';
    } else {
        stroke.property("ADBE Vector Stroke Opacity").expression = _buildHideWhenEmptyExpr("Stroke Opacity", runIdx);
    }
    _addStrokeDashes(stroke);
}

function _addStrokeDashes(stroke) {
    var srcRes = 'var p = null; try { if (parent != null && parent.name != "") p = parent; } catch(e) {} if (!p) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") p = _tt; } catch(eT) {} } ';
    var dashes = stroke.property("ADBE Vector Stroke Dashes");
    var dash1 = dashes.addProperty("ADBE Vector Stroke Dash 1");
    dash1.expression = srcRes + '(p && p.name != "") ? p.effect("Stroke Dash")(1).value : value;';
    var gap1 = dashes.addProperty("ADBE Vector Stroke Gap 1");
    gap1.expression = srcRes + 'if (p && p.name != "") { var g = p.effect("Stroke Gap")(1).value; g > 0 ? g : p.effect("Stroke Dash")(1).value; } else { value; }';
}

function _setStrokeCapJoinOnGroup(sGroup, capVal, joinVal) {
    if (!sGroup) return false;
    var sContents = sGroup.property("ADBE Vectors Group");
    if (!sContents) return false;
    var stroke = sContents.property("ADBE Vector Graphic - Stroke");
    if (!stroke) return false;
    if (capVal != null) {
        try { stroke.property("ADBE Vector Stroke Line Cap").setValue(Math.max(1, Math.min(3, Math.round(capVal)))); } catch(_eCap) {}
    }
    if (joinVal != null) {
        try { stroke.property("ADBE Vector Stroke Line Join").setValue(Math.max(1, Math.min(3, Math.round(joinVal)))); } catch(_eJoin) {}
    }
    return true;
}

function needsBoxStrokeUpgrade(textLayer, comp) {
    if (!textLayer || !comp) return false;
    var baseId = getBaseId(textLayer);
    var boxLayer = baseId ? findBoxLayerById(comp, baseId) : null;
    if (!boxLayer) return false;
    try {
        var contents = boxLayer.property("ADBE Root Vectors Group");
        var boxGroup = contents ? contents.property("Box") : null;
        var boxVecs = boxGroup ? boxGroup.property("ADBE Vectors Group") : null;
        if (!boxVecs) return true;
        var sPri = boxVecs.property("Stroke Primary");
        var sSec = boxVecs.property("Stroke Secondary");
        if (!sPri || !sSec) return true;
        var fillGrp = boxVecs.property("Fill");
        if (fillGrp && fillGrp.propertyIndex < sPri.propertyIndex) return true;
        return false;
    } catch(_eChk) {
        return false;
    }
}

function syncBoxStrokeStyle(textLayer, comp, capVal, joinVal) {
    if (!textLayer || !comp) return false;
    var baseId = getBaseId(textLayer);
    var boxLayer = baseId ? findBoxLayerById(comp, baseId) : null;
    if (!boxLayer) return false;
    var wasLocked = boxLayer.locked;
    if (wasLocked) boxLayer.locked = false;
    try {
        var contents = boxLayer.property("ADBE Root Vectors Group");
        var boxGroup = contents ? contents.property("Box") : null;
        var boxVecs = boxGroup ? boxGroup.property("ADBE Vectors Group") : null;
        if (!boxVecs) return false;
        var ok1 = _setStrokeCapJoinOnGroup(boxVecs.property("Stroke Primary"), capVal, joinVal);
        var ok2 = _setStrokeCapJoinOnGroup(boxVecs.property("Stroke Secondary"), capVal, joinVal);
        return (ok1 && ok2);
    } catch(_eSS) {
        return false;
    } finally {
        if (wasLocked) boxLayer.locked = true;
    }
}

// ═══════════════════════════════════════════════════════════════════
// BOX INTERNAL - REMOVE
// ═══════════════════════════════════════════════════════════════════

function _removeBox(textLayer, comp) {
    var baseId = getBaseId(textLayer);
    var boxLayer = null;
    
    if (baseId) {
        boxLayer = findBoxLayerById(comp, baseId);
    }
    
    // Fallback للتوافق
    if (!boxLayer) {
        var parsed = parseLayerName(textLayer.name);
        if (!parsed.isTextoro) {
            var oldBoxName = textLayer.name + "_Box";
            for (var i = comp.numLayers; i >= 1; i--) {
                var layer = comp.layer(i);
                if (layer.name === oldBoxName && layer.parent === textLayer) {
                    boxLayer = layer;
                    break;
                }
            }
        }
    }
    
    if (boxLayer) {
        boxLayer.locked = false;
        boxLayer.remove();
    }
    
    // ═══════════════════════════════════════════════════════════════
    // إزالة Controllers - استخدام ControllerManager مع Fallback
    // ═══════════════════════════════════════════════════════════════
    var removed = false;
    if (typeof removeControllersFromRegistry === "function") {
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Attempting ControllerManager to remove box controllers...");
        removed = removeControllersFromRegistry(textLayer, "box");
    }
    
    // Fallback: إزالة مباشرة
    if (!removed) {
        _debugLog("[TEXTORO] Using direct controller removal for box (fallback)");
        var fx = textLayer.property("ADBE Effect Parade");
        var boxControls = [
            "Padding Left", "Padding Right", "Padding Top", "Padding Bottom",
            "Corner Radius", "Corner TL", "Corner TR", "Corner BR", "Corner BL",
            "Stroke Width", "Stroke Opacity", "Stroke Color",
            "Stroke Top", "Stroke Right", "Stroke Bottom", "Stroke Left",
            "Stroke Align", "Stroke Cap", "Stroke Join",
            "Stroke Dash", "Stroke Gap",
            "Box Opacity", "Fill Opacity", "Fill Color",
            "Trim Start", "Trim End", "Trim Offset", "Path Offset",
            "Lock Box Size", "Locked Width", "Locked Height",
            "Locked Left", "Locked Top", "Locked Right"
        ];
        removeEffectControls(fx, boxControls);
    }
    
    removeLayerFlag(textLayer, "B");
}

_debugLog("[TEXTORO] BoxManager module loaded!");
