/**
 * TEXTORO - Inspector Manager Module
 * لوحة التحكم السريع - قراءة وكتابة Effect Controls
 * v1.2.0 - ControllerManager Defaults Integration
 * 
 * Dependencies: Config.jsx, Utilities.jsx, ControllerManager.jsx, TypewriterManager.jsx, BoxManager.jsx, MultiLinesManager.jsx
 * 
 * Changes in v1.2.0:
 * - Uses getControllerDefaults() from ControllerManager for default values
 * - Smart Fallback: uses hardcoded defaults if ControllerManager fails
 * - Cleaner code with centralized defaults
 * 
 * Changes in v1.1.0:
 * - Can use getControllerDefaults() from ControllerManager for default values
 * - Can use validateControllerValue() for value validation
 */

_debugLog("[TEXTORO] Loading InspectorManager module...");

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});


// Module load flag
var INSPECTORMANAGER_MODULE_LOADED = true;
var SOGAMANAGER_MODULE_LOADED = true;

// ═══════════════════════════════════════════════════════════════════
// DEFAULTS HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على القيم الافتراضية مع Fallback
 * @param {string} category - الفئة (typewriter, box, motion)
 * @returns {Object} القيم الافتراضية
 */
function _getDefaultsWithFallback(category) {
    // محاولة استخدام ControllerManager أولاً
    if (typeof getControllerDefaults === "function") {
        try {
            var defaults = getControllerDefaults(category);
            if (defaults && txKeyCount(defaults) > 0) {
                _debugLog("[TEXTORO Inspector] Using ControllerManager defaults for " + category);
                return defaults;
            }
        } catch(e) {
            _debugLog("[TEXTORO Inspector] ControllerManager error: " + e.toString());
        }
    }
    
    // Fallback للقيم المكتوبة
    _debugLog("[TEXTORO Inspector] Using hardcoded defaults for " + category);
    return _getHardcodedDefaults(category);
}

/**
 * القيم الافتراضية المكتوبة (Fallback)
 * @param {string} category - الفئة
 * @returns {Object} القيم الافتراضية
 */
function _getHardcodedDefaults(category) {
    if (category === "typewriter") {
        return {
            "TW Progress": 0,
            "TW Auto": true,
            "TW Reverse": false,
            "Word Mode": false,
            "Random Speed": 0,
            "Font Size": (CONFIG && CONFIG.DEFAULTS && CONFIG.DEFAULTS.FONT_SIZE > 0) ? CONFIG.DEFAULTS.FONT_SIZE : 64,
            "Tracking": 0,
            "Line Spacing": 0,
            "Type Blur": 0,
            "Blur Out": true,
            "Show Cursor": true,
            "Cursor Before Text": false,
            "Cursor Type": 0,
            "Cursor Color": [1, 1, 1],
            "Cursor Spacing": 0,
            "Blink Speed": 2,
            "Blink In Hold": true,
            "Box RTL": false,
            "Live Text": true,
            "Text Color": [1, 1, 1],
            "Easing Type": 1,
            "Easing Strength": 100
        };
    }
    
    if (category === "box") {
        // C-05: الافتراضيات من BOX_CONFIG.DEFAULTS (مصدر وحيد)
        var bd = BOX_CONFIG.DEFAULTS;
        return {
            "Padding Left": bd.PADDING_H,
            "Padding Right": bd.PADDING_H,
            "Padding Top": bd.PADDING_V,
            "Padding Bottom": bd.PADDING_V,
            "Corner Radius": bd.CORNER_RADIUS,
            "Corner Full Round": (bd.CORNER_FULL_ROUND === true),
            "Corner TL": bd.CORNER_RADIUS,
            "Corner TR": bd.CORNER_RADIUS,
            "Corner BR": bd.CORNER_RADIUS,
            "Corner BL": bd.CORNER_RADIUS,
            "Stroke Width": bd.STROKE_WIDTH,
            "Stroke Opacity": (bd.STROKE_OPACITY !== undefined) ? bd.STROKE_OPACITY : bd.OPACITY,
            "Stroke Color": bd.STROKE_COLOR,
            "Stroke Top": true,
            "Stroke Right": true,
            "Stroke Bottom": true,
            "Stroke Left": true,
            "Stroke Align": (bd.STROKE_ALIGN !== undefined) ? bd.STROKE_ALIGN : 0,
            "Stroke Cap": (bd.STROKE_CAP !== undefined) ? bd.STROKE_CAP : 1,
            "Stroke Join": (bd.STROKE_JOIN !== undefined) ? bd.STROKE_JOIN : 1,
            "Stroke Dash": 0,
            "Stroke Gap": 0,
            "Box Opacity": (bd.BOX_OPACITY !== undefined) ? bd.BOX_OPACITY : 100,
            "Fill Opacity": bd.OPACITY,
            "Fill Color": bd.FILL_COLOR,
            "Trim Start": 0,
            "Trim End": 100,
            "Trim Offset": 0,
            "Path Offset": 0,
            "Lock Box Size": false
        };
    }
    
    if (category === "motion") {
        return {
            "Motion In Start": 0,
            "Motion In End": 0.8,
            "Motion Out Start": -1,
            "Motion Out End": -1,
            "Motion Sync Mode": 0,
            "Animate Position": false,
            "Pos From X": 0,
            "Pos From Y": 0,
            "Pos To X": 0,
            "Pos To Y": 0,
            "Pos Link Mode": 0,
            "Pos Out From X": 0,
            "Pos Out From Y": 0,
            "Pos Out To X": 0,
            "Pos Out To Y": 0,
            "Animate Scale": false,
            "Scale From": 100,
            "Scale To": 100,
            "Scale Link Mode": 0,
            "Scale Out From": 100,
            "Scale Out To": 100,
            "Animate Rotation": false,
            "Rot From": 0,
            "Rot To": 0,
            "Rot Link Mode": 0,
            "Rot Out From": 0,
            "Rot Out To": 0,
            "Animate Opacity": false,
            "Opacity From": 0,
            "Opacity To": 100,
            "Opacity Link Mode": 0,
            "Opacity Out From": 100,
            "Opacity Out To": 0,
            "Motion Easing Type": 1,
            "Motion Easing Strength": 100,
            "Spring Stiffness": 180,
            "Spring Damping": 18,
            "Spring Mass": 1.0,
            "Spring Velocity Boost": 0
        };
    }
    
    return {};
}

// P1-3: Fast map helpers - O(m) once instead of O(fields*m)
function _getSliderValueFast(map, name, def) {
    var c = map[name];
    if (!c) return def;
    try { return c.property(1).value; } catch (e) { return def; }
}
function _getCheckboxValueFast(map, name, def) {
    var c = map[name];
    if (!c) return def;
    try { return c.property(1).value === 1; } catch (e) { return def; }
}
function _getColorValueFast(map, name, def) {
    var c = map[name];
    if (!c) return def;
    try { return c.property(1).value; } catch (e) { return def; }
}

// ═══════════════════════════════════════════════════════════════════
// READ EFFECT VALUES
// ═══════════════════════════════════════════════════════════════════

/**
 * قراءة جميع قيم Effect Controls من الطبقة المحددة
 */
function getLayerEffectValues() {
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");

        var compIdVal = 0;
        try { compIdVal = comp.id || 0; } catch(_eCIDG) {}
        var selTextLayers = getSelectedTextLayers(comp);
        var multiCountVal = selTextLayers ? selTextLayers.length : 0;
        var layer = (multiCountVal > 0) ? selTextLayers[0] : getSelectedTextLayer(comp);
        if (!layer) {
            return success("", {
                compId: compIdVal,
                multiCount: 0,
                layerIndex: null,
                layerName: null,
                hasTypewriter: false,
                hasBox: false,
                hasMotion: false,
                typewriter: null,
                box: null,
                motion: null
            });
        }
        
        _debugLog("[TEXTORO getLayerEffectValues] Layer: " + layer.name);
        
        var fx = layer.property("ADBE Effect Parade");
        var fxMap = getEffectControlMap(fx);
        var hasTW = hasTypewriter(layer);
        var hasBX = hasBox(layer, comp);
        var hasMT = typeof hasMotion === "function" ? hasMotion(layer) : false;
        
        _debugLog("[TEXTORO getLayerEffectValues] hasTW=" + hasTW + ", hasBX=" + hasBX + ", hasMT=" + hasMT);
        
        var status = getLayerStatus(layer);
        var cachedTextDoc = null;
        try {
            cachedTextDoc = layer.property("ADBE Text Properties").property("ADBE Text Document").value;
        } catch(_eTD) {}
        
        var textLayerColor = [1, 1, 1];
        var hasTextColorCtrl = false;
        try {
            var tcCtrl = fxMap["Text Color"] || null;
            if (tcCtrl) {
                hasTextColorCtrl = true;
                var tcVal = tcCtrl.property(1).value;
                textLayerColor = [tcVal[0], tcVal[1], tcVal[2]];
            } else if (cachedTextDoc && cachedTextDoc.applyFill !== false && cachedTextDoc.fillColor) {
                textLayerColor = [cachedTextDoc.fillColor[0], cachedTextDoc.fillColor[1], cachedTextDoc.fillColor[2]];
            }
        } catch(_eTLC) {}

        var textDirection = (typeof getLayerTextDirection === "function") ? getLayerTextDirection(layer) : "ltr";
        var textFontSize = 0;
        try {
            var fsCtrlRead = fxMap["Font Size"] || null;
            if (fsCtrlRead && Number(fsCtrlRead.property(1).value) > 0) {
                textFontSize = Math.round(Number(fsCtrlRead.property(1).value));
            } else if (cachedTextDoc && cachedTextDoc.fontSize > 0) {
                textFontSize = Math.round(cachedTextDoc.fontSize);
            }
        } catch(_eTFS) {}

        var result = {
            compId: compIdVal,
            multiCount: Math.max(1, multiCountVal),
            layerIndex: layer.index,
            layerName: layer.name,
            hasTypewriter: hasTW,
            hasBox: hasBX,
            hasMotion: hasMT,
            hasTextColor: hasTextColorCtrl,
            textLayerColor: textLayerColor,
            textDirection: textDirection,
            textFontSize: textFontSize,
            status: status,
            typewriter: null,
            box: null,
            motion: null
        };
        
        if (hasTW) result.typewriter = _readTypewriterValues(fx, fxMap, cachedTextDoc);
        if (hasBX) result.box = _readBoxValues(fx, fxMap);
        if (hasMT) {
            _debugLog("[TEXTORO getLayerEffectValues] Reading Motion values...");
            result.motion = _readMotionValues(fx, fxMap);
            _debugLog("[TEXTORO getLayerEffectValues] Motion values read successfully");
        }
        
        _debugLog("[TEXTORO getLayerEffectValues] Returning result: hasMotion=" + result.hasMotion);
        return success("", result);
        
    } catch(e) {
        _debugLog("[TEXTORO getLayerEffectValues] ERROR: " + e.toString());
        return error(e.toString());
    }
}

