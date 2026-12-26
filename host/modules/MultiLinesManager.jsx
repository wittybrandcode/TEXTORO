/**
 * TEXTORO - Multi-Lines Manager Module
 * إدارة تقسيم الأسطر المتعددة
 * v1.0.0
 * 
 * Dependencies: Config.jsx, Utilities.jsx, TypewriterManager.jsx, BoxManager.jsx
 */

_debugLog("[TEXTORO] Loading MultiLinesManager module...");

// Module load flag
var MULTILINESMANAGER_MODULE_LOADED = true;

// ═══════════════════════════════════════════════════════════════════
// MULTI-SELECTION HELPERS
// ═══════════════════════════════════════════════════════════════════

// NOTE: getSelectedTextLayers() is defined in Utilities.jsx (Single Source of Truth)
// All modules should use the shared function from Utilities.jsx

/**
 * التحقق من عدد طبقات النص المحددة
 */
function getMultiSelectionInfo() {
    try {
        var comp = getActiveComp();
        if (!comp) return success("", { count: 0 });
        
        var layers = getSelectedTextLayers(comp);
        return success("", { count: layers.length });
        
    } catch(e) {
        return success("", { count: 0 });
    }
}

// ═══════════════════════════════════════════════════════════════════
// SPLIT TEXT TO LAYERS
// ═══════════════════════════════════════════════════════════════════

/**
 * تقسيم النص المتعدد الأسطر إلى طبقات منفصلة
 */