function _readTypewriterValues(fx, fxMap, cachedDoc) {
    var d = _getDefaultsWithFallback("typewriter");
    var map = fxMap || getEffectControlMap(fx);
    var layer = null;
    try { layer = fx.propertyGroup(1); } catch(_eGrp) {}
    
    var currentText = "";
    var customCursor = "";
    var timing = { inStart: 2, inEnd: 3, outStart: 6, outEnd: 7, blinkStart: 1, blinkEnd: 10, noOut: false };

    if (layer && layer instanceof TextLayer) {
        var isLiveRead = _getCheckboxValueFast(map, "Live Text", d["Live Text"] !== false);
        var compRead = null;
        try { compRead = layer.containingComp; } catch(_eCR) {}
        var sampleReadT = compRead ? compRead.time : (layer.inPoint || 0);
        var textPropRead = null;
        try { textPropRead = layer.property("ADBE Text Properties").property("ADBE Text Document"); } catch(_eTPR) {}

        var gotLiveText = false;
        if (isLiveRead && textPropRead) {
            try {
                var livePreDoc = (typeof readPreExpressionTextDoc === "function")
                    ? readPreExpressionTextDoc(textPropRead, sampleReadT)
                    : textPropRead.valueAtTime(sampleReadT, true);
                if (livePreDoc && livePreDoc.text !== undefined && livePreDoc.text !== null) {
                    currentText = String(livePreDoc.text);
                    gotLiveText = true;
                }
            } catch(_ePreDoc) {}
        }

        if (!gotLiveText && !currentText) {
            var origFromComment = (typeof getOriginalText === "function") ? getOriginalText(layer) : null;
            if (origFromComment && origFromComment.length > 0) {
                currentText = origFromComment;
            } else {
                var markers = layer.property("ADBE Marker");
                var origFromMarker = (typeof getTextFromMarker === "function") ? getTextFromMarker(markers) : null;
                if (origFromMarker && origFromMarker.length > 0) {
                    currentText = origFromMarker;
                } else if (cachedDoc || textPropRead) {
                    try {
                        var doc = cachedDoc || textPropRead.value;
                        currentText = (typeof txStripCursor === "function") ? txStripCursor(doc.text || "") : (doc.text || "");
                    } catch(_eDoc) {}
                }
            }
        }

        var markers = layer.property("ADBE Marker");
        if (markers && markers.numKeys > 0) {
            var inPoint = layer.inPoint;
            var hasOutStart = false;
            var hasOutEnd = false;
            var hasAnyTwTiming = false;
            for (var m = 1; m <= markers.numKeys; m++) {
                var mv = markers.keyValue(m);
                var comm = mv.comment || "";
                var relTime = markers.keyTime(m) - inPoint;
                if (comm === "IN_START") { timing.inStart = relTime; hasAnyTwTiming = true; }
                else if (comm === "IN_END") { timing.inEnd = relTime; hasAnyTwTiming = true; }
                else if (comm === "OUT_START") { timing.outStart = relTime; hasOutStart = true; hasAnyTwTiming = true; }
                else if (comm === "OUT_END") { timing.outEnd = relTime; hasOutEnd = true; hasAnyTwTiming = true; }
                else if (comm === "BLINK_START") timing.blinkStart = relTime;
                else if (comm === "BLINK_END") timing.blinkEnd = relTime;
                else if (comm.indexOf("CURSOR_CHAR:") === 0) customCursor = comm.substring("CURSOR_CHAR:".length);
            }
            if (hasOutStart && !hasOutEnd) {
                timing.outEnd = timing.outStart + 2;
            }
            if (!hasOutStart) timing.noOut = true;
            if (!hasAnyTwTiming) timing.noOut = true;
        } else {
            timing.noOut = true;
        }
    }

    var wmVal = _getCheckboxValueFast(map, "Word Mode", d["Word Mode"]);
    var tcEff = map["Text Color"] || null;
    var resolvedTextColor = d["Text Color"] || [1, 1, 1];
    if (tcEff) {
        try {
            var col = tcEff.property(1).value;
            resolvedTextColor = [col[0], col[1], col[2]];
        } catch(e) {}
    } else if (cachedDoc && cachedDoc.applyFill !== false && cachedDoc.fillColor) {
        resolvedTextColor = [cachedDoc.fillColor[0], cachedDoc.fillColor[1], cachedDoc.fillColor[2]];
    } else if (layer && layer instanceof TextLayer) {
        try {
            var doc2 = layer.property("ADBE Text Properties").property("ADBE Text Document").value;
            if (doc2 && doc2.applyFill !== false && doc2.fillColor) resolvedTextColor = [doc2.fillColor[0], doc2.fillColor[1], doc2.fillColor[2]];
        } catch(e2) {}
    }

    var resolvedFontSize = 0;
    var fsEff = map["Font Size"] || null;
    if (fsEff) {
        try {
            var fsV = Number(fsEff.property(1).value);
            if (!isNaN(fsV) && fsV > 0) resolvedFontSize = Math.round(fsV);
        } catch(_eFsR) {}
    }
    if (resolvedFontSize === 0) {
        if (cachedDoc && cachedDoc.fontSize > 0) {
            resolvedFontSize = Math.round(cachedDoc.fontSize);
        } else if (layer && layer instanceof TextLayer) {
            try {
                var docFs = layer.property("ADBE Text Properties").property("ADBE Text Document").value;
                if (docFs && docFs.fontSize > 0) resolvedFontSize = Math.round(docFs.fontSize);
            } catch(_eFsD) {}
        }
    }

    var curColVal = _getColorValueFast(map, "Cursor Color", d["Cursor Color"]);
    if (curColVal && curColVal.length >= 3) curColVal = [curColVal[0], curColVal[1], curColVal[2]];

    return {
        text: currentText,
        twProgress: _getSliderValueFast(map, "TW Progress", d["TW Progress"]),
        twAuto: _getCheckboxValueFast(map, "TW Auto", d["TW Auto"]),
        twReverse: _getCheckboxValueFast(map, "TW Reverse", d["TW Reverse"]),
        wordMode: wmVal,
        twWordByWord: wmVal,
        randomSpeed: _getSliderValueFast(map, "Random Speed", d["Random Speed"]),
        tracking: map["Tracking"] ? _getSliderValueFast(map, "Tracking", 0) : null,
        lineSpacing: map["Line Spacing"] ? _getSliderValueFast(map, "Line Spacing", 0) : 0,
        fontSize: resolvedFontSize,
        typeBlur: _getSliderValueFast(map, "Type Blur", 0),
        blurOut: _getCheckboxValueFast(map, "Blur Out", d["Blur Out"] !== false),
        showCursor: _getCheckboxValueFast(map, "Show Cursor", d["Show Cursor"]),
        cursorBefore: _getCheckboxValueFast(map, "Cursor Before Text", d["Cursor Before Text"]),
        cursorType: _getSliderValueFast(map, "Cursor Type", 0),
        customCursor: customCursor,
        cursorColor: curColVal,
        cursorSpacing: _getSliderValueFast(map, "Cursor Spacing", d["Cursor Spacing"]),
        blinkSpeed: _getSliderValueFast(map, "Blink Speed", d["Blink Speed"]),
        blinkInHold: _getCheckboxValueFast(map, "Blink In Hold", d["Blink In Hold"]),
        boxRTL: _getCheckboxValueFast(map, "Box RTL", d["Box RTL"]),
        liveText: _getCheckboxValueFast(map, "Live Text", d["Live Text"] !== false),
        applyTextColor: tcEff !== null,
        textColor: resolvedTextColor,
        easingType: _getSliderValueFast(map, "Easing Type", d["Easing Type"]),
        easingStrength: _getSliderValueFast(map, "Easing Strength", d["Easing Strength"]),
        timing: timing
    };
}

function _readBoxValues(fx, fxMap) {
    var d = _getDefaultsWithFallback("box");
    var map = fxMap || getEffectControlMap(fx);
    var has4Corners = !!map["Corner TL"];
    var stCol = _getColorValueFast(map, "Stroke Color", d["Stroke Color"]);
    if (stCol && stCol.length >= 3) stCol = [stCol[0], stCol[1], stCol[2]];
    var flCol = _getColorValueFast(map, "Fill Color", d["Fill Color"]);
    if (flCol && flCol.length >= 3) flCol = [flCol[0], flCol[1], flCol[2]];
    
    return {
        paddingLeft: _getSliderValueFast(map, "Padding Left", d["Padding Left"]),
        paddingRight: _getSliderValueFast(map, "Padding Right", d["Padding Right"]),
        paddingTop: _getSliderValueFast(map, "Padding Top", d["Padding Top"]),
        paddingBottom: _getSliderValueFast(map, "Padding Bottom", d["Padding Bottom"]),
        use4Corners: has4Corners,
        cornerFullRound: _getCheckboxValueFast(map, "Corner Full Round", false),
        cornerRadius: has4Corners ? null : _getSliderValueFast(map, "Corner Radius", d["Corner Radius"]),
        cornerTL: has4Corners ? _getSliderValueFast(map, "Corner TL", d["Corner TL"]) : null,
        cornerTR: has4Corners ? _getSliderValueFast(map, "Corner TR", d["Corner TR"]) : null,
        cornerBR: has4Corners ? _getSliderValueFast(map, "Corner BR", d["Corner BR"]) : null,
        cornerBL: has4Corners ? _getSliderValueFast(map, "Corner BL", d["Corner BL"]) : null,
        strokeWidth: _getSliderValueFast(map, "Stroke Width", d["Stroke Width"]),
        strokeOpacity: _getSliderValueFast(map, "Stroke Opacity", d["Stroke Opacity"]),
        strokeColor: stCol,
        strokeTop: _getCheckboxValueFast(map, "Stroke Top", true),
        strokeRight: _getCheckboxValueFast(map, "Stroke Right", true),
        strokeBottom: _getCheckboxValueFast(map, "Stroke Bottom", true),
        strokeLeft: _getCheckboxValueFast(map, "Stroke Left", true),
        strokeAlign: Math.round(_getSliderValueFast(map, "Stroke Align", 0)),
        strokeCap: Math.round(_getSliderValueFast(map, "Stroke Cap", 1)),
        strokeJoin: Math.round(_getSliderValueFast(map, "Stroke Join", 1)),
        strokeDash: _getSliderValueFast(map, "Stroke Dash", d["Stroke Dash"]),
        strokeGap: _getSliderValueFast(map, "Stroke Gap", d["Stroke Gap"]),
        boxOpacity: _getSliderValueFast(map, "Box Opacity", (d["Box Opacity"] !== undefined ? d["Box Opacity"] : 100)),
        fillOpacity: _getSliderValueFast(map, "Fill Opacity", d["Fill Opacity"]),
        fillColor: flCol,
        trimStart: _getSliderValueFast(map, "Trim Start", d["Trim Start"]),
        trimEnd: _getSliderValueFast(map, "Trim End", d["Trim End"]),
        trimOffset: _getSliderValueFast(map, "Trim Offset", d["Trim Offset"]),
        pathOffset: _getSliderValueFast(map, "Path Offset", d["Path Offset"]),
        lockBoxSize: _getCheckboxValueFast(map, "Lock Box Size", d["Lock Box Size"])
    };
}

function _readMotionValues(fx, fxMap) {
    var d = _getDefaultsWithFallback("motion");
    var map = fxMap || getEffectControlMap(fx);
    var syncModeVal = Math.round(_getSliderValueFast(map, "Motion Sync Mode", d["Motion Sync Mode"]));
    var inStartVal = _getSliderValueFast(map, "Motion In Start", d["Motion In Start"]);
    var inEndVal = _getSliderValueFast(map, "Motion In End", d["Motion In End"]);
    var outStartVal = _getSliderValueFast(map, "Motion Out Start", d["Motion Out Start"]);
    var outEndVal = _getSliderValueFast(map, "Motion Out End", d["Motion Out End"]);

    var explicitOutDisabledRead = (syncModeVal === 1 && outStartVal <= -2);
    if ((syncModeVal === 1 || syncModeVal === 2) && typeof txReadLayerMarkers === "function") {
        var mLayer = null;
        try { mLayer = fx.propertyGroup(1); } catch(_eML) {}
        if (mLayer) {
            var mMk = txReadLayerMarkers(mLayer, syncModeVal === 2 ? "M_" : "");
            if (mMk && (mMk.hasInStart || mMk.hasInEnd || mMk.hasOutStart || mMk.hasOutEnd)) {
                if (mMk.hasInStart) inStartVal = mMk.inStart;
                if (mMk.hasInEnd) inEndVal = mMk.inEnd;
                if (explicitOutDisabledRead) {
                    outStartVal = -2;
                    outEndVal = -2;
                } else if (mMk.hasOutStart || mMk.hasOutEnd) {
                    if (mMk.hasOutStart) outStartVal = mMk.outStart;
                    if (mMk.hasOutEnd) outEndVal = mMk.outEnd;
                    else if (mMk.hasOutStart) outEndVal = outStartVal + 2;
                } else {
                    outStartVal = -1;
                    outEndVal = -1;
                }
            }
        }
    }

    return {
        // Timing
        inStart: inStartVal,
        inEnd: inEndVal,
        outStart: outStartVal,
        outEnd: outEndVal,
        syncMode: syncModeVal,
        // Position IN
        animatePosition: _getCheckboxValueFast(map, "Animate Position", d["Animate Position"]),
        posFromX: _getSliderValueFast(map, "Pos From X", d["Pos From X"]),
        posFromY: _getSliderValueFast(map, "Pos From Y", d["Pos From Y"]),
        posToX: _getSliderValueFast(map, "Pos To X", d["Pos To X"]),
        posToY: _getSliderValueFast(map, "Pos To Y", d["Pos To Y"]),
        // Position OUT
        posLinkMode: _getSliderValueFast(map, "Pos Link Mode", d["Pos Link Mode"]),
        posOutFromX: _getSliderValueFast(map, "Pos Out From X", d["Pos Out From X"]),
        posOutFromY: _getSliderValueFast(map, "Pos Out From Y", d["Pos Out From Y"]),
        posOutToX: _getSliderValueFast(map, "Pos Out To X", d["Pos Out To X"]),
        posOutToY: _getSliderValueFast(map, "Pos Out To Y", d["Pos Out To Y"]),
        // Scale IN
        animateScale: _getCheckboxValueFast(map, "Animate Scale", d["Animate Scale"]),
        scaleFrom: _getSliderValueFast(map, "Scale From", d["Scale From"]),
        scaleTo: _getSliderValueFast(map, "Scale To", d["Scale To"]),
        // Scale OUT
        scaleLinkMode: _getSliderValueFast(map, "Scale Link Mode", d["Scale Link Mode"]),
        scaleOutFrom: _getSliderValueFast(map, "Scale Out From", d["Scale Out From"]),
        scaleOutTo: _getSliderValueFast(map, "Scale Out To", d["Scale Out To"]),
        // Rotation IN
        animateRotation: _getCheckboxValueFast(map, "Animate Rotation", d["Animate Rotation"]),
        rotFrom: _getSliderValueFast(map, "Rot From", d["Rot From"]),
        rotTo: _getSliderValueFast(map, "Rot To", d["Rot To"]),
        // Rotation OUT
        rotLinkMode: _getSliderValueFast(map, "Rot Link Mode", d["Rot Link Mode"]),
        rotOutFrom: _getSliderValueFast(map, "Rot Out From", d["Rot Out From"]),
        rotOutTo: _getSliderValueFast(map, "Rot Out To", d["Rot Out To"]),
        // Opacity IN
        animateOpacity: _getCheckboxValueFast(map, "Animate Opacity", d["Animate Opacity"]),
        opacityFrom: _getSliderValueFast(map, "Opacity From", d["Opacity From"]),
        opacityTo: _getSliderValueFast(map, "Opacity To", d["Opacity To"]),
        // Opacity OUT
        opacityLinkMode: _getSliderValueFast(map, "Opacity Link Mode", d["Opacity Link Mode"]),
        opacityOutFrom: _getSliderValueFast(map, "Opacity Out From", d["Opacity Out From"]),
        opacityOutTo: _getSliderValueFast(map, "Opacity Out To", d["Opacity Out To"]),
        // Easing
        easingType: _getSliderValueFast(map, "Motion Easing Type", d["Motion Easing Type"]),
        easingStrength: _getSliderValueFast(map, "Motion Easing Strength", d["Motion Easing Strength"]),
        // Physics
        springStiffness: _getSliderValueFast(map, "Spring Stiffness", d["Spring Stiffness"]),
        springDamping: _getSliderValueFast(map, "Spring Damping", d["Spring Damping"]),
        springMass: _getSliderValueFast(map, "Spring Mass", d["Spring Mass"]),
        springVelocityBoost: _getSliderValueFast(map, "Spring Velocity Boost", d["Spring Velocity Boost"])
    };
}


// ═══════════════════════════════════════════════════════════════════
// WRITE EFFECT VALUES
// ═══════════════════════════════════════════════════════════════════

/**
 * كتابة قيم Effect Controls للطبقة المحددة
 */