function splitTextToLayers(optsJSON) {
    var manageUndo = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var sourceLayer = getSelectedTextLayer(comp);
        if (!sourceLayer) return error("Select a text layer");
        if (sourceLayer.locked) return error("Selected text layer is locked");
        
        var textProp = sourceLayer.property("ADBE Text Properties").property("ADBE Text Document");
        var fxSrc = sourceLayer.property("ADBE Effect Parade");
        var liveCtrlSrc = (fxSrc && typeof findEffectControl === "function") ? findEffectControl(fxSrc, "Live Text") : null;
        var isLiveSrc = liveCtrlSrc ? (liveCtrlSrc.property(1).value == 1) : false;

        var wasExprEnabled = false;
        var fullText = "";
        try {
            try {
                if (textProp.expressionEnabled) {
                    wasExprEnabled = true;
                    textProp.expressionEnabled = false;
                }
            } catch(_eDis) {}
            var textDoc = textProp.value;
            if (isLiveSrc && textProp) {
                try {
                    var liveDocSrc = textProp.valueAtTime(comp.time, true);
                    if (liveDocSrc && liveDocSrc.text !== undefined && liveDocSrc.text !== null && String(liveDocSrc.text).length > 0) {
                        fullText = String(liveDocSrc.text);
                    }
                } catch(_eLiveSrc) {}
            }
            if (!fullText && typeof getOriginalText === "function") {
                var origComment = getOriginalText(sourceLayer);
                if (origComment && origComment.length > 0) fullText = origComment;
            }
            if (!fullText && typeof getTextFromMarker === "function") {
                var origMarker = getTextFromMarker(sourceLayer.property("ADBE Marker"));
                if (origMarker && origMarker.length > 0) fullText = origMarker;
            }
            if (!fullText) fullText = textDoc.text || "";
        } finally {
            if (wasExprEnabled) {
                try { textProp.expressionEnabled = true; } catch(_eRe) {}
            }
        }
        
        var lines = fullText.split(/\r\n|\r|\n|\u0003/);
        var validLines = [];
        for (var i = 0; i < lines.length; i++) {
            if (lines[i].length > 0) validLines.push(lines[i]);
        }
        
        if (validLines.length < 2) {
            return error("Text does not contain multiple lines");
        }
        
        manageUndo = !opts._skipUndo;
        if (manageUndo) app.beginUndoGroup("TEXTORO - Split Lines");
        
        var lineSpacing = toFiniteNumber(opts.lineSpacing, 10);
        var alignment = opts.alignment || "center";
        var deleteOriginal = opts.deleteOriginal === true;
        
        var _readPreTr = function(prop) {
            try { return prop.valueAtTime(comp.time, true); } catch(_ePTr) { return prop.value; }
        };
        var srcTransform = sourceLayer.property("ADBE Transform Group");
        var sourcePos = _readPreTr(srcTransform.property("ADBE Position"));
        var sourceAnchor = _readPreTr(srcTransform.property("ADBE Anchor Point"));
        var sourceScale = _readPreTr(srcTransform.property("ADBE Scale"));
        var sourceOp = _readPreTr(srcTransform.property("ADBE Opacity"));
        var sourceRot = 0;
        try { sourceRot = _readPreTr(srcTransform.property("ADBE Rotate Z")); } catch(_eRot) {}
        var sourceOrient = null, sourceRotX = 0, sourceRotY = 0;
        if (sourceLayer.threeDLayer) {
            try { sourceOrient = _readPreTr(srcTransform.property("ADBE Orientation")); } catch(_eOr) {}
            try { sourceRotX = _readPreTr(srcTransform.property("ADBE Rotate X")); } catch(_eRx) {}
            try { sourceRotY = _readPreTr(srcTransform.property("ADBE Rotate Y")); } catch(_eRy) {}
        }
        var sourceParent = null;
        try { sourceParent = sourceLayer.parent; } catch(_ePar) {}

        // قراءة أي تجاوزات فعلية من متحكمات الطبقة أو خيارات التقسيم قبل القياس
        var srcFxML = sourceLayer.property("ADBE Effect Parade");
        var effFontSize = textDoc.fontSize;
        if (opts.fontSize && parseFloat(opts.fontSize) > 0) {
            effFontSize = parseFloat(opts.fontSize);
        } else if (srcFxML && typeof findEffectControl === "function") {
            var fsCtlML = findEffectControl(srcFxML, "Font Size");
            if (fsCtlML && fsCtlML.property(1).value > 0) effFontSize = fsCtlML.property(1).value;
        }
        var effTracking = textDoc.tracking;
        if (opts.tracking !== undefined && opts.tracking !== null && !isNaN(parseFloat(opts.tracking))) {
            effTracking = parseFloat(opts.tracking);
        } else if (srcFxML && typeof findEffectControl === "function") {
            var trCtlML = findEffectControl(srcFxML, "Tracking");
            if (trCtlML) effTracking = trCtlML.property(1).value;
        }
        var effLeading = 0;
        if (opts.textLineSpacing && parseFloat(opts.textLineSpacing) > 0) {
            effLeading = parseFloat(opts.textLineSpacing);
        } else if (srcFxML && typeof findEffectControl === "function") {
            var ldCtlML = findEffectControl(srcFxML, "Line Spacing");
            if (ldCtlML && ldCtlML.property(1).value > 0) effLeading = ldCtlML.property(1).value;
        }
        var effFillColor = null;
        try {
            if (textDoc.applyFill !== false && textDoc.fillColor) effFillColor = textDoc.fillColor;
        } catch(_eFc0) {}
        if (srcFxML && typeof findEffectControl === "function") {
            var tcCtlML = findEffectControl(srcFxML, "Text Color");
            if (tcCtlML) {
                try {
                    var tcVal = tcCtlML.property(1).value;
                    if (tcVal && tcVal.length >= 3) effFillColor = [tcVal[0], tcVal[1], tcVal[2]];
                } catch(_eTcML) {}
            }
        }

        var sampleT = sourceLayer.inPoint;
        var sourceRect = sourceLayer.sourceRectAtTime(sampleT, false);
        var srcHasTW = (typeof hasTypewriter === "function") ? hasTypewriter(sourceLayer) : false;
        if ((srcHasTW || sourceRect.width <= 1) && typeof _getFullTextRect === "function") {
            sourceRect = _getFullTextRect(sourceLayer, comp);
        }
        var sx = (sourceScale && sourceScale.length >= 1 && !isNaN(sourceScale[0])) ? (sourceScale[0] / 100) : 1;
        var sy = (sourceScale && sourceScale.length >= 2 && !isNaN(sourceScale[1])) ? (sourceScale[1] / 100) : 1;
        var srcCenterX = sourcePos[0] + (sourceRect.left + sourceRect.width / 2 - sourceAnchor[0]) * sx;
        var srcLeftX = sourcePos[0] + (sourceRect.left - sourceAnchor[0]) * sx;
        var srcRightX = sourcePos[0] + (sourceRect.left + sourceRect.width - sourceAnchor[0]) * sx;
        var srcTopY = sourcePos[1] + (sourceRect.top - sourceAnchor[1]) * sy;

        var createdLayerRefs = [];
        // إنشاء الطبقات بنسخ كامل خصائص الخط والـ Transform قبل القياس
        for (var i = validLines.length - 1; i >= 0; i--) {
            var newLayer = comp.layers.addText(validLines[i]);
            newLayer.name = sourceLayer.name + "_L" + (i + 1);
            try {
                newLayer.startTime = sourceLayer.startTime;
                newLayer.inPoint = sourceLayer.inPoint;
                newLayer.outPoint = sourceLayer.outPoint;
            } catch(_eTm) {}
            
            var newTextProp = newLayer.property("ADBE Text Properties").property("ADBE Text Document");
            var newDoc = newTextProp.value;
            newDoc.font = textDoc.font;
            newDoc.fontSize = effFontSize;
            try { newDoc.applyFill = (textDoc.applyFill !== false); } catch(_eAFc) {}
            try {
                if (effFillColor) {
                    newDoc.fillColor = effFillColor;
                }
            } catch(_eFillCopy) {}
            try {
                newDoc.applyStroke = !!textDoc.applyStroke;
                if (textDoc.applyStroke && textDoc.strokeWidth > 0) {
                    newDoc.strokeColor = textDoc.strokeColor;
                    newDoc.strokeWidth = textDoc.strokeWidth;
                }
            } catch(e) { /* Stroke properties may not exist */ }
            newDoc.tracking = effTracking;
            if (effLeading > 0) {
                try { newDoc.autoLeading = false; } catch(_eAl0) {}
                newDoc.leading = effLeading;
            } else if (textDoc.autoLeading) {
                try { newDoc.autoLeading = true; } catch(_eAl1) {}
            } else {
                newDoc.leading = textDoc.leading;
            }
            newDoc.justification = textDoc.justification;
            try { if (textDoc.composerEngine !== undefined) newDoc.composerEngine = textDoc.composerEngine; } catch(_eCEc) {}
            try { if (textDoc.direction !== undefined) newDoc.direction = textDoc.direction; } catch(_eDirc) {}
            try { if (textDoc.digitSet !== undefined) newDoc.digitSet = textDoc.digitSet; } catch(_eDigc) {}
            newTextProp.setValue(newDoc);
            if (sourceLayer.threeDLayer) {
                try { newLayer.threeDLayer = true; } catch(_e3dML) {}
            }
            if (sourceParent) {
                try { newLayer.parent = sourceParent; } catch(_eSetPar) {}
            }
            var newTr = newLayer.property("ADBE Transform Group");
            try { newTr.property("ADBE Scale").setValue(sourceScale); } catch(_eSc) {}
            try { newTr.property("ADBE Opacity").setValue(sourceOp); } catch(_eOp) {}
            try { newTr.property("ADBE Rotate Z").setValue(sourceRot); } catch(_eRt) {}
            if (sourceLayer.threeDLayer) {
                try { if (sourceOrient) newTr.property("ADBE Orientation").setValue(sourceOrient); } catch(_eSOr) {}
                try { newTr.property("ADBE Rotate X").setValue(sourceRotX); } catch(_eSRx) {}
                try { newTr.property("ADBE Rotate Y").setValue(sourceRotY); } catch(_eSRy) {}
            }
            createdLayerRefs.unshift(newLayer);
        }

        // قياس الأبعاد الفعلية للطبقات المنشأة بالخط الصحيح وتوزيع المواضع بدقة (مع مراعاة sourceScale)
        var currentTopY = srcTopY;
        var absSy = Math.abs(sy) || 1;
        for (var m = 0; m < createdLayerRefs.length; m++) {
            var lyr = createdLayerRefs[m];
            var lr = lyr.sourceRectAtTime(lyr.inPoint, false);
            var lTr = lyr.property("ADBE Transform Group");
            var lAnch = lTr.property("ADBE Anchor Point").value;
            var xPos;
            if (alignment === "left") {
                xPos = srcLeftX - (lr.left - lAnch[0]) * sx;
            } else if (alignment === "right") {
                xPos = srcRightX - (lr.left + lr.width - lAnch[0]) * sx;
            } else {
                xPos = srcCenterX - (lr.left + lr.width / 2 - lAnch[0]) * sx;
            }
            var yPos = currentTopY - (lr.top - lAnch[1]) * sy;
            currentTopY += lr.height * absSy + lineSpacing;

            var newPos = (sourcePos && sourcePos.length >= 3) ? [xPos, yPos, sourcePos[2]] : [xPos, yPos];
            lTr.property("ADBE Position").setValue(newPos);
        }
        
        var createdLayers = [];
        for (var i = 0; i < createdLayerRefs.length; i++) {
            createdLayers.push(createdLayerRefs[i].index);
        }
        
        var origSourceName = sourceLayer.name;
        if (deleteOriginal) {
            if (sourceLayer.locked) {
                if (manageUndo) { app.endUndoGroup(); manageUndo = false; }
                return error("Source layer is locked");
            }
            if (typeof _removeBox === "function") {
                try { _removeBox(sourceLayer, comp); } catch(_eRmB) {}
            }
            sourceLayer.remove();
        } else {
            // البحث عن الصندوق الأصلي قبل تغيير اسم الطبقة إلى _Original
            var srcBoxLayer = null;
            if (typeof _findAssociatedBoxLayer === "function") {
                try { srcBoxLayer = _findAssociatedBoxLayer(sourceLayer, comp); } catch(_eFB1) {}
            }
            if (!srcBoxLayer && typeof parseLayerName === "function" && typeof findBoxLayerById === "function") {
                try {
                    var parsedSrc = parseLayerName(origSourceName);
                    if (parsedSrc && parsedSrc.isTextoro && parsedSrc.hasB) {
                        srcBoxLayer = findBoxLayerById(comp, parsedSrc.baseId);
                    }
                } catch(_eFB2) {}
            }
            if (!sourceLayer.locked) {
                sourceLayer.enabled = false;
                sourceLayer.name = origSourceName + "_Original";
            }
            if (srcBoxLayer) {
                var wasBoxLocked = srcBoxLayer.locked;
                try {
                    if (wasBoxLocked) srcBoxLayer.locked = false;
                    srcBoxLayer.enabled = false;
                } finally {
                    if (wasBoxLocked) {
                        try { srcBoxLayer.locked = true; } catch(_eRelockBox) {}
                    }
                }
            }
        }
        
        if (manageUndo) {
            app.endUndoGroup();
            manageUndo = false;
        }
        
        return success("Split into " + validLines.length + " lines", {
            layers: createdLayers,
            count: validLines.length
        });
        
    } catch(e) {
        if (manageUndo) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// APPLY TO MULTIPLE LAYERS
// ═══════════════════════════════════════════════════════════════════

/**
 * تطبيق Typewriter على عدة طبقات مع Stagger
 */
function applyTypewriterMulti(optsJSON) {
    var manageUndo = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layers = [];
        if (opts.layerIndices && opts.layerIndices.length > 0) {
            for (var i = 0; i < opts.layerIndices.length; i++) {
                var layer = comp.layer(opts.layerIndices[i]);
                if (layer && layer instanceof TextLayer) layers.push(layer);
            }
        } else {
            layers = getSelectedTextLayers(comp);
        }
        
        if (layers.length === 0) return error("No text layers to apply");
        
        manageUndo = !opts._skipUndo;
        if (manageUndo) app.beginUndoGroup("TEXTORO - Typewriter Multi");
        
        var stagger = toFiniteNumber(opts.stagger, 0.5);
        var baseInStart = toFiniteNumber(opts.inStart, 2);
        var baseInEnd = toFiniteNumber(opts.inEnd, 3);
        var inDuration = baseInEnd - baseInStart;
        var hasOutBase = (!opts.noOut && opts.outStart != null && opts.outEnd != null);
        var baseOutStart = hasOutBase ? toFiniteNumber(opts.outStart, -1) : -1;
        var baseOutEnd = hasOutBase ? toFiniteNumber(opts.outEnd, -1) : -1;
        var hasBlinkStart = (opts.blinkStart != null);
        var hasBlinkEnd = (opts.blinkEnd != null);
        var baseBlinkStart = hasBlinkStart ? toFiniteNumber(opts.blinkStart, 0) : 0;
        var baseBlinkEnd = hasBlinkEnd ? toFiniteNumber(opts.blinkEnd, 0) : 0;
        
        var appliedTwCount = 0;
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            if (!layer || layer.locked) continue;
            var layerOpts = {};
            for (var key in opts) {
                if (opts.hasOwnProperty(key)) layerOpts[key] = opts[key];
            }
            
            layerOpts.inStart = baseInStart + (appliedTwCount * stagger);
            layerOpts.inEnd = layerOpts.inStart + inDuration;
            
            if (hasOutBase && baseOutStart >= 0 && baseOutEnd >= 0) {
                var outDuration = baseOutEnd - baseOutStart;
                layerOpts.outStart = baseOutStart + (appliedTwCount * stagger);
                layerOpts.outEnd = layerOpts.outStart + outDuration;
            }
            
            if (hasBlinkStart) {
                layerOpts.blinkStart = baseBlinkStart + (appliedTwCount * stagger);
            } else {
                var fStepMl = (typeof txGetCompFrameStep === "function") ? txGetCompFrameStep(comp) : (comp.frameDuration || (1 / 25));
                if (layerOpts.inStart < 1 + fStepMl) {
                    layerOpts.blinkStart = Math.max(0, layerOpts.inStart - Math.max(fStepMl, 0.25));
                }
            }
            if (hasBlinkEnd) layerOpts.blinkEnd = baseBlinkEnd + (appliedTwCount * stagger);
            
            _removeTypewriter(layer);
            _applyTypewriter(layer, layerOpts);
            if (typeof hasBox === "function" && hasBox(layer, comp) && typeof _updateBoxLockValues === "function") {
                try { _updateBoxLockValues(layer); } catch(_eUblM) {}
            }
            appliedTwCount++;
        }
        
        if (manageUndo) {
            app.endUndoGroup();
            manageUndo = false;
        }
        if (appliedTwCount === 0) return error("Selected text layers are locked");
        return success("Applied Typewriter to " + appliedTwCount + " layers");
        
    } catch(e) {
        if (manageUndo) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * إنشاء Box لعدة طبقات
 */
function createBoxMulti(optsJSON) {
    var manageUndo = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layers = [];
        if (opts.layerIndices && opts.layerIndices.length > 0) {
            for (var i = 0; i < opts.layerIndices.length; i++) {
                var layer = comp.layer(opts.layerIndices[i]);
                if (layer && layer instanceof TextLayer) layers.push(layer);
            }
        } else {
            layers = getSelectedTextLayers(comp);
        }
        
        if (layers.length === 0) return error("No text layers to apply");
        
        manageUndo = !opts._skipUndo;
        if (manageUndo) app.beginUndoGroup("TEXTORO - Box Multi");
        
        var appliedBoxCount = 0;
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            if (!layer || layer.locked) continue;
            var markers = layer.property("ADBE Marker");
            var hasTW = (typeof hasTypewriter === "function") ? hasTypewriter(layer) : (getTextFromMarker(markers) !== null);
            
            var layerOpts = {};
            for (var key in opts) {
                if (opts.hasOwnProperty(key)) layerOpts[key] = opts[key];
            }
            
            if (opts.lockBoxSize === undefined && hasTW) {
                layerOpts.lockBoxSize = false;
            }
            if (layers.length > 1) {
                layerOpts._preserveSelection = true;
            }
            
            _removeBox(layer, comp);
            _createBox(layer, comp, layerOpts);
            appliedBoxCount++;
        }
        
        if (manageUndo) {
            app.endUndoGroup();
            manageUndo = false;
        }
        if (appliedBoxCount === 0) return error("Selected text layers are locked");
        return success("Created Box for " + appliedBoxCount + " layers");
        
    } catch(e) {
        if (manageUndo) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// SPLIT AND APPLY COMBINED
// ═══════════════════════════════════════════════════════════════════

/**
 * تقسيم النص وتطبيق التأثيرات في عملية واحدة
 */
function splitAndApply(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var sourceLayer = getSelectedTextLayer(comp);
        if (!sourceLayer) return error("Select a text layer");
        if (sourceLayer.locked) return error("Selected text layer is locked");
        
        app.beginUndoGroup("TEXTORO - Split & Apply");
        undoStarted = true;
        
        // تقسيم النص
        var splitOpts = {
            lineSpacing: opts.lineSpacing,
            alignment: opts.alignment,
            deleteOriginal: opts.deleteOriginal,
            fontSize: opts.fontSize,
            tracking: opts.tracking,
            textLineSpacing: opts.textLineSpacing,
            _skipUndo: true
        };
        
        var splitResultJSON = splitTextToLayers(JSON.stringify(splitOpts));
        var splitResult = safeJSONParse(splitResultJSON, null);
        
        if (!splitResult || !splitResult.success) {
            app.endUndoGroup();
            undoStarted = false;
            return splitResultJSON;
        }
        
        var layerIndices = splitResult.data.layers;
        
        // تطبيق Typewriter
        if (opts.applyType) {
            var typeOpts = {
                layerIndices: layerIndices,
                stagger: opts.stagger,
                direction: opts.direction,
                inStart: opts.inStart,
                inEnd: opts.inEnd,
                outStart: opts.outStart,
                outEnd: opts.outEnd,
                noOut: opts.noOut,
                showCursor: opts.showCursor,
                cursorBefore: opts.cursorBefore,
                cursorType: opts.cursorType,
                customCursor: opts.customCursor,
                cursorColor: opts.cursorColor,
                cursorSpacing: opts.cursorSpacing,
                blinkSpeed: opts.blinkSpeed,
                blinkStart: opts.blinkStart,
                blinkEnd: opts.blinkEnd,
                blinkInHold: opts.blinkInHold,
                reverse: opts.reverse,
                wordMode: opts.wordMode,
                randomSpeed: opts.randomSpeed,
                typeBlur: opts.typeBlur,
                blurOut: opts.blurOut,
                easingType: opts.easingType,
                easingStrength: opts.easingStrength,
                liveText: opts.liveText,
                fontSize: opts.fontSize,
                tracking: opts.tracking,
                lineSpacing: (opts.textLineSpacing > 0) ? opts.textLineSpacing : undefined,
                boxRTL: opts.boxRTL,
                twAuto: opts.twAuto,
                twProgress: opts.twProgress,
                preserveJustification: true,
                applyTypography: opts.applyTypography,
                typography: opts.typography,
                applyTextColor: opts.applyTextColor,
                textColor: opts.textColor,
                _skipUndo: true
            };
            
            var typeResultJSON = applyTypewriterMulti(JSON.stringify(typeOpts));
            var typeResult = safeJSONParse(typeResultJSON, null);
            
            if (!typeResult || !typeResult.success) {
                app.endUndoGroup();
                undoStarted = false;
                return error("Failed to apply Typewriter: " + ((typeResult && typeResult.error) || "Unknown error"));
            }
        }
        
        // تطبيق Box
        if (opts.applyBox) {
            var boxOpts = {
                layerIndices: layerIndices,
                paddingLeft: opts.paddingLeft,
                paddingRight: opts.paddingRight,
                paddingTop: opts.paddingTop,
                paddingBottom: opts.paddingBottom,
                use4Corners: opts.use4Corners,
                cornerFullRound: opts.cornerFullRound,
                cornerRadius: opts.cornerRadius,
                cornerTL: opts.cornerTL,
                cornerTR: opts.cornerTR,
                cornerBL: opts.cornerBL,
                cornerBR: opts.cornerBR,
                strokeWidth: opts.strokeWidth,
                strokeOpacity: opts.strokeOpacity,
                strokeColor: opts.strokeColor,
                strokeTop: opts.strokeTop,
                strokeRight: opts.strokeRight,
                strokeBottom: opts.strokeBottom,
                strokeLeft: opts.strokeLeft,
                strokeAlign: opts.strokeAlign,
                strokeCap: opts.strokeCap,
                strokeJoin: opts.strokeJoin,
                strokeDash: opts.strokeDash,
                strokeGap: opts.strokeGap,
                boxOpacity: opts.boxOpacity,
                fillOpacity: opts.fillOpacity,
                fillColor: opts.fillColor,
                trimStart: opts.trimStart,
                trimEnd: opts.trimEnd,
                trimOffset: opts.trimOffset,
                pathOffset: opts.pathOffset,
                lockBoxSize: opts.lockBoxSize === true,
                autoResize: opts.lockBoxSize !== true,
                parentToText: opts.parentToText !== false,
                hideWhenEmpty: opts.hideWhenEmpty !== false,
                _skipUndo: true
            };
            
            var boxResultJSON = createBoxMulti(JSON.stringify(boxOpts));
            var boxResult = safeJSONParse(boxResultJSON, null);
            
            if (!boxResult || !boxResult.success) {
                app.endUndoGroup();
                undoStarted = false;
                return error("Failed to create Box: " + ((boxResult && boxResult.error) || "Unknown error"));
            }
        }
        
        app.endUndoGroup();
        undoStarted = false;
        
        var msg = "Split into " + splitResult.data.count + " lines";
        if (opts.applyType) msg += " + Typewriter";
        if (opts.applyBox) msg += " + Box";
        
        return success(msg, { layersCreated: splitResult.data.count });
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

_debugLog("[TEXTORO] MultiLinesManager module loaded!");