function setLayerEffectValues(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (opts.expectedCompId !== undefined && opts.expectedCompId !== null) {
            var expCid = Number(opts.expectedCompId);
            var curCid = 0;
            try { curCid = comp.id || 0; } catch(_eCIDS) {}
            if (isFinite(expCid) && expCid > 0 && curCid > 0 && curCid !== expCid) {
                return JSON.stringify({ success: false, staleTarget: true, error: "Active composition changed before update" });
            }
        }
        
        var layer = getSelectedTextLayer(comp);
        if (!layer) return error("Select a text layer");
        if (opts.expectedLayerIndex !== undefined && opts.expectedLayerIndex !== null) {
            var expIdx = parseInt(opts.expectedLayerIndex, 10);
            if (!isNaN(expIdx) && layer.index !== expIdx) {
                return JSON.stringify({ success: false, staleTarget: true, error: "Active layer changed before update" });
            }
        }
        if (opts.expectedLayerName !== undefined && opts.expectedLayerName !== null && String(opts.expectedLayerName).length > 0) {
            if (layer.name !== String(opts.expectedLayerName)) {
                return JSON.stringify({ success: false, staleTarget: true, error: "Active layer changed before update" });
            }
        }
        if (layer.locked) return error("Selected text layer is locked");
        
        var fx = layer.property("ADBE Effect Parade");
        
        app.beginUndoGroup("TEXTORO - Inspector Update");
        undoStarted = true;
        
        if (opts.typewriter) _writeTypewriterValues(fx, opts.typewriter, layer);
        if (opts.box && (typeof hasBox !== "function" || hasBox(layer, comp))) _writeBoxValues(fx, opts.box, layer, comp);
        if (opts.motion && (typeof hasMotion !== "function" || hasMotion(layer))) {
            _debugLog("[TEXTORO Inspector] setLayerEffectValues - Motion update started");
            _writeMotionValues(fx, opts.motion, layer);
        }
        
        app.endUndoGroup();
        undoStarted = false;
        return success("Properties updated successfully");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

function _updateTypewriterTimingMarkers(layer, tw) {
    if (!layer || !(layer instanceof TextLayer)) return;
    var markers = layer.property("ADBE Marker");
    if (!markers) return;
    var inPoint = layer.inPoint;
    var GAP = (typeof txGetCompFrameStep === "function" && layer.containingComp)
        ? txGetCompFrameStep(layer.containingComp)
        : (1 / 24);
    if (!isFinite(GAP) || GAP <= 0) GAP = 1 / 24;

    var existingTW = (typeof txReadLayerMarkers === "function") ? txReadLayerMarkers(layer, "") : null;
    var hasBlinkS = (tw.blinkStart !== undefined);
    var hasInS = (tw.inStart !== undefined);
    var hasInE = (tw.inEnd !== undefined);
    var hasNoOut = (tw.noOut !== undefined);
    var hasOutS = (tw.outStart !== undefined);
    var hasOutE = (tw.outEnd !== undefined);
    var hasBlinkE = (tw.blinkEnd !== undefined);

    var origInS = (existingTW && existingTW.hasInStart) ? existingTW.inStart : null;
    var origInE = (existingTW && existingTW.hasInEnd) ? existingTW.inEnd : null;
    var origOutS = (existingTW && existingTW.hasOutStart) ? existingTW.outStart : null;
    var origOutE = (existingTW && existingTW.hasOutEnd) ? existingTW.outEnd : null;
    var origBlinkE = (existingTW && existingTW.hasBlinkEnd) ? existingTW.blinkEnd : null;

    var blinkS = hasBlinkS ? ((tw.blinkStart !== null && tw.blinkStart >= 0) ? parseFloat(tw.blinkStart) : null) : ((existingTW && existingTW.hasBlinkStart) ? existingTW.blinkStart : null);
    var inS = hasInS ? ((tw.inStart !== null) ? parseFloat(tw.inStart) : null) : origInS;
    var inE = hasInE ? ((tw.inEnd !== null) ? parseFloat(tw.inEnd) : null) : origInE;
    var rawOutS = hasOutS ? ((tw.outStart !== null && tw.outStart >= 0) ? parseFloat(tw.outStart) : null) : origOutS;
    var rawOutE = hasOutE ? ((tw.outEnd !== null && tw.outEnd >= 0) ? parseFloat(tw.outEnd) : null) : origOutE;
    var outS = (tw.noOut === true) ? null : rawOutS;
    var outE = (tw.noOut === true) ? null : rawOutE;
    var blinkE = hasBlinkE ? ((tw.blinkEnd !== null && tw.blinkEnd >= 0) ? parseFloat(tw.blinkEnd) : null) : origBlinkE;

    var fxLayer = null;
    try { fxLayer = layer.property("ADBE Effect Parade"); } catch(_eFxM) {}
    var hasCursorOnLayer = (!fxLayer) ? true : (_getCheckboxValue(fxLayer, "Show Cursor", true) && _getSliderValue(fxLayer, "Type Blur", 0) <= 0);

    if (blinkS !== null && !isNaN(blinkS)) blinkS = Math.max(0, blinkS); else blinkS = null;
    if (inS !== null && !isNaN(inS)) {
        inS = (hasCursorOnLayer && blinkS !== null) ? Math.max(inS, blinkS + GAP) : Math.max(0, inS);
    } else { inS = null; }
    if (inE !== null && !isNaN(inE)) {
        inE = (inS !== null) ? Math.max(inE, inS + GAP) : Math.max(0, inE);
    } else { inE = null; }
    if (outS !== null && !isNaN(outS) && outE !== null && !isNaN(outE)) {
        var anchorIn = (inE !== null) ? inE : ((inS !== null) ? inS : 0);
        outS = Math.max(outS, anchorIn + GAP);
        outE = Math.max(outE, outS + GAP);
        if (blinkE !== null && !isNaN(blinkE)) blinkE = Math.max(blinkE, outE + GAP); else blinkE = null;
    } else {
        outS = null;
        outE = null;
        if (blinkE !== null && !isNaN(blinkE)) {
            var anchorHold = (inE !== null) ? inE : ((inS !== null) ? inS : 0);
            blinkE = Math.max(blinkE, anchorHold + GAP);
        } else { blinkE = null; }
    }

    var markerUpdates = {};
    if (hasBlinkS) markerUpdates["BLINK_START"] = (hasCursorOnLayer && blinkS !== null) ? (inPoint + blinkS) : null;
    if (hasInS || (origInS !== null && inS !== null && Math.abs(inS - origInS) > 1e-6)) markerUpdates["IN_START"] = inS !== null ? (inPoint + inS) : null;
    if (hasInE || (origInE !== null && inE !== null && Math.abs(inE - origInE) > 1e-6)) markerUpdates["IN_END"] = inE !== null ? (inPoint + inE) : null;
    if (hasNoOut || hasOutS || hasOutE || (origOutS !== null && outS !== null && Math.abs(outS - origOutS) > 1e-6) || (origOutE !== null && outE !== null && Math.abs(outE - origOutE) > 1e-6)) {
        markerUpdates["OUT_START"] = outS !== null ? (inPoint + outS) : null;
        markerUpdates["OUT_END"] = outE !== null ? (inPoint + outE) : null;
    }
    if (hasBlinkE || (origBlinkE !== null && blinkE !== null && Math.abs(blinkE - origBlinkE) > 1e-6)) markerUpdates["BLINK_END"] = (hasCursorOnLayer && blinkE !== null) ? (inPoint + blinkE) : null;

    var MARKER_LABELS = { "IN_START": 3, "IN_END": 3, "OUT_START": 1, "OUT_END": 1, "BLINK_START": 9, "BLINK_END": 9 };
    // Phase 1: حفظ خصائص MarkerValue ثم حذف الماركرز المراد تحديثها لمنع التصادم الذاتي (+1 فريم)
    var toInsert = [];
    var savedVals = {};
    for (var mType in markerUpdates) {
        if (!markerUpdates.hasOwnProperty(mType)) continue;
        for (var mi = markers.numKeys; mi >= 1; mi--) {
            var curMv = markers.keyValue(mi);
            if (curMv && curMv.comment === mType) {
                if (!savedVals[mType]) savedVals[mType] = curMv;
                markers.removeKey(mi);
            }
        }
        var targetTime = markerUpdates[mType];
        if (targetTime !== null && !isNaN(targetTime)) {
            toInsert.push({ type: mType, time: targetTime });
        }
    }
    // Phase 2: إدراج تصاعدي آمن حسب الزمن مع حفظ metadata الماركر
    toInsert.sort(function(a, b) { return a.time - b.time; });
    for (var ti = 0; ti < toInsert.length; ti++) {
        var ins = toInsert[ti];
        var mVal = (typeof txCloneOrCreateMarkerValue === "function")
            ? txCloneOrCreateMarkerValue(savedVals[ins.type], ins.type, MARKER_LABELS[ins.type] || 0)
            : (function() { var mv2 = new MarkerValue(ins.type); mv2.label = MARKER_LABELS[ins.type] || 0; return mv2; })();
        if (typeof txSetMarkerSafe === "function") txSetMarkerSafe(markers, ins.time, mVal, layer);
        else markers.setValueAtTime(ins.time, mVal);
    }
}

function _writeTypewriterValues(fx, tw, layerRef) {
    var targetLayer = layerRef || null;
    if (!targetLayer) {
        try { targetLayer = fx.propertyGroup(1); } catch(_eTL) {}
    }
    var isTWLayer = (targetLayer && typeof hasTypewriter === "function") ? hasTypewriter(targetLayer) : true;

    if (isTWLayer) {
        if (tw.twProgress !== undefined) _setSliderValue(fx, "TW Progress", tw.twProgress);
        if (tw.twAuto !== undefined) _setCheckboxValue(fx, "TW Auto", tw.twAuto);
        var _rev = tw.twReverse !== undefined ? tw.twReverse : tw.reverse;
        if (_rev !== undefined) _setCheckboxValue(fx, "TW Reverse", _rev);
        var _wm = tw.wordMode !== undefined ? tw.wordMode : tw.twWordByWord;
        if (_wm !== undefined) _setCheckboxValue(fx, "Word Mode", _wm);
        if (tw.randomSpeed !== undefined) _setSliderValue(fx, "Random Speed", tw.randomSpeed);
        if (tw.typeBlur !== undefined) {
            var blurCtrl = findEffectControl(fx, "Type Blur");
            if (blurCtrl) {
                _setSliderValue(fx, "Type Blur", tw.typeBlur);
            } else {
                addSlider(fx, "Type Blur", tw.typeBlur);
            }
            if (tw.typeBlur > 0 && findEffectControl(fx, "Blur Out") === null) {
                _setCheckboxValue(fx, "Blur Out", tw.blurOut !== undefined ? tw.blurOut : true);
            }
            try {
                if (targetLayer && targetLayer instanceof TextLayer) {
                    var animsTW = targetLayer.property("ADBE Text Properties").property("ADBE Text Animators");
                    if (animsTW) {
                        if (tw.typeBlur > 0) {
                            _setCheckboxValue(fx, "Show Cursor", false);
                            // Law 10: Keep "Cursor Blink" animator dormant (driven by Show Cursor == 0 / Type Blur > 0) for MOGRT live toggling!
                            var existingBlur = animsTW.property("Type Blur");
                            if (!existingBlur && typeof _createTypeBlurAnimator === "function") {
                                _createTypeBlurAnimator(animsTW, tw.typeBlur);
                            } else if (existingBlur) {
                                try {
                                    var bSel = existingBlur.property("ADBE Text Selectors").property(1);
                                    if (bSel) {
                                        var bAdv = bSel.property("ADBE Text Range Advanced");
                                        if (bAdv) {
                                            try { if (bAdv.property("ADBE Text Range Units")) bAdv.property("ADBE Text Range Units").setValue(1); } catch(_eBU) {}
                                            if (bAdv.property("ADBE Text Selector Max Amount")) {
                                                if (typeof buildBlurRangeAmountExpr === "function") {
                                                    bAdv.property("ADBE Text Selector Max Amount").expression = buildBlurRangeAmountExpr();
                                                }
                                            }
                                        }
                                        if (typeof buildBlurRangeExpr === "function") bSel.property("ADBE Text Percent Start").expression = buildBlurRangeExpr();
                                        if (typeof buildBlurRangeEndExpr === "function") bSel.property("ADBE Text Percent End").expression = buildBlurRangeEndExpr();
                                    }
                                    var bProps = existingBlur.property("ADBE Text Animator Properties");
                                    var bProp = null;
                                    if (bProps) {
                                        try {
                                            if (typeof bProps.canAddProperty !== "function" || bProps.canAddProperty("ADBE Text Blur")) {
                                                bProp = bProps.addProperty("ADBE Text Blur");
                                            }
                                        } catch(_eAddB) {}
                                        if (!bProp) {
                                            try { bProp = bProps.property("ADBE Text Blur"); } catch(_eGetB) {}
                                        }
                                    }
                                    if (bProp && typeof buildBlurAmountExpr === "function") {
                                        try {
                                            bProp.expression = buildBlurAmountExpr();
                                        } catch(_eExprB) {
                                            bProp = bProps.addProperty("ADBE Text Blur");
                                            bProp.expression = buildBlurAmountExpr();
                                        }
                                    }
                                } catch(_eUpB) {}
                            }
                        }
                        // Law 10: When tw.typeBlur <= 0, keep "Type Blur" animator dormant (Amount == 0) instead of deleting it!
                    }
                }
            } catch(eTB) {}
        }
        var justEnabledBlur = (tw.typeBlur !== undefined && tw.typeBlur > 0);
        var curBlurVal = (tw.typeBlur !== undefined) ? tw.typeBlur : _getSliderValue(fx, "Type Blur", 0);
        if (tw.blurOut !== undefined) {
            if (findEffectControl(fx, "Blur Out") !== null) _setCheckboxValue(fx, "Blur Out", tw.blurOut);
            else if (curBlurVal > 0 || tw.blurOut === false) addCheckbox(fx, "Blur Out", tw.blurOut);
        }
        if (tw.showCursor !== undefined) {
            var curTb = _getSliderValue(fx, "Type Blur", 0);
            var enableCursorNow = false;
            if (!justEnabledBlur && tw.showCursor && curTb > 0) {
                _setSliderValue(fx, "Type Blur", 0);
                // Law 10: Keep "Type Blur" animator dormant (Type Blur slider == 0)
                _setCheckboxValue(fx, "Show Cursor", true);
                enableCursorNow = true;
            } else {
                var finalShowCursor = (justEnabledBlur || curTb > 0) ? false : !!tw.showCursor;
                _setCheckboxValue(fx, "Show Cursor", finalShowCursor);
                enableCursorNow = finalShowCursor;
            }
            if (enableCursorNow) {
                try {
                    if (targetLayer && targetLayer instanceof TextLayer) {
                        var aBlink = targetLayer.property("ADBE Text Properties").property("ADBE Text Animators");
                        if (aBlink && !aBlink.property("Cursor Blink") && typeof _createCursorAnimator === "function") {
                            _createCursorAnimator(aBlink);
                            if (aBlink.property("Color Control") && typeof syncTextColorAnimator === "function") {
                                syncTextColorAnimator(targetLayer, aBlink, fx, _getColorValue(fx, "Text Color", null));
                            }
                        }
                        var mkB = targetLayer.property("ADBE Marker");
                        if (mkB && typeof txReadLayerMarkers === "function") {
                            var rmB = txReadLayerMarkers(targetLayer, "");
                            if (!rmB.hasBlinkStart || !rmB.hasBlinkEnd) {
                                var bInPt = (targetLayer.inPoint !== undefined) ? targetLayer.inPoint : 0;
                                var bsRel = (tw.blinkStart !== undefined && tw.blinkStart !== null) ? parseFloat(tw.blinkStart) : (rmB.hasInStart ? Math.max(0, rmB.inStart - 0.5) : 1);
                                var beRel = (tw.blinkEnd !== undefined && tw.blinkEnd !== null) ? parseFloat(tw.blinkEnd) : Math.max(10, (rmB.hasOutEnd ? rmB.outEnd : (rmB.hasInEnd ? rmB.inEnd : 0)) + 1);
                                if (isNaN(bsRel)) bsRel = rmB.hasInStart ? Math.max(0, rmB.inStart - 0.5) : 1;
                                if (isNaN(beRel)) beRel = 10;
                                var fStepB = (typeof txGetCompFrameStep === "function" && targetLayer.containingComp)
                                    ? txGetCompFrameStep(targetLayer.containingComp)
                                    : (1 / 25);
                                if (!isFinite(fStepB) || fStepB <= 0) fStepB = 1 / 25;
                                if (rmB.hasInStart && bsRel > rmB.inStart - fStepB) bsRel = rmB.inStart - fStepB;
                                var endFloor = rmB.hasOutEnd ? rmB.outEnd : (rmB.hasInEnd ? rmB.inEnd : 0);
                                if (beRel < endFloor + fStepB) beRel = endFloor + fStepB;
                                if (!rmB.hasBlinkStart) {
                                    var mbs = new MarkerValue("BLINK_START");
                                    mbs.label = 9;
                                    if (typeof txSetMarkerSafe === "function") txSetMarkerSafe(mkB, bInPt + bsRel, mbs, targetLayer);
                                    else mkB.setValueAtTime(bInPt + bsRel, mbs);
                                }
                                if (!rmB.hasBlinkEnd) {
                                    var mbe = new MarkerValue("BLINK_END");
                                    mbe.label = 9;
                                    if (typeof txSetMarkerSafe === "function") txSetMarkerSafe(mkB, bInPt + Math.max(0, beRel), mbe, targetLayer);
                                    else mkB.setValueAtTime(bInPt + Math.max(0, beRel), mbe);
                                }
                            }
                        }
                    }
                } catch(_eRecCur) {}
            } else if (targetLayer && typeof txRemoveMarkersSafe === "function") {
                txRemoveMarkersSafe(targetLayer, "blink");
            }
        }
        if (tw.cursorBefore !== undefined) _setCheckboxValue(fx, "Cursor Before Text", tw.cursorBefore);
        if (tw.cursorType !== undefined) _setSliderValue(fx, "Cursor Type", tw.cursorType);
        if (tw.cursorColor !== undefined) _setColorValue(fx, "Cursor Color", tw.cursorColor);
        if (tw.cursorSpacing !== undefined) _setSliderValue(fx, "Cursor Spacing", tw.cursorSpacing);
        if (tw.blinkSpeed !== undefined) _setSliderValue(fx, "Blink Speed", tw.blinkSpeed);
        if (tw.blinkInHold !== undefined) _setCheckboxValue(fx, "Blink In Hold", tw.blinkInHold);
        if (tw.boxRTL !== undefined) _setCheckboxValue(fx, "Box RTL", tw.boxRTL);
        if (tw.liveText !== undefined) _setCheckboxValue(fx, "Live Text", tw.liveText);
        if (tw.easingType !== undefined) _setSliderValue(fx, "Easing Type", tw.easingType);
        if (tw.easingStrength !== undefined) _setSliderValue(fx, "Easing Strength", tw.easingStrength);
    }

    // حجم الخط (يعمل لطبقات Typewriter عبر Font Size Slider + TextDocument، وللطبقات العادية عبر TextDocument)
    if (tw.fontSize !== undefined && tw.fontSize !== null) {
        var reqFs = parseFloat(tw.fontSize);
        if (!isNaN(reqFs) && isFinite(reqFs) && reqFs >= 0) {
            if (isTWLayer) {
                if (findEffectControl(fx, "Font Size") !== null) {
                    _setSliderValue(fx, "Font Size", reqFs);
                } else if (reqFs > 0 && typeof addSlider === "function") {
                    addSlider(fx, "Font Size", reqFs);
                }
                if (reqFs > 0 && targetLayer && targetLayer instanceof TextLayer) {
                    try {
                        var tpFs = targetLayer.property("ADBE Text Properties").property("ADBE Text Document");
                        if (tpFs && tpFs.expression && String(tpFs.expression).indexOf('"Font Size"') === -1 && typeof buildSourceTextExpr === "function") {
                            tpFs.expression = buildSourceTextExpr();
                        }
                    } catch(_eFsEx) {}
                }
            }
            if (reqFs > 0 && targetLayer && targetLayer instanceof TextLayer && typeof enforceTextDocumentProperties === "function") {
                enforceTextDocumentProperties(targetLayer, {
                    applyTypography: true,
                    typography: { fontSize: reqFs },
                    applyTextColor: false
                });
            }
        }
    }

    if (tw.tracking !== undefined && tw.tracking !== null && !isNaN(Number(tw.tracking))) {
        if (findEffectControl(fx, "Tracking") !== null) _setSliderValue(fx, "Tracking", Number(tw.tracking));
        else if (isTWLayer && typeof addSlider === "function") addSlider(fx, "Tracking", Number(tw.tracking));
    }
    if (tw.lineSpacing !== undefined && tw.lineSpacing !== null && !isNaN(Number(tw.lineSpacing))) {
        if (findEffectControl(fx, "Line Spacing") !== null) _setSliderValue(fx, "Line Spacing", Math.max(0, Number(tw.lineSpacing)));
        else if (isTWLayer && Number(tw.lineSpacing) > 0 && typeof addSlider === "function") addSlider(fx, "Line Spacing", Math.max(0, Number(tw.lineSpacing)));
    }

    // فرض اتجاه النص ومحرك التشكيل والمحاذاة على AE TextDocument (يعمل لطبقات Typewriter والعادية)
    if (tw.direction !== undefined || tw.boxRTL !== undefined) {
        var enforcedDir = (tw.direction === "rtl" || tw.direction === "ltr")
            ? tw.direction
            : (tw.boxRTL ? "rtl" : "ltr");
        if (targetLayer && targetLayer instanceof TextLayer && typeof enforceTextDocumentProperties === "function") {
            enforceTextDocumentProperties(targetLayer, {
                direction: enforcedDir,
                enforceJustification: true
            });
        }
        if (isTWLayer) {
            _setCheckboxValue(fx, "Box RTL", enforcedDir === "rtl");
        }
    }

    // Text Color (يعمل سواء كان هناك Typewriter أو طبقة نص عادية / Box فقط)
    if (tw.applyTextColor === false) {
        try {
            if (targetLayer && targetLayer instanceof TextLayer) {
                var aRmTC = targetLayer.property("ADBE Text Properties").property("ADBE Text Animators");
                if (aRmTC) removeAnimatorsByName(aRmTC, ["Color Control"]);
                fx = targetLayer.property("ADBE Effect Parade");
            }
            if (typeof removeEffectControls === "function") removeEffectControls(fx, ["Text Color"]);
        } catch(_eRmTC) {}
    } else if (tw.textColor !== undefined || tw.applyTextColor === true) {
        var desiredTextColor = (tw.textColor !== undefined) ? tw.textColor : [1, 1, 1];
        if (targetLayer && targetLayer instanceof TextLayer) {
            var anims = targetLayer.property("ADBE Text Properties").property("ADBE Text Animators");
            var freshFx = targetLayer.property("ADBE Effect Parade");
            _ensureTextColorAnimator(targetLayer, anims, freshFx, desiredTextColor);
        } else {
            _setColorValue(fx, "Text Color", desiredTextColor);
        }
    }

    if (targetLayer && targetLayer instanceof TextLayer &&
        (tw.fontSize !== undefined || tw.direction !== undefined || tw.boxRTL !== undefined || tw.tracking !== undefined || tw.lineSpacing !== undefined) &&
        typeof _updateBoxLockValues === "function") {
        try { _updateBoxLockValues(targetLayer); } catch(_eLkUpd) {}
    }

    if (!isTWLayer) return;

    // Custom cursor char & Text & Timing Markers (لطبقات Typewriter فقط)
    try {
        var layer = targetLayer || fx.propertyGroup(1);
        if (layer && layer instanceof TextLayer) {
            var effCurType = (tw.cursorType !== undefined && tw.cursorType !== null)
                ? parseInt(tw.cursorType, 10)
                : Math.round(_getSliderValue(fx, "Cursor Type", 0));
            if (tw.customCursor !== undefined && effCurType === -1) {
                var curMarkers = layer.property("ADBE Marker");
                if (curMarkers) {
                    var curFound = false;
                    for (var ci = 1; ci <= curMarkers.numKeys; ci++) {
                        var cmv = curMarkers.keyValue(ci);
                        if (cmv.comment && cmv.comment.indexOf("CURSOR_CHAR:") === 0) {
                            cmv.comment = "CURSOR_CHAR:" + tw.customCursor;
                            curMarkers.setValueAtKey(ci, cmv);
                            curFound = true;
                            break;
                        }
                    }
                    if (!curFound && tw.customCursor !== "") {
                        var ncm = new MarkerValue("CURSOR_CHAR:" + tw.customCursor);
                        ncm.label = 9;
                        var curMetaT = Math.min(-11.0, ((layer.inPoint !== undefined) ? layer.inPoint : 0) - 11.0);
                        if (typeof txSetMarkerSafe === "function") txSetMarkerSafe(curMarkers, curMetaT, ncm, layer);
                        else curMarkers.setValueAtTime(curMetaT, ncm);
                    }
                }
            }
            if (tw.customText !== undefined && tw.customText !== null) {
                var liveTextDir = (tw.direction === "rtl" || tw.direction === "ltr")
                    ? tw.direction
                    : ((tw.boxRTL !== undefined) ? (tw.boxRTL ? "rtl" : "ltr") : undefined);
                if (typeof enforceTextDocumentProperties === "function") {
                    enforceTextDocumentProperties(layer, {
                        text: String(tw.customText),
                        direction: liveTextDir,
                        enforceJustification: (liveTextDir !== undefined)
                    });
                } else {
                    var textProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
                    var wasExprEnabled = textProp.expressionEnabled;
                    if (wasExprEnabled) textProp.expressionEnabled = false;
                    try {
                        var curDoc = textProp.value;
                        if (curDoc.text !== tw.customText) {
                            curDoc.text = tw.customText;
                            textProp.setValue(curDoc);
                        }
                    } finally {
                        if (wasExprEnabled) textProp.expressionEnabled = true;
                    }
                }
                if (typeof setOriginalText === "function") {
                    setOriginalText(layer, tw.customText);
                }
                _updateTextMarker(layer.property("ADBE Marker"), tw.customText, layer);
                if (typeof _updateBoxLockValues === "function") {
                    _updateBoxLockValues(layer);
                }
            }
            if (tw.inStart !== undefined || tw.inEnd !== undefined || tw.outStart !== undefined || tw.outEnd !== undefined || tw.noOut !== undefined || tw.blinkStart !== undefined || tw.blinkEnd !== undefined) {
                _updateTypewriterTimingMarkers(layer, tw);
            }
        }
    } catch(_eTwEx) {}
}

function _writeBoxValues(fx, bx, layerRef, compRef) {
    var wantsStrokeOrOpacity = (bx.strokeTop !== undefined || bx.strokeRight !== undefined || bx.strokeBottom !== undefined || bx.strokeLeft !== undefined || bx.boxOpacity !== undefined || bx.strokeAlign !== undefined || bx.strokeCap !== undefined || bx.strokeJoin !== undefined);
    var needsFullRoundUpgrade = (bx.cornerFullRound === true && findEffectControl(fx, "Corner Full Round") === null);
    var needsSideUpgrade = needsFullRoundUpgrade || (wantsStrokeOrOpacity && (
        findEffectControl(fx, "Stroke Top") === null ||
        findEffectControl(fx, "Box Opacity") === null ||
        findEffectControl(fx, "Stroke Align") === null ||
        (layerRef && compRef && typeof needsBoxStrokeUpgrade === "function" && needsBoxStrokeUpgrade(layerRef, compRef))
    ));

    // التحويل الحي بين الصندوق البسيط وصندوق 4 زوايا أو ترقية الطبقات القديمة لدعم الشفافية الكلية وأضلاع الحدود
    if (layerRef && compRef &&
        typeof hasBox === "function" && hasBox(layerRef, compRef) &&
        typeof _removeBox === "function" && typeof _createBox === "function" &&
        (bx.use4Corners !== undefined || needsSideUpgrade)) {
        var currently4Corners = (findEffectControl(fx, "Corner TL") !== null);
        var modeChanged = (bx.use4Corners !== undefined) && (Boolean(bx.use4Corners) !== currently4Corners);
        if (modeChanged || needsSideUpgrade) {
            var currentBox = _readBoxValues(fx);
            var mergedBox = {};
            var bk;
            for (bk in currentBox) {
                if (currentBox.hasOwnProperty(bk)) mergedBox[bk] = currentBox[bk];
            }
            for (bk in bx) {
                if (bx.hasOwnProperty(bk) && bx[bk] !== undefined) mergedBox[bk] = bx[bk];
            }
            mergedBox.use4Corners = (bx.use4Corners !== undefined) ? Boolean(bx.use4Corners) : currently4Corners;
            if (bx.use4Corners === true && bx.cornerFullRound === undefined) {
                mergedBox.cornerFullRound = false;
            }
            if (mergedBox.use4Corners) {
                var baseR = (currentBox.cornerRadius != null) ? currentBox.cornerRadius : 16;
                if (mergedBox.cornerTL == null) mergedBox.cornerTL = baseR;
                if (mergedBox.cornerTR == null) mergedBox.cornerTR = baseR;
                if (mergedBox.cornerBR == null) mergedBox.cornerBR = baseR;
                if (mergedBox.cornerBL == null) mergedBox.cornerBL = baseR;
            } else {
                if (mergedBox.cornerRadius == null) {
                    mergedBox.cornerRadius = (currentBox.cornerTL != null) ? currentBox.cornerTL : 16;
                }
            }
            var oldBoxL = null;
            try {
                if (typeof _findAssociatedBoxLayer === "function") oldBoxL = _findAssociatedBoxLayer(layerRef, compRef);
                if (!oldBoxL && typeof findBoxLayerById === "function" && typeof getBaseId === "function") oldBoxL = findBoxLayerById(compRef, getBaseId(layerRef));
            } catch(_eOldB) {}
            if (mergedBox.parentToText === undefined) {
                mergedBox.parentToText = oldBoxL ? (oldBoxL.parent === layerRef) : true;
            }
            if (mergedBox.hideWhenEmpty === undefined) {
                var prevHideWhenEmpty = true;
                try {
                    if (oldBoxL) {
                        var rootVec = oldBoxL.property("ADBE Root Vectors Group");
                        var boxGrp = rootVec ? (rootVec.property("Box") || rootVec.property("ADBE Vector Group")) : null;
                        var boxCont = boxGrp ? boxGrp.property("ADBE Vectors Group") : null;
                        var fillOpProp = null;
                        if (boxCont) {
                            var fillGrp = boxCont.property("Fill");
                            if (fillGrp && fillGrp.property("ADBE Vectors Group")) {
                                var fGraphic = fillGrp.property("ADBE Vectors Group").property("ADBE Vector Graphic - Fill");
                                if (fGraphic) fillOpProp = fGraphic.property("ADBE Vector Fill Opacity");
                            }
                            if (!fillOpProp) {
                                var legacyFill = boxCont.property("ADBE Vector Graphic - Fill");
                                if (legacyFill) fillOpProp = legacyFill.property("ADBE Vector Fill Opacity");
                            }
                        }
                        if (fillOpProp && fillOpProp.expression) {
                            var hweStr = String(fillOpProp.expression);
                            prevHideWhenEmpty = (
                                hweStr.indexOf("sourceText") !== -1 ||
                                hweStr.indexOf("Hide When Empty") !== -1 ||
                                hweStr.indexOf("txt.length") !== -1 ||
                                hweStr.indexOf("sourceRectAtTime") !== -1 ||
                                hweStr.indexOf("hideWhenEmpty") !== -1
                            );
                        }
                    }
                } catch(_eHwe) {}
                mergedBox.hideWhenEmpty = prevHideWhenEmpty;
            }
            _removeBox(layerRef, compRef);
            _createBox(layerRef, compRef, mergedBox);
            return;
        }
    }

    if (bx.paddingLeft !== undefined) _setSliderValue(fx, "Padding Left", bx.paddingLeft);
    if (bx.paddingRight !== undefined) _setSliderValue(fx, "Padding Right", bx.paddingRight);
    if (bx.paddingTop !== undefined) _setSliderValue(fx, "Padding Top", bx.paddingTop);
    if (bx.paddingBottom !== undefined) _setSliderValue(fx, "Padding Bottom", bx.paddingBottom);
    
    if (bx.cornerFullRound !== undefined) {
        if (findEffectControl(fx, "Corner Full Round") !== null) {
            _setCheckboxValue(fx, "Corner Full Round", bx.cornerFullRound);
        }
    }
    if (bx.use4Corners === true || (bx.use4Corners === undefined && findEffectControl(fx, "Corner TL") !== null)) {
        var hasExplicit4 = (bx.cornerTL !== undefined && bx.cornerTL !== null) ||
            (bx.cornerTR !== undefined && bx.cornerTR !== null) ||
            (bx.cornerBR !== undefined && bx.cornerBR !== null) ||
            (bx.cornerBL !== undefined && bx.cornerBL !== null);
        if (hasExplicit4) {
            if (bx.cornerTL !== undefined && bx.cornerTL !== null) _setSliderValue(fx, "Corner TL", bx.cornerTL);
            if (bx.cornerTR !== undefined && bx.cornerTR !== null) _setSliderValue(fx, "Corner TR", bx.cornerTR);
            if (bx.cornerBR !== undefined && bx.cornerBR !== null) _setSliderValue(fx, "Corner BR", bx.cornerBR);
            if (bx.cornerBL !== undefined && bx.cornerBL !== null) _setSliderValue(fx, "Corner BL", bx.cornerBL);
        } else if (bx.cornerRadius !== undefined && bx.cornerRadius !== null) {
            _setSliderValue(fx, "Corner Radius", bx.cornerRadius);
            _setSliderValue(fx, "Corner TL", bx.cornerRadius);
            _setSliderValue(fx, "Corner TR", bx.cornerRadius);
            _setSliderValue(fx, "Corner BR", bx.cornerRadius);
            _setSliderValue(fx, "Corner BL", bx.cornerRadius);
        }
    } else {
        if (bx.cornerRadius !== undefined && bx.cornerRadius !== null) {
            _setSliderValue(fx, "Corner Radius", bx.cornerRadius);
            _setSliderValue(fx, "Corner TL", bx.cornerRadius);
            _setSliderValue(fx, "Corner TR", bx.cornerRadius);
            _setSliderValue(fx, "Corner BR", bx.cornerRadius);
            _setSliderValue(fx, "Corner BL", bx.cornerRadius);
        }
    }
    
    if (bx.strokeWidth !== undefined) {
        var prevSW = _getSliderValue(fx, "Stroke Width", 0);
        var curSO = _getSliderValue(fx, "Stroke Opacity", 0);
        _setSliderValue(fx, "Stroke Width", bx.strokeWidth);
        if (bx.strokeWidth > 0 && prevSW <= 0 && bx.strokeOpacity === undefined && curSO <= 0) {
            _setSliderValue(fx, "Stroke Opacity", 100);
        }
    }
    if (bx.strokeOpacity !== undefined) _setSliderValue(fx, "Stroke Opacity", bx.strokeOpacity);
    if (bx.strokeColor !== undefined) _setColorValue(fx, "Stroke Color", bx.strokeColor);
    if (bx.strokeTop !== undefined) _setCheckboxValue(fx, "Stroke Top", bx.strokeTop);
    if (bx.strokeRight !== undefined) _setCheckboxValue(fx, "Stroke Right", bx.strokeRight);
    if (bx.strokeBottom !== undefined) _setCheckboxValue(fx, "Stroke Bottom", bx.strokeBottom);
    if (bx.strokeLeft !== undefined) _setCheckboxValue(fx, "Stroke Left", bx.strokeLeft);
    if (bx.strokeAlign !== undefined) {
        if (findEffectControl(fx, "Stroke Align") === null) addSlider(fx, "Stroke Align", bx.strokeAlign);
        else _setSliderValue(fx, "Stroke Align", bx.strokeAlign);
    }
    if (bx.strokeCap !== undefined) {
        if (findEffectControl(fx, "Stroke Cap") === null) addSlider(fx, "Stroke Cap", bx.strokeCap);
        else _setSliderValue(fx, "Stroke Cap", bx.strokeCap);
    }
    if (bx.strokeJoin !== undefined) {
        if (findEffectControl(fx, "Stroke Join") === null) addSlider(fx, "Stroke Join", bx.strokeJoin);
        else _setSliderValue(fx, "Stroke Join", bx.strokeJoin);
    }
    if ((bx.strokeCap !== undefined || bx.strokeJoin !== undefined) && layerRef && compRef && typeof syncBoxStrokeStyle === "function") {
        syncBoxStrokeStyle(layerRef, compRef, bx.strokeCap, bx.strokeJoin);
    }
    if (bx.strokeDash !== undefined) _setSliderValue(fx, "Stroke Dash", bx.strokeDash);
    if (bx.strokeGap !== undefined) _setSliderValue(fx, "Stroke Gap", bx.strokeGap);
    if (bx.boxOpacity !== undefined) _setSliderValue(fx, "Box Opacity", bx.boxOpacity);
    if (bx.fillOpacity !== undefined) _setSliderValue(fx, "Fill Opacity", bx.fillOpacity);
    if (bx.fillColor !== undefined) _setColorValue(fx, "Fill Color", bx.fillColor);
    if (bx.trimStart !== undefined) _setSliderValue(fx, "Trim Start", bx.trimStart);
    if (bx.trimEnd !== undefined) _setSliderValue(fx, "Trim End", bx.trimEnd);
    if (bx.trimOffset !== undefined) _setSliderValue(fx, "Trim Offset", bx.trimOffset);
    if (bx.pathOffset !== undefined) _setSliderValue(fx, "Path Offset", bx.pathOffset);
    if (bx.lockBoxSize !== undefined) {
        _setCheckboxValue(fx, "Lock Box Size", bx.lockBoxSize);
        if (bx.lockBoxSize === true && layerRef && typeof _updateBoxLockValues === "function") {
            try { _updateBoxLockValues(layerRef); } catch(_eUpLkB) {}
        }
    }
}

function _writeMotionValues(fx, mt, layerRef) {
    var targetLayer = layerRef || null;
    if (!targetLayer) {
        try { targetLayer = fx.propertyGroup(1); } catch(_eMLW) {}
    }

    _ensureMotionControl(fx, "Motion In Start", mt.inStart, 0, "slider");
    _ensureMotionControl(fx, "Motion In End", mt.inEnd, 0.8, "slider");
    _ensureMotionControl(fx, "Motion Out Start", mt.outStart, -1, "slider");
    _ensureMotionControl(fx, "Motion Out End", mt.outEnd, -1, "slider");
    _ensureMotionControl(fx, "Motion Sync Mode", mt.syncMode, 0, "slider");

    if (targetLayer) {
        var effSync = (mt.syncMode !== undefined) ? parseInt(mt.syncMode, 10) : parseInt(_getSliderValue(fx, "Motion Sync Mode", 0), 10);
        if (mt.syncMode !== undefined && effSync !== 2) {
            if (typeof txRemoveMarkersSafe === "function") {
                txRemoveMarkersSafe(targetLayer, "motion");
            }
        } else if (effSync === 2 && (mt.syncMode !== undefined || mt.inStart !== undefined || mt.inEnd !== undefined || mt.outStart !== undefined || mt.outEnd !== undefined)) {
            if (typeof txWriteLayerMarkers === "function") {
                var existingMM = (typeof txReadLayerMarkers === "function") ? txReadLayerMarkers(targetLayer, "M_") : null;
                var rawInS = (mt.inStart !== undefined) ? mt.inStart : ((existingMM && existingMM.hasInStart) ? existingMM.inStart : _getSliderValue(fx, "Motion In Start", 0));
                var rawInE = (mt.inEnd !== undefined) ? mt.inEnd : ((existingMM && existingMM.hasInEnd) ? existingMM.inEnd : _getSliderValue(fx, "Motion In End", 0.8));
                var rawOutS = (mt.outStart !== undefined) ? mt.outStart : ((existingMM && existingMM.hasOutStart) ? existingMM.outStart : _getSliderValue(fx, "Motion Out Start", -1));
                var rawOutE = (mt.outEnd !== undefined) ? mt.outEnd : ((existingMM && existingMM.hasOutEnd) ? existingMM.outEnd : _getSliderValue(fx, "Motion Out End", -1));
                var normMT = (typeof txNormalizeTiming === "function")
                    ? txNormalizeTiming({
                        inStart: rawInS,
                        inEnd: rawInE,
                        outStart: rawOutS,
                        outEnd: rawOutE,
                        outEnable: (rawOutS >= 0 && rawOutE >= 0)
                    }, false)
                    : { inStart: rawInS, inEnd: rawInE, outStart: rawOutS, outEnd: rawOutE };
                var placedInspM = txWriteLayerMarkers(targetLayer, {
                    timing: normMT,
                    prefix: "M_",
                    includeBlink: false,
                    clearBlink: false
                });
                if (placedInspM) {
                    if (placedInspM.inStart !== null) _ensureMotionControl(fx, "Motion In Start", placedInspM.inStart, 0, "slider");
                    if (placedInspM.inEnd !== null) _ensureMotionControl(fx, "Motion In End", placedInspM.inEnd, 0.8, "slider");
                    if (placedInspM.outStart !== null) _ensureMotionControl(fx, "Motion Out Start", placedInspM.outStart, -1, "slider");
                    if (placedInspM.outEnd !== null) _ensureMotionControl(fx, "Motion Out End", placedInspM.outEnd, -1, "slider");
                }
            }
        }
    }
    var _resolveInspMotionExpr = function(exprName, fallbackFn) {
        if (typeof buildMotionExpression === "function") {
            try {
                var builtE = buildMotionExpression(exprName, ["easing", "timing"]);
                if (builtE && builtE.length > 50) return builtE;
            } catch(_eBM) {}
        }
        return (typeof fallbackFn === "function") ? fallbackFn() : "";
    };
    // Position IN
    _ensureMotionControl(fx, "Animate Position", mt.animatePosition, false, "checkbox");
    if (mt.animatePosition === true && targetLayer) {
        try {
            var trPosM = targetLayer.property("ADBE Transform Group");
            var posPropM = trPosM ? trPosM.property("ADBE Position") : null;
            if (posPropM) {
                var posExprM = _resolveInspMotionExpr("position", (typeof _getMotionPositionExprV2 === "function") ? _getMotionPositionExprV2 : null);
                if (posExprM) {
                    if (posPropM.dimensionsSeparated) {
                        var pxM = trPosM.property("ADBE Position_0");
                        var pyM = trPosM.property("ADBE Position_1");
                        var sepRe = /value\.length\s*>\s*2\s*\?\s*\[value\[0\]\s*\+\s*oX,\s*value\[1\]\s*\+\s*oY,\s*value\[2\]\]\s*:\s*value\s*\+\s*\[oX,\s*oY\]\s*;/;
                        if (pxM && (!pxM.expression || pxM.expression === "")) pxM.expression = posExprM.replace(sepRe, "value + oX;");
                        if (pyM && (!pyM.expression || pyM.expression === "")) pyM.expression = posExprM.replace(sepRe, "value + oY;");
                    } else if (!posPropM.expression || posPropM.expression === "") {
                        posPropM.expression = posExprM;
                    }
                }
            }
        } catch(_eBindPosM) {}
    }
    _ensureMotionControl(fx, "Pos From X", mt.posFromX, 0, "slider");
    _ensureMotionControl(fx, "Pos From Y", mt.posFromY, 0, "slider");
    _ensureMotionControl(fx, "Pos To X", mt.posToX, 0, "slider");
    _ensureMotionControl(fx, "Pos To Y", mt.posToY, 0, "slider");
    // Position OUT
    _ensureMotionControl(fx, "Pos Link Mode", mt.posLinkMode, 0, "slider");
    _ensureMotionControl(fx, "Pos Out From X", mt.posOutFromX, 0, "slider");
    _ensureMotionControl(fx, "Pos Out From Y", mt.posOutFromY, 0, "slider");
    _ensureMotionControl(fx, "Pos Out To X", mt.posOutToX, 0, "slider");
    _ensureMotionControl(fx, "Pos Out To Y", mt.posOutToY, 0, "slider");
    // Scale IN
    _ensureMotionControl(fx, "Animate Scale", mt.animateScale, false, "checkbox");
    if (mt.animateScale === true && targetLayer) {
        try {
            var scPropM = targetLayer.property("ADBE Transform Group").property("ADBE Scale");
            if (scPropM && (!scPropM.expression || scPropM.expression === "")) {
                var scExprM = _resolveInspMotionExpr("scale", (typeof _getMotionScaleExprV2 === "function") ? _getMotionScaleExprV2 : null);
                if (scExprM) scPropM.expression = scExprM;
            }
        } catch(_eBindScM) {}
    }
    _ensureMotionControl(fx, "Scale From", mt.scaleFrom, 100, "slider");
    _ensureMotionControl(fx, "Scale To", mt.scaleTo, 100, "slider");
    // Scale OUT
    _ensureMotionControl(fx, "Scale Link Mode", mt.scaleLinkMode, 0, "slider");
    _ensureMotionControl(fx, "Scale Out From", mt.scaleOutFrom, 100, "slider");
    _ensureMotionControl(fx, "Scale Out To", mt.scaleOutTo, 100, "slider");
    // Rotation IN
    _ensureMotionControl(fx, "Animate Rotation", mt.animateRotation, false, "checkbox");
    if (mt.animateRotation === true && targetLayer) {
        try {
            var rtPropM = targetLayer.property("ADBE Transform Group").property("ADBE Rotate Z");
            if (rtPropM && (!rtPropM.expression || rtPropM.expression === "")) {
                var rtExprM = _resolveInspMotionExpr("rotation", (typeof _getMotionRotationExprV2 === "function") ? _getMotionRotationExprV2 : null);
                if (rtExprM) rtPropM.expression = rtExprM;
            }
        } catch(_eBindRtM) {}
    }
    _ensureMotionControl(fx, "Rot From", mt.rotFrom, 0, "slider");
    _ensureMotionControl(fx, "Rot To", mt.rotTo, 0, "slider");
    // Rotation OUT
    _ensureMotionControl(fx, "Rot Link Mode", mt.rotLinkMode, 0, "slider");
    _ensureMotionControl(fx, "Rot Out From", mt.rotOutFrom, 0, "slider");
    _ensureMotionControl(fx, "Rot Out To", mt.rotOutTo, 0, "slider");
    // Opacity IN
    _ensureMotionControl(fx, "Animate Opacity", mt.animateOpacity, false, "checkbox");
    if (mt.animateOpacity === true && targetLayer) {
        try {
            var opPropM = targetLayer.property("ADBE Transform Group").property("ADBE Opacity");
            if (opPropM && (!opPropM.expression || opPropM.expression === "")) {
                var opExprM = _resolveInspMotionExpr("opacity", (typeof _getMotionOpacityExprV2 === "function") ? _getMotionOpacityExprV2 : null);
                if (opExprM) opPropM.expression = opExprM;
            }
        } catch(_eBindOpM) {}
    }
    _ensureMotionControl(fx, "Opacity From", mt.opacityFrom, 0, "slider");
    _ensureMotionControl(fx, "Opacity To", mt.opacityTo, 100, "slider");
    // Opacity OUT
    _ensureMotionControl(fx, "Opacity Link Mode", mt.opacityLinkMode, 0, "slider");
    _ensureMotionControl(fx, "Opacity Out From", mt.opacityOutFrom, 100, "slider");
    _ensureMotionControl(fx, "Opacity Out To", mt.opacityOutTo, 0, "slider");
    // Easing
    _ensureMotionControl(fx, "Motion Easing Type", mt.easingType, 1, "slider");
    _ensureMotionControl(fx, "Motion Easing Strength", mt.easingStrength, 100, "slider");
    // Physics Dynamics
    _ensureMotionControl(fx, "Spring Stiffness", mt.springStiffness, 180, "slider");
    _ensureMotionControl(fx, "Spring Damping", mt.springDamping, 18, "slider");
    _ensureMotionControl(fx, "Spring Mass", mt.springMass, 1.0, "slider");
    _ensureMotionControl(fx, "Spring Velocity Boost", mt.springVelocityBoost, 0, "slider");
}


// ═══════════════════════════════════════════════════════════════════
// WRITE EFFECT VALUES TO MULTIPLE LAYERS
// ═══════════════════════════════════════════════════════════════════

/**
 * كتابة قيم Effect Controls لجميع الطبقات المحددة
 */
function setLayerEffectValuesMulti(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (opts.expectedCompId !== undefined && opts.expectedCompId !== null) {
            var expCidM = Number(opts.expectedCompId);
            var curCidM = 0;
            try { curCidM = comp.id || 0; } catch(_eCIDSM) {}
            if (isFinite(expCidM) && expCidM > 0 && curCidM > 0 && curCidM !== expCidM) {
                return JSON.stringify({ success: false, staleTarget: true, error: "Active composition changed before update" });
            }
        }
        
        var layers = getSelectedTextLayers(comp);
        if (layers.length === 0) return error("Select text layers");
        
        app.beginUndoGroup("TEXTORO - Inspector Multi Update");
        undoStarted = true;
        
        var updatedCount = 0;
        var lockedSkipped = 0;
        var savedSelection = [];
        for (var si = 0; si < layers.length; si++) savedSelection.push(layers[si]);
        
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            if (!layer || layer.locked) { lockedSkipped++; continue; }
            var fx = layer.property("ADBE Effect Parade");
            var hasTW = hasTypewriter(layer);
            var hasBX = hasBox(layer, comp);
            var layerUpdated = false;
            
            // تحديث قيم Typewriter (أو لون/حجم/اتجاه النص للطبقات العادية/Box)
            if (opts.typewriter && (
                hasTW ||
                opts.typewriter.textColor !== undefined ||
                opts.typewriter.applyTextColor !== undefined ||
                opts.typewriter.fontSize !== undefined ||
                opts.typewriter.direction !== undefined ||
                opts.typewriter.boxRTL !== undefined ||
                opts.typewriter.tracking !== undefined ||
                opts.typewriter.lineSpacing !== undefined
            )) {
                _writeTypewriterValues(fx, opts.typewriter, layer);
                layerUpdated = true;
            }
            
            // تحديث قيم Box إذا كان موجوداً
            if (hasBX && opts.box) {
                _writeBoxValues(fx, opts.box, layer, comp);
                layerUpdated = true;
            }
            
            // تحديث قيم Motion إذا كان موجوداً
            var hasMT = typeof hasMotion === "function" ? hasMotion(layer) : false;
            if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO Inspector] hasMotion: " + hasMT + ", opts.motion: " + (opts.motion ? "yes" : "no"));
            if (hasMT && opts.motion) {
                _debugLog("[TEXTORO Inspector] Motion OUT values: posLinkMode=" + opts.motion.posLinkMode);
                _writeMotionValues(fx, opts.motion, layer);
                layerUpdated = true;
            }

            if (layerUpdated) updatedCount++;
        }

        // استعادة التحديد المتعدد في حال أعاد _createBox تحديد طبقة الصندوق المستحدثة
        if (savedSelection.length > 1) {
            try {
                for (var dsi = 1; dsi <= comp.numLayers; dsi++) {
                    if (comp.layer(dsi).selected) comp.layer(dsi).selected = false;
                }
                for (var rsi = 0; rsi < savedSelection.length; rsi++) {
                    try { savedSelection[rsi].selected = true; } catch(_eRS) {}
                }
            } catch(_eRestSel) {}
        }
        
        app.endUndoGroup();
        undoStarted = false;
        if (updatedCount === 0 && lockedSkipped > 0) return error("Selected text layers are locked");
        return success("Updated " + updatedCount + " layers");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════

function _getSliderValue(fx, name, defaultVal) {
    var ctrl = findEffectControl(fx, name);
    if (!ctrl) return defaultVal;
    try { return ctrl.property(1).value; } catch(e) { return defaultVal; }
}

function _getCheckboxValue(fx, name, defaultVal) {
    var ctrl = findEffectControl(fx, name);
    if (!ctrl) return defaultVal;
    try { return ctrl.property(1).value === 1; } catch(e) { return defaultVal; }
}

function _getColorValue(fx, name, defaultVal) {
    var ctrl = findEffectControl(fx, name);
    if (!ctrl) return defaultVal;
    try {
        var c = ctrl.property(1).value;
        return [c[0], c[1], c[2]];
    } catch(e) { return defaultVal; }
}

function _setPropValueSafe(prop, val) {
    if (!prop) return;
    if (prop.numKeys && prop.numKeys > 0) {
        var c = (typeof getActiveComp === "function") ? getActiveComp() : null;
        var t = c ? c.time : 0;
        prop.setValueAtTime(t, val);
    } else {
        prop.setValue(val);
    }
}

function _setSliderValue(fx, name, value) {
    if (value === null || value === undefined) return;
    var ctrl = findEffectControl(fx, name);
    if (!ctrl) {
        _debugLog("[TEXTORO] _setSliderValue: Control not found: " + name);
        return;
    }
    try { 
        _setPropValueSafe(ctrl.property(1), value);
        _debugLog("[TEXTORO] _setSliderValue: Set " + name + " = " + value);
    } catch(e) {
        _debugLog("[TEXTORO] _setSliderValue ERROR: " + name + " - " + e.toString());
    }
}

function _setCheckboxValue(fx, name, value) {
    if (value === null || value === undefined) return;
    var ctrl = findEffectControl(fx, name);
    if (!ctrl) {
        try {
            addCheckbox(fx, name, value);
            _debugLog("[TEXTORO] _setCheckboxValue: Added missing control: " + name + " = " + value);
        } catch(e) {
            _debugLog("[TEXTORO] _setCheckboxValue: Control not found and cannot add: " + name);
        }
        return;
    }
    try { _setPropValueSafe(ctrl.property(1), value ? 1 : 0); } catch(e) { _debugLog("[TEXTORO] Warning: Could not set checkbox: " + e.toString()); }
}

function _setColorValue(fx, name, value) {
    if (value === null || value === undefined) return;
    var ctrl = findEffectControl(fx, name);
    if (!ctrl) {
        // محاولة إنشاء Effect Control للون إذا لم يكن موجوداً
        try {
            var rgbValue;
            if (txIsArray(value)) {
                rgbValue = value;
            } else if (typeof value === "string") {
                rgbValue = hexToRgb(value);
            } else {
                if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _setColorValue: Unknown value type for " + name);
                return;
            }
            
            // التأكد من أن القيم بين 0 و 1
            if (rgbValue[0] > 1 || rgbValue[1] > 1 || rgbValue[2] > 1) {
                rgbValue = [rgbValue[0] / 255, rgbValue[1] / 255, rgbValue[2] / 255];
            }
            
            addColor(fx, name, rgbValue);
            if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _setColorValue: Created missing control: " + name + " = [" + rgbValue.join(", ") + "]");
            return;
        } catch(e) {
            if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _setColorValue: Control not found and cannot create: " + name + " - " + e.toString());
            return;
        }
    }
    
    try {
        var rgbValue;
        
        // التحقق من نوع القيمة
        if (txIsArray(value)) {
            // القيمة بالفعل RGB array [r, g, b]
            rgbValue = value;
        } else if (typeof value === "string") {
            // القيمة hex string مثل "#ffffff"
            rgbValue = hexToRgb(value);
        } else {
            if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _setColorValue: Unknown value type for " + name);
            return;
        }
        
        // التأكد من أن القيم بين 0 و 1
        if (rgbValue[0] > 1 || rgbValue[1] > 1 || rgbValue[2] > 1) {
            // القيم بين 0-255، نحولها إلى 0-1
            rgbValue = [rgbValue[0] / 255, rgbValue[1] / 255, rgbValue[2] / 255];
        }
        
        _setPropValueSafe(ctrl.property(1), rgbValue);
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _setColorValue: Set " + name + " = [" + rgbValue.join(", ") + "]");
    } catch(e) {
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _setColorValue ERROR: " + name + " - " + e.toString());
    }
}

function _ensureMotionControl(fx, name, value, defaultVal, type) {
    if (value === undefined || value === null) return;
    var finalValue = value;
    var ctrl = findEffectControl(fx, name);
    
    if (!ctrl) {
        try {
            if (type === "checkbox") addCheckbox(fx, name, finalValue);
            else addSlider(fx, name, finalValue);
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _ensureMotionControl: Created " + name + " = " + finalValue);
        } catch(e) {
            if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _ensureMotionControl ERROR creating " + name + ": " + e.toString());
        }
    } else {
        try {
            if (type === "checkbox") _setPropValueSafe(ctrl.property(1), finalValue ? 1 : 0);
            else _setPropValueSafe(ctrl.property(1), finalValue);
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _ensureMotionControl: Updated " + name + " = " + finalValue);
        } catch(e) {
            if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] _ensureMotionControl ERROR updating " + name + ": " + e.toString());
        }
    }
}

/**
 * إنشاء أو تحديث Text Color Animator
 * يُستخدم عندما يكون Effect Control "Text Color" غير موجود
 */
function _ensureTextColorAnimator(textLayer, animators, fx, textColor) {
    syncTextColorAnimator(textLayer, animators, fx, textColor);
}

_debugLog("[TEXTORO] InspectorManager module loaded!");




// Backward compatibility aliases
var InspectorManager = this;
var SogaManager = InspectorManager;
