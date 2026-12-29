/**
 * TEXTORO - Layer Operations Module
 * عمليات على الطبقات والـ Markers
 * v3.0.0 - نظام موثوق للتعامل مع Markers
 * 
 * Dependencies: Config.jsx, Utilities.jsx
 */

_debugLog("[TEXTORO] Loading LayerOperations module...");

// Module load flag
var LAYEROPERATIONS_MODULE_LOADED = true;

// ═══════════════════════════════════════════════════════════════════
// LAYER OPERATIONS - عمليات على الطبقات
// ═══════════════════════════════════════════════════════════════════

function _collectLinkedBoxIndices(comp, selectedLayers, boxMap) {
    var linkedMap = {};
    if (!comp || !selectedLayers) {
        return linkedMap;
    }
    var bMap = boxMap || ((typeof buildBoxLayerMap === "function") ? buildBoxLayerMap(comp) : null);
    for (var i = 0; i < selectedLayers.length; i++) {
        var ly = selectedLayers[i];
        if (!ly || ly.locked) continue;
        try {
            var bx = bMap ? bMap.getForLayer(ly) : null;
            if (!bx && typeof _findAssociatedBoxLayer === "function") {
                bx = _findAssociatedBoxLayer(ly, comp);
            }
            if (!bx && typeof parseLayerName === "function" && typeof findBoxLayerById === "function") {
                var parsed = parseLayerName(ly.name);
                if (parsed && parsed.isTextoro && parsed.hasB) bx = findBoxLayerById(comp, parsed.baseId);
            }
            if (bx) linkedMap[bx.index] = true;
        } catch(_eCollect) {}
    }
    return linkedMap;
}

function _syncLinkedBoxStartTime(comp, textLayer, targetStartTime, boxMap) {
    if (!comp || !textLayer) return;
    var boxLayer = null;
    var wasLocked = false;
    try {
        if (boxMap) boxLayer = boxMap.getForLayer(textLayer);
        if (!boxLayer && typeof _findAssociatedBoxLayer === "function") {
            boxLayer = _findAssociatedBoxLayer(textLayer, comp);
        }
        if (!boxLayer && typeof parseLayerName === "function" && typeof findBoxLayerById === "function") {
            var parsed = parseLayerName(textLayer.name);
            if (parsed && parsed.isTextoro && parsed.hasB) boxLayer = findBoxLayerById(comp, parsed.baseId);
        }
        if (!boxLayer) return;
        wasLocked = boxLayer.locked;
        if (wasLocked) boxLayer.locked = false;
        var delta = targetStartTime - textLayer.startTime;
        boxLayer.startTime = boxLayer.startTime + delta;
    } catch(_eBoxSync) {
    } finally {
        if (boxLayer && wasLocked) {
            try { boxLayer.locked = true; } catch(_eRelockBox) {}
        }
    }
}

/**
 * إزاحة الطبقات المحددة في Timeline
 */
function offsetSelectedLayers(optsJSON) {
    var undoStarted = false; // F-05
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var offset = _toNumber(opts.offset, 0);
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");
        
        var selectedLayers = comp.selectedLayers;
        if (selectedLayers.length === 0) return error("Select layers first");
        
        app.beginUndoGroup("TEXTORO - Offset Layers");
        undoStarted = true;

        var boxMapOff = (typeof buildBoxLayerMap === "function") ? buildBoxLayerMap(comp) : null;
        var linkedBoxMap = _collectLinkedBoxIndices(comp, selectedLayers, boxMapOff);
        var count = 0;
        var skippedLockedOff = 0;
        for (var i = 0; i < selectedLayers.length; i++) {
            var layer = selectedLayers[i];
            if (linkedBoxMap.hasOwnProperty(String(layer.index))) continue;
            if (layer.locked) { skippedLockedOff++; continue; }
            var rawStart = layer.startTime + offset;
            var newStart = (typeof txSnapTimeToComp === "function") ? txSnapTimeToComp(comp, rawStart) : rawStart;
            _syncLinkedBoxStartTime(comp, layer, newStart, boxMapOff);
            layer.startTime = newStart;
            count++;
        }

        app.endUndoGroup();
        undoStarted = false;
        if (count === 0 && skippedLockedOff > 0) return error("Selected layers are locked");
        return success("Shifted " + count + " layers", { count: count });

    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * Stagger الطبقات المحددة
 */
function staggerSelectedLayers(optsJSON) {
    var undoStarted = false; // F-05
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var parsedDelay = Number(opts.delay);
        var delay = (!isNaN(parsedDelay) && opts.delay !== "" && opts.delay !== null && opts.delay !== undefined) ? parsedDelay : 0.5;
        var order = opts.order || "asc";
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");
        
        var selectedLayers = comp.selectedLayers;
        if (selectedLayers.length === 0) return error("Select layers first");
        
        // نسخ الطبقات لمصفوفة
        var boxMapStag = (typeof buildBoxLayerMap === "function") ? buildBoxLayerMap(comp) : null;
        var linkedBoxMap = _collectLinkedBoxIndices(comp, selectedLayers, boxMapStag);
        var layers = [];
        var skippedLockedLStag = 0;
        for (var i = 0; i < selectedLayers.length; i++) {
            if (linkedBoxMap.hasOwnProperty(String(selectedLayers[i].index))) continue;
            if (selectedLayers[i].locked) { skippedLockedLStag++; continue; }
            layers.push({
                layer: selectedLayers[i],
                index: selectedLayers[i].index,
                inPoint: selectedLayers[i].inPoint
            });
        }
        if (layers.length === 0) {
            return error(skippedLockedLStag > 0 ? "Selected layers are locked" : "Select layers first");
        }
        
        // ترتيب حسب index
        layers.sort(function(a, b) { return a.index - b.index; });

        // التقاط baseTime من الطبقة غير المقفلة وفق اتجاه الإزاحة (تناسق مع staggerTextoroMarkers)
        var baseTime = layers[0].inPoint;
        for (var bi = 1; bi < layers.length; bi++) {
            if (delay >= 0 ? (layers[bi].inPoint < baseTime) : (layers[bi].inPoint > baseTime)) {
                baseTime = layers[bi].inPoint;
            }
        }
        
        // تطبيق الترتيب المطلوب
        if (order === "desc") {
            layers.reverse();
        } else if (order === "random") {
            for (var i = layers.length - 1; i > 0; i--) {
                var j = Math.floor(Math.random() * (i + 1));
                var temp = layers[i];
                layers[i] = layers[j];
                layers[j] = temp;
            }
        }
        
        app.beginUndoGroup("TEXTORO - Stagger Layers");
        undoStarted = true;

        var step = 0;
        for (var i = 0; i < layers.length; i++) {
            var targetLayer = layers[i].layer;
            if (targetLayer.locked) continue;
            var targetInPt = baseTime + (delay * step);
            var deltaStart = targetInPt - targetLayer.inPoint;
            var rawStagStart = targetLayer.startTime + deltaStart;
            var stagStart = (typeof txSnapTimeToComp === "function") ? txSnapTimeToComp(comp, rawStagStart) : rawStagStart;
            _syncLinkedBoxStartTime(comp, targetLayer, stagStart, boxMapStag);
            targetLayer.startTime = stagStart;
            step++;
        }

        app.endUndoGroup();
        undoStarted = false;
        return success("Staggered " + step + " layers", { count: step });

    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * محاذاة الطبقات المحددة لوقت معين
 */
function alignSelectedLayers(optsJSON) {
    var undoStarted = false; // F-05
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var targetTime = _toNumber(opts.targetTime, 0);
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");
        
        var selectedLayers = comp.selectedLayers;
        if (selectedLayers.length === 0) return error("Select layers first");
        
        app.beginUndoGroup("TEXTORO - Align Layers");
        undoStarted = true;

        var boxMapAln = (typeof buildBoxLayerMap === "function") ? buildBoxLayerMap(comp) : null;
        var linkedBoxMap = _collectLinkedBoxIndices(comp, selectedLayers, boxMapAln);
        var count = 0;
        var skippedLockedLAln = 0;
        for (var i = 0; i < selectedLayers.length; i++) {
            if (linkedBoxMap.hasOwnProperty(String(selectedLayers[i].index))) continue;
            if (selectedLayers[i].locked) { skippedLockedLAln++; continue; }
            var deltaAln = targetTime - selectedLayers[i].inPoint;
            var rawAlnStart = selectedLayers[i].startTime + deltaAln;
            var nextAlnStart = (typeof txSnapTimeToComp === "function") ? txSnapTimeToComp(comp, rawAlnStart) : rawAlnStart;
            _syncLinkedBoxStartTime(comp, selectedLayers[i], nextAlnStart, boxMapAln);
            selectedLayers[i].startTime = nextAlnStart;
            count++;
        }

        app.endUndoGroup();
        undoStarted = false;
        if (count === 0 && skippedLockedLAln > 0) return error("Selected layers are locked");
        return success("Aligned " + count + " layers", { count: count });

    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// MARKERS OPERATIONS - عمليات على الـ Markers
// ═══════════════════════════════════════════════════════════════════

/**
 * جمع كل markers من كل الطبقات النصية
 * يُرجع معرف فريد لكل marker (layerIndex_markerIndex)
 */
var MARKER_TIME_TOLERANCE = 0.01;

var _MARKER_SEMANTIC_ORDER = {
    "BLINK_START": 10,
    "IN_START": 20,
    "M_IN_START": 25,
    "IN_END": 30,
    "M_IN_END": 35,
    "OUT_START": 40,
    "M_OUT_START": 45,
    "OUT_END": 50,
    "M_OUT_END": 55,
    "BLINK_END": 60
};

function _markerSemanticRank(type) {
    if (type && _MARKER_SEMANTIC_ORDER.hasOwnProperty(type)) {
        return _MARKER_SEMANTIC_ORDER[type];
    }
    return 99;
}

function _validateExpectedComp(comp, opts) {
    if (!comp || !opts || opts.expectedCompId === undefined || opts.expectedCompId === null) return true;
    var expId = parseInt(opts.expectedCompId, 10);
    if (isNaN(expId) || expId <= 0) return true;
    var curId = 0;
    try { curId = parseInt(comp.id, 10) || 0; } catch (_eCidV) {}
    if (curId > 0 && curId !== expId) return false;
    return true;
}

function _toNumber(value, fallback) {
    var n = parseFloat(value);
    return isNaN(n) ? fallback : n;
}

function _parseMarkerIndex(value) {
    var idx = parseInt(value, 10);
    return isNaN(idx) ? null : idx;
}

function _sortMarkerOpsDescending(a, b) {
    var aIdx = (a.markerIndex !== null && a.markerIndex !== undefined) ? a.markerIndex : -1;
    var bIdx = (b.markerIndex !== null && b.markerIndex !== undefined) ? b.markerIndex : -1;
    
    if (aIdx !== -1 || bIdx !== -1) {
        if (aIdx !== bIdx) return bIdx - aIdx;
    }
    
    if (a.time !== b.time) return b.time - a.time;
    return 0;
}

function _findMarkerByTypeTime(markerProp, markerType, markerTime, usedKeys, tolOverride) {
    var tol = (tolOverride && tolOverride > 0) ? tolOverride : MARKER_TIME_TOLERANCE;
    for (var k = markerProp.numKeys; k >= 1; k--) {
        if (usedKeys && usedKeys[k] === true) continue;
        
        var keyType = markerProp.keyValue(k).comment || "";
        if (keyType !== markerType) continue;

        var keyTime = markerProp.keyTime(k);
        // F-13: تطابق زمني صارم فقط - لا مرشح بديل بنوع متطابق وزمن مغاير
        if (Math.abs(keyTime - markerTime) < tol) {
            return k;
        }
    }
    return -1;
}

function _resolveMarkerKey(markerProp, op, tolOverride) {
    if (!markerProp || markerProp.numKeys === 0) return -1;
    var tol = (tolOverride && tolOverride > 0) ? tolOverride : MARKER_TIME_TOLERANCE;

    if (op.markerIndex !== null && op.markerIndex !== undefined) {
        if (op.markerIndex >= 1 && op.markerIndex <= markerProp.numKeys) {
            var idxType = markerProp.keyValue(op.markerIndex).comment || "";
            var idxTime = markerProp.keyTime(op.markerIndex);

            // F-13: يجب تطابق النوع والزمن معاً ضمن نصف فريم
            if (idxType === op.type && Math.abs(idxTime - op.time) < tol) {
                return op.markerIndex;
            }
        }
    }

    return _findMarkerByTypeTime(markerProp, op.type, op.time, null, tol);
}

function _applyMarkerMovesAtomic(markerProp, layerIndex, ops, updatedMarkers, frameDuration) {
    var fd = (frameDuration && frameDuration > 0) ? frameDuration : (1 / 25);
    var matchTol = Math.min(MARKER_TIME_TOLERANCE, fd * 0.45);
    var sepTol = fd * 0.45;
    var findTol = Math.min(MARKER_TIME_TOLERANCE, fd * 0.48);

    // Phase 1: حل كل المفاتيح وحفظ قيمها ثم إزالتها تنازلياً لمنع تصادم الإزاحة السالبة أو المحاذاة
    var resolved = [];
    for (var i = 0; i < ops.length; i++) {
        var op = ops[i];
        var keyIndex = _resolveMarkerKey(markerProp, op, matchTol);
        if (keyIndex === -1) continue;
        var dup = false;
        for (var d = 0; d < resolved.length; d++) {
            if (resolved[d].keyIndex === keyIndex) { dup = true; break; }
        }
        if (dup) continue;
        resolved.push({
            keyIndex: keyIndex,
            origKeyIndex: keyIndex,
            type: op.type,
            newTime: op.newTime,
            markerValue: markerProp.keyValue(keyIndex)
        });
    }
    if (resolved.length === 0) return 0;

    resolved.sort(function(a, b) { return b.keyIndex - a.keyIndex; });
    for (var r = 0; r < resolved.length; r++) {
        markerProp.removeKey(resolved[r].keyIndex);
    }

    // Phase 2: ترتيب تصاعدي دلالي ثابت (يمنع انقلاب IN_END < IN_START < BLINK_START عند المحاذاة)
    resolved.sort(function(a, b) {
        if (Math.abs(a.newTime - b.newTime) > 1e-9) return a.newTime - b.newTime;
        var ra = _markerSemanticRank(a.type);
        var rb = _markerSemanticRank(b.type);
        if (ra !== rb) return ra - rb;
        return a.origKeyIndex - b.origKeyIndex;
    });
    var inserted = [];
    for (var k = 0; k < resolved.length; k++) {
        var item = resolved[k];
        var rawK = item.newTime / fd;
        var frameIdx = (rawK >= 0) ? Math.floor(rawK + 0.5 + 1e-12) : Math.ceil(rawK - 0.5 - 1e-12);
        var insertTime = frameIdx * fd;
        var guard = 0;
        while (guard < 500) {
            var collision = false;
            for (var ek = 1; ek <= markerProp.numKeys; ek++) {
                if (Math.abs(markerProp.keyTime(ek) - insertTime) < sepTol) {
                    collision = true;
                    break;
                }
            }
            if (!collision) break;
            frameIdx += 1;
            insertTime = frameIdx * fd;
            guard++;
        }
        markerProp.setValueAtTime(insertTime, item.markerValue);
        inserted.push({ type: item.type, time: insertTime });
    }
    var usedNewKeys = {};
    for (var u = 0; u < inserted.length; u++) {
        var ins = inserted[u];
        var newKeyIndex = _findMarkerByTypeTime(markerProp, ins.type, ins.time, usedNewKeys, findTol);
        if (newKeyIndex !== -1) {
            usedNewKeys[newKeyIndex] = true;
            updatedMarkers.push({
                layerIndex: layerIndex,
                markerIndex: newKeyIndex,
                type: ins.type,
                time: markerProp.keyTime(newKeyIndex)
            });
        }
    }
    return resolved.length;
}

function collectTextoroMarkers(optsJSON) {
    try {
        var opts = optsJSON ? safeJSONParse(optsJSON, {}) : {};
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");
        
        var markers = [];
        var selectedIndices = {};
        if (typeof getSelectedTextLayers === "function") {
            var selTexts = getSelectedTextLayers(comp);
            for (var st = 0; st < selTexts.length; st++) {
                selectedIndices[selTexts[st].index] = true;
            }
        }
        for (var s = 0; s < comp.selectedLayers.length; s++) {
            selectedIndices[comp.selectedLayers[s].index] = true;
        }
        
        var knownTypes = [
            "IN_START", "IN_END", "OUT_START", "OUT_END",
            "BLINK_START", "BLINK_END",
            "M_IN_START", "M_IN_END", "M_OUT_START", "M_OUT_END"
        ];
        
        for (var i = 1; i <= comp.numLayers; i++) {
            var layer = comp.layer(i);
            if (!(layer instanceof TextLayer)) continue;
            
            var markerProp = layer.property("ADBE Marker");
            if (!markerProp || markerProp.numKeys === 0) continue;
            
            var isLayerSelected = selectedIndices[layer.index] === true;
            
            for (var j = 1; j <= markerProp.numKeys; j++) {
                var markerValue = markerProp.keyValue(j);
                var comment = markerValue.comment || "";
                
                var isKnown = false;
                for (var k = 0; k < knownTypes.length; k++) {
                    if (comment === knownTypes[k]) { isKnown = true; break; }
                }
                
                if (isKnown) {
                    markers.push({
                        layerIndex: layer.index,
                        layerName: layer.name,
                        markerIndex: j,
                        type: comment,
                        time: markerProp.keyTime(j),
                        isLayerSelected: isLayerSelected
                    });
                }
            }
        }
        
        markers.sort(function(a, b) {
            if (Math.abs(a.time - b.time) > 1e-9) return a.time - b.time;
            if (a.layerIndex !== b.layerIndex) return a.layerIndex - b.layerIndex;
            var ra = _markerSemanticRank(a.type);
            var rb = _markerSemanticRank(b.type);
            if (ra !== rb) return ra - rb;
            return (a.markerIndex || 0) - (b.markerIndex || 0);
        });

        var colCompId = 0;
        var colCti = 0;
        var colDur = 0;
        var colDisplayStart = 0;
        var colDropFrame = false;
        try { colCompId = comp.id || 0; } catch (_eC1) {}
        try { colCti = comp.time || 0; } catch (_eC2) {}
        try { colDur = comp.duration || 0; } catch (_eC3) {}
        try { colDisplayStart = comp.displayStartTime || 0; } catch (_eC4) {}
        try { colDropFrame = !!comp.dropFrame; } catch (_eC5) {}

        return success("", {
            markers: markers,
            count: markers.length,
            compId: colCompId,
            cti: colCti,
            duration: colDur,
            frameDuration: comp.frameDuration || (1 / 25),
            fps: comp.frameRate || 25,
            displayStartTime: colDisplayStart,
            dropFrame: colDropFrame,
            selectedLayerCount: (comp.selectedLayers && comp.selectedLayers.length) ? comp.selectedLayers.length : 0
        });
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * إزاحة markers المحددة
 */
function offsetTextoroMarkers(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var markersInput = opts.markers || [];
        var offset = _toNumber(opts.offset, 0);
        var isRipple = (opts.ripple === true);
        
        if (markersInput.length === 0) return error("No markers selected");
        if (offset === 0) return success("No changes", { count: 0, markers: [] });
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");
        
        var layerOps = {};
        var layerMinTime = {};
        for (var i = 0; i < markersInput.length; i++) {
            var m = markersInput[i];
            var layerIndex = parseInt(m.layerIndex, 10);
            if (isNaN(layerIndex) || layerIndex <= 0) continue;
            
            if (!layerOps[layerIndex]) layerOps[layerIndex] = [];
            
            var oldTime = _toNumber(m.time, 0);
            if (layerMinTime[layerIndex] === undefined || oldTime < layerMinTime[layerIndex]) {
                layerMinTime[layerIndex] = oldTime;
            }
            layerOps[layerIndex].push({
                markerIndex: _parseMarkerIndex(m.markerIndex),
                type: m.type || "",
                time: oldTime,
                newTime: oldTime + offset
            });
        }
        
        app.beginUndoGroup(isRipple ? "TEXTORO - Ripple Offset Markers" : "TEXTORO - Offset Markers");
        undoStarted = true;
        
        var count = 0;
        var skippedLocked = 0;
        var updatedMarkers = [];
        var rippleFd = (comp.frameDuration && comp.frameDuration > 0) ? comp.frameDuration : (1 / 25);
        var knownRippleTypes = ["IN_START", "IN_END", "OUT_START", "OUT_END", "BLINK_START", "BLINK_END", "M_IN_START", "M_IN_END", "M_OUT_START", "M_OUT_END"];
        
        for (var layerIdx in layerOps) {
            if (!layerOps.hasOwnProperty(layerIdx)) continue;
            var parsedLayerIdx = parseInt(layerIdx, 10);
            if (isNaN(parsedLayerIdx) || parsedLayerIdx < 1 || parsedLayerIdx > comp.numLayers) continue;
            var layer = comp.layer(parsedLayerIdx);
            if (!layer) continue;
            if (layer.locked) { skippedLocked++; continue; }
            
            var markerProp = layer.property("ADBE Marker");
            if (!markerProp) continue;
            
            var ops = layerOps[layerIdx];
            if (isRipple && layerMinTime[layerIdx] !== undefined) {
                var minT = layerMinTime[layerIdx];
                for (var rk = 1; rk <= markerProp.numKeys; rk++) {
                    var rTime = markerProp.keyTime(rk);
                    if (rTime <= minT + rippleFd * 0.45) continue;
                    var rComm = "";
                    try { rComm = markerProp.keyValue(rk).comment || ""; } catch (_eRC) {}
                    var isKnownR = false;
                    for (var kt = 0; kt < knownRippleTypes.length; kt++) {
                        if (rComm === knownRippleTypes[kt]) { isKnownR = true; break; }
                    }
                    if (!isKnownR) continue;
                    ops.push({
                        markerIndex: rk,
                        type: rComm,
                        time: rTime,
                        newTime: rTime + offset
                    });
                }
            }
            count += _applyMarkerMovesAtomic(markerProp, layer.index, ops, updatedMarkers, comp.frameDuration);
        }
        
        app.endUndoGroup();
        undoStarted = false;
        if (count === 0 && skippedLocked > 0) return error("Selected marker layers are locked");
        return success("Shifted " + count + " markers", { count: count, markers: updatedMarkers });
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * محاذاة markers المحددة لوقت معين
 */
function alignTextoroMarkers(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var markersInput = opts.markers || [];
        var targetTime = _toNumber(opts.targetTime, 0);
        
        if (markersInput.length === 0) return error("No markers selected");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");
        
        var layerOps = {};
        for (var i = 0; i < markersInput.length; i++) {
            var m = markersInput[i];
            var layerIndex = parseInt(m.layerIndex, 10);
            if (isNaN(layerIndex) || layerIndex <= 0) continue;
            
            if (!layerOps[layerIndex]) layerOps[layerIndex] = [];
            layerOps[layerIndex].push({
                markerIndex: _parseMarkerIndex(m.markerIndex),
                type: m.type || "",
                time: _toNumber(m.time, 0),
                newTime: targetTime
            });
        }
        
        app.beginUndoGroup("TEXTORO - Align Markers");
        undoStarted = true;
        
        var count = 0;
        var skippedLockedAln = 0;
        var updatedMarkers = [];
        
        for (var layerIdx in layerOps) {
            if (!layerOps.hasOwnProperty(layerIdx)) continue;
            var parsedLayerIdx = parseInt(layerIdx, 10);
            if (isNaN(parsedLayerIdx) || parsedLayerIdx < 1 || parsedLayerIdx > comp.numLayers) continue;
            var layer = comp.layer(parsedLayerIdx);
            if (!layer) continue;
            if (layer.locked) { skippedLockedAln++; continue; }
            
            var markerProp = layer.property("ADBE Marker");
            if (!markerProp) continue;
            
            var ops = layerOps[layerIdx];
            count += _applyMarkerMovesAtomic(markerProp, layer.index, ops, updatedMarkers, comp.frameDuration);
        }
        
        app.endUndoGroup();
        undoStarted = false;
        if (count === 0 && skippedLockedAln > 0) return error("Selected marker layers are locked");
        return success("Aligned " + count + " markers", { count: count, markers: updatedMarkers });
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * تطبيق Stagger على markers المحددة
 * الترتيب يعتمد على layerIndex (ترتيب الطبقات في الكومبوزيشن)
 * asc = من الطبقة الأولى (index أصغر) للأخيرة
 * desc = من الطبقة الأخيرة (index أكبر) للأولى
 * random = عشوائي
 */
function staggerTextoroMarkers(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var markersInput = opts.markers || [];
        var delay = _toNumber(opts.delay, 0.5);
        var order = opts.order || 'asc';
        
        if (markersInput.length === 0) return error("No markers selected");
        if (markersInput.length === 1) return success("Only one marker", { count: 1, markers: markersInput });
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");
        
        var markers = [];
        var skippedLockedPre = 0;
        for (var i = 0; i < markersInput.length; i++) {
            var layerIndex = parseInt(markersInput[i].layerIndex, 10);
            if (isNaN(layerIndex) || layerIndex <= 0 || layerIndex > comp.numLayers) continue;
            var preLayer = comp.layer(layerIndex);
            if (!preLayer) continue;
            if (preLayer.locked) { skippedLockedPre++; continue; }
            
            markers.push({
                layerIndex: layerIndex,
                markerIndex: _parseMarkerIndex(markersInput[i].markerIndex),
                type: markersInput[i].type || "",
                time: _toNumber(markersInput[i].time, 0)
            });
        }
        if (markers.length === 0) {
            return error(skippedLockedPre > 0 ? "Selected marker layers are locked" : "No valid markers");
        }
        
        // تجميع الـ markers حسب الطبقة للحفاظ على الترتيب والمدة الداخلية لكل طبقة (IN_START -> IN_END)
        var groupMap = {};
        var groups = [];
        for (var g = 0; g < markers.length; g++) {
            var mk = markers[g];
            var gk = String(mk.layerIndex);
            if (!groupMap[gk]) {
                groupMap[gk] = { layerIndex: mk.layerIndex, items: [] };
                groups.push(groupMap[gk]);
            }
            groupMap[gk].items.push(mk);
        }
        for (var gi = 0; gi < groups.length; gi++) {
            groups[gi].items.sort(function(a, b) {
                if (a.time !== b.time) return a.time - b.time;
                return (a.markerIndex || 0) - (b.markerIndex || 0);
            });
            groups[gi].anchor = groups[gi].items[0].time;
        }
        groups.sort(function(a, b) { return a.layerIndex - b.layerIndex; });

        var layerOps = {};
        if (groups.length > 1) {
            if (order === 'desc') {
                groups.reverse();
            } else if (order === 'random') {
                for (var r = groups.length - 1; r > 0; r--) {
                    var j = Math.floor(Math.random() * (r + 1));
                    var tempG = groups[r];
                    groups[r] = groups[j];
                    groups[j] = tempG;
                }
            }
            var baseAnchor = groups[0].anchor;
            for (var k = 1; k < groups.length; k++) {
                if (delay >= 0 ? (groups[k].anchor < baseAnchor) : (groups[k].anchor > baseAnchor)) {
                    baseAnchor = groups[k].anchor;
                }
            }
            for (var gx = 0; gx < groups.length; gx++) {
                var grp = groups[gx];
                var targetAnchor = baseAnchor + (gx * delay);
                layerOps[grp.layerIndex] = [];
                for (var mi = 0; mi < grp.items.length; mi++) {
                    var itm = grp.items[mi];
                    var relOff = itm.time - grp.anchor;
                    layerOps[grp.layerIndex].push({
                        markerIndex: itm.markerIndex,
                        type: itm.type,
                        time: itm.time,
                        newTime: targetAnchor + relOff
                    });
                }
            }
        } else {
            // طبقة واحدة فقط: توزيع تدريجي تصاعدي يحفظ الترتيب الزمني
            var singleItems = groups[0].items;
            var baseT = (delay >= 0) ? singleItems[0].time : singleItems[singleItems.length - 1].time;
            layerOps[groups[0].layerIndex] = [];
            for (var sx = 0; sx < singleItems.length; sx++) {
                var sItem = singleItems[sx];
                var stepIdx = (delay >= 0) ? sx : (singleItems.length - 1 - sx);
                layerOps[groups[0].layerIndex].push({
                    markerIndex: sItem.markerIndex,
                    type: sItem.type,
                    time: sItem.time,
                    newTime: baseT + (stepIdx * delay)
                });
            }
        }
        
        app.beginUndoGroup("TEXTORO - Stagger Markers");
        undoStarted = true;
        
        var count = 0;
        var skippedLockedStag = 0;
        var updatedMarkers = [];
        
        for (var layerIdx in layerOps) {
            if (!layerOps.hasOwnProperty(layerIdx)) continue;
            var parsedLayerIdx = parseInt(layerIdx, 10);
            if (isNaN(parsedLayerIdx) || parsedLayerIdx < 1 || parsedLayerIdx > comp.numLayers) continue;
            var layer = comp.layer(parsedLayerIdx);
            if (!layer) continue;
            if (layer.locked) { skippedLockedStag++; continue; }
            
            var markerProp = layer.property("ADBE Marker");
            if (!markerProp) continue;
            
            var ops = layerOps[layerIdx];
            count += _applyMarkerMovesAtomic(markerProp, layer.index, ops, updatedMarkers, comp.frameDuration);
        }
        
        app.endUndoGroup();
        undoStarted = false;
        if (count === 0 && skippedLockedStag > 0) return error("Selected marker layers are locked");
        return success("Applied Stagger to " + count + " markers", { count: count, markers: updatedMarkers });
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * حذف markers المحددة
 */
function deleteTextoroMarkers(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var markersInput = opts.markers || [];
        if (markersInput.length === 0) return error("No markers selected");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");
        
        var layerOps = {};
        for (var i = 0; i < markersInput.length; i++) {
            var m = markersInput[i];
            var layerIndex = parseInt(m.layerIndex, 10);
            if (isNaN(layerIndex) || layerIndex <= 0) continue;
            
            if (!layerOps[layerIndex]) layerOps[layerIndex] = [];
            layerOps[layerIndex].push({
                markerIndex: _parseMarkerIndex(m.markerIndex),
                type: m.type || "",
                time: _toNumber(m.time, 0)
            });
        }
        
        app.beginUndoGroup("TEXTORO - Delete Markers");
        undoStarted = true;
        
        var count = 0;
        var skippedLockedDel = 0;
        var delFd = (comp.frameDuration && comp.frameDuration > 0) ? comp.frameDuration : (1 / 25);
        var delTol = Math.min(MARKER_TIME_TOLERANCE, delFd * 0.45);
        for (var layerIdx in layerOps) {
            if (!layerOps.hasOwnProperty(layerIdx)) continue;
            var parsedLayerIdx = parseInt(layerIdx, 10);
            if (isNaN(parsedLayerIdx) || parsedLayerIdx < 1 || parsedLayerIdx > comp.numLayers) continue;
            var layer = comp.layer(parsedLayerIdx);
            if (!layer) continue;
            if (layer.locked) { skippedLockedDel++; continue; }
            
            var markerProp = layer.property("ADBE Marker");
            if (!markerProp) continue;
            
            var ops = layerOps[layerIdx];
            ops.sort(_sortMarkerOpsDescending);
            
            for (var j = 0; j < ops.length; j++) {
                var op = ops[j];
                var keyIndex = _resolveMarkerKey(markerProp, op, delTol);
                if (keyIndex === -1) continue;
                
                markerProp.removeKey(keyIndex);
                count++;
            }
        }
        
        app.endUndoGroup();
        undoStarted = false;
        if (count === 0 && skippedLockedDel > 0) return error("Selected marker layers are locked");
        return success("Deleted " + count + " markers", { count: count, skippedLocked: skippedLockedDel, markers: [] });
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// CTI JUMP, INLINE TIME EDIT & CUE REPAIR (MM-12 / MM-13)
// ═══════════════════════════════════════════════════════════════════

/**
 * قفز مؤشر التشغيل (CTI) في After Effects مباشرة إلى زمن الماركر
 */
function jumpToMarkerTime(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");

        var targetTime = _toNumber(opts.time, 0);
        if (typeof txSnapTimeToComp === "function") targetTime = txSnapTimeToComp(comp, targetTime);
        var maxT = (comp.duration && comp.duration > 0) ? Math.max(0, comp.duration - (comp.frameDuration || 0)) : targetTime;
        var clamped = Math.max(0, Math.min(maxT, targetTime));
        comp.time = clamped;
        return success("Playhead moved", { time: comp.time });
    } catch (e) {
        return error(e.toString());
    }
}

/**
 * تعديل زمن ماركر واحد مباشرة (يدعم Ripple اختيارياً)
 */
function setTextoroMarkerTime(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");

        var layerIndex = parseInt(opts.layerIndex, 10);
        if (isNaN(layerIndex) || layerIndex < 1 || layerIndex > comp.numLayers) return error("Invalid target layer");
        var layer = comp.layer(layerIndex);
        if (!layer) return error("Layer not found");
        if (layer.locked) return error("Target layer is locked");

        var markerProp = layer.property("ADBE Marker");
        if (!markerProp) return error("Marker property unavailable");

        var oldTime = _toNumber(opts.time, 0);
        var newTime = _toNumber(opts.newTime, oldTime);
        var isRipple = (opts.ripple === true);
        var delta = newTime - oldTime;
        var fd = (comp.frameDuration && comp.frameDuration > 0) ? comp.frameDuration : (1 / 25);

        var ops = [{
            markerIndex: _parseMarkerIndex(opts.markerIndex),
            type: opts.type || "",
            time: oldTime,
            newTime: newTime
        }];

        if (isRipple && Math.abs(delta) > 1e-6) {
            var knownR = ["IN_START", "IN_END", "OUT_START", "OUT_END", "BLINK_START", "BLINK_END", "M_IN_START", "M_IN_END", "M_OUT_START", "M_OUT_END"];
            for (var rk = 1; rk <= markerProp.numKeys; rk++) {
                var rt = markerProp.keyTime(rk);
                if (rt <= oldTime + fd * 0.45) continue;
                var rc = "";
                try { rc = markerProp.keyValue(rk).comment || ""; } catch (_eRC2) {}
                for (var kt = 0; kt < knownR.length; kt++) {
                    if (rc === knownR[kt]) {
                        ops.push({ markerIndex: rk, type: rc, time: rt, newTime: rt + delta });
                        break;
                    }
                }
            }
        }

        app.beginUndoGroup("TEXTORO - Set Marker Time");
        undoStarted = true;
        var updatedMarkers = [];
        var count = _applyMarkerMovesAtomic(markerProp, layer.index, ops, updatedMarkers, fd);
        app.endUndoGroup();
        undoStarted = false;

        if (count === 0) return error("Marker not found — refresh and retry");
        return success("Updated " + count + " marker(s)", { count: count, markers: updatedMarkers });
    } catch (e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch (_e) {}
        }
        return error(e.toString());
    }
}

/**
 * إصلاح أو استعادة أزواج الماركرز المقلوبة أو الناقصة على الطبقات النصية المحددة
 */
function repairTextoroMarkers(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON || "{}", {});
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (!_validateExpectedComp(comp, opts)) return error("Active composition changed — please refresh Markers");

        var layers = (typeof getSelectedTextLayers === "function") ? getSelectedTextLayers(comp) : [];
        if (layers.length === 0) return error("Select at least one text layer");

        var fd = (comp.frameDuration && comp.frameDuration > 0) ? comp.frameDuration : (1 / 25);
        app.beginUndoGroup("TEXTORO - Repair Markers");
        undoStarted = true;

        var repairedLayers = 0;
        var skippedLocked = 0;
        for (var li = 0; li < layers.length; li++) {
            var layer = layers[li];
            if (!layer) continue;
            if (layer.locked) { skippedLocked++; continue; }

            var fx = layer.property("ADBE Effect Parade");
            var hasTw = (typeof hasTypewriter === "function") ? hasTypewriter(layer) : false;
            var hasMotM = false;
            try {
                if (fx && fx.property("Motion Sync Mode") && Math.round(fx.property("Motion Sync Mode")(1).value) === 2) {
                    hasMotM = true;
                }
            } catch (_eHM) {}

            var didFix = false;
            if (hasTw && typeof txReadLayerMarkers === "function" && typeof txWriteLayerMarkers === "function") {
                var rmT = txReadLayerMarkers(layer, "");
                var showCur = false;
                try { if (fx && fx.property("Show Cursor")) showCur = (fx.property("Show Cursor")(1).value == 1); } catch (_eSC) {}
                var inS = Math.max(0, rmT.hasInStart ? rmT.inStart : 0);
                var bS = 0;
                if (showCur) {
                    bS = rmT.hasBlinkStart ? Math.max(0, Math.min(rmT.blinkStart, inS - fd)) : Math.max(0, inS - Math.max(0.5, fd));
                    if (inS < bS + fd) inS = bS + fd;
                }
                var inE = (rmT.hasInEnd && rmT.inEnd >= inS + fd) ? rmT.inEnd : (inS + Math.max(1.0, fd));
                var hasOutPair = (rmT.hasOutStart || rmT.hasOutEnd);
                var outS = hasOutPair ? Math.max(inE + fd, rmT.hasOutStart ? rmT.outStart : (inE + 2.0)) : -1;
                var outE = hasOutPair ? Math.max(outS + fd, (rmT.hasOutEnd && rmT.outEnd > outS) ? rmT.outEnd : (outS + 1.0)) : -1;
                var endRef = hasOutPair ? outE : inE;
                var bE = showCur ? Math.max(endRef + fd, rmT.hasBlinkEnd ? rmT.blinkEnd : (endRef + 1.0)) : 0;
                txWriteLayerMarkers(layer, {
                    timing: { inStart: inS, inEnd: inE, outStart: outS, outEnd: outE, noOut: !hasOutPair, blinkStart: bS, blinkEnd: bE },
                    prefix: "",
                    includeBlink: showCur,
                    clearBlink: !showCur
                });
                didFix = true;
            }
            if (hasMotM && typeof txReadLayerMarkers === "function" && typeof txWriteLayerMarkers === "function") {
                var rmM = txReadLayerMarkers(layer, "M_");
                var mInS = rmM.hasInStart ? rmM.inStart : 0;
                var mInE = (rmM.hasInEnd && rmM.inEnd >= mInS + fd) ? rmM.inEnd : (mInS + Math.max(0.8, fd));
                var hasMOut = (rmM.hasOutStart || rmM.hasOutEnd);
                var mOutS = hasMOut ? Math.max(mInE + fd, rmM.hasOutStart ? rmM.outStart : (mInE + 2.0)) : -1;
                var mOutE = hasMOut ? Math.max(mOutS + fd, (rmM.hasOutEnd && rmM.outEnd > mOutS) ? rmM.outEnd : (mOutS + 0.8)) : -1;
                var placedRep = txWriteLayerMarkers(layer, {
                    timing: { inStart: mInS, inEnd: mInE, outStart: mOutS, outEnd: mOutE, noOut: !hasMOut },
                    prefix: "M_",
                    includeBlink: false,
                    clearBlink: false
                });
                if (placedRep && typeof _syncMotionSlidersToMarkers === "function") {
                    _syncMotionSlidersToMarkers(layer, placedRep);
                }
                didFix = true;
            }
            if (didFix) repairedLayers++;
        }

        app.endUndoGroup();
        undoStarted = false;
        if (repairedLayers === 0 && skippedLocked > 0) return error("Selected text layer(s) are locked");
        if (repairedLayers === 0) return error("No Typewriter or Motion marker rigs found on selected layer(s)");
        return success("Repaired markers on " + repairedLayers + " layer(s)", { count: repairedLayers });
    } catch (e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch (_e) {}
        }
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// UTILITY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════

/**
 * إنشاء طبقة نص جديدة
 */
function createNewTextLayer(optsJSON) {
    var undoStarted = false; // F-05
    try {
        var opts = optsJSON ? safeJSONParse(optsJSON, null) : null;
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        if (opts && !_validateExpectedComp(comp, opts)) return error("Active composition changed");

        app.beginUndoGroup("TEXTORO - New Text Layer");
        undoStarted = true;

        var textLayer = comp.layers.addText("TEXTORO");
        textLayer.name = "TEXTORO";
        textLayer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width/2, comp.height/2]);
        if (typeof enforceTextDocumentProperties === "function") {
            var defFs = (typeof CONFIG !== "undefined" && CONFIG && CONFIG.DEFAULTS && CONFIG.DEFAULTS.FONT_SIZE > 0) ? CONFIG.DEFAULTS.FONT_SIZE : 64;
            enforceTextDocumentProperties(textLayer, {
                isNewLayer: true,
                direction: "ltr",
                enforceJustification: true,
                fontSize: defFs,
                applyTextColor: true,
                textColor: "#ffffff"
            });
        }

        app.endUndoGroup();
        undoStarted = false;
        return success("Created new text layer");

    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * الحصول على معلومات التحديد
 */
function getSelectionInfo() {
    try {
        var comp = getActiveComp();
        if (!comp) return success("", { hasComp: false });
        
        var sel = comp.selectedLayers;
        var textLayers = [];
        
        for (var i = 0; i < sel.length; i++) {
            if (sel[i] instanceof TextLayer) {
                textLayers.push({
                    index: sel[i].index,
                    name: sel[i].name
                });
            }
        }
        
        return success("", {
            hasComp: true,
            compName: comp.name,
            selectedCount: sel.length,
            textLayerCount: textLayers.length,
            textLayers: textLayers
        });
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * لقطة موحدة لحالة مساحة العمل في نداء IPC واحد (Comp + Selection + Text Layer Count)
 */
function getWorkspaceSnapshot() {
    try {
        var comp = getActiveComp();
        if (!comp) {
            return success("", {
                hasComp: false,
                comp: null,
                selection: { hasComp: false, selectedCount: 0, textLayerCount: 0, textLayers: [] },
                multiTextCount: 0
            });
        }

        var sel = comp.selectedLayers;
        var resolvedTextLayers = getSelectedTextLayers(comp);
        var textLayers = [];
        for (var i = 0; i < resolvedTextLayers.length; i++) {
            textLayers.push({
                index: resolvedTextLayers[i].index,
                name: resolvedTextLayers[i].name
            });
        }
        var compId = 0;
        var wsDisplayStart = 0;
        var wsDropFrame = false;
        var wsTime = 0;
        try { compId = comp.id || 0; } catch (_eCID) {}
        try { wsDisplayStart = comp.displayStartTime || 0; } catch (_eDST) {}
        try { wsDropFrame = !!comp.dropFrame; } catch (_eDF) {}
        try { wsTime = comp.time || 0; } catch (_eCTI) {}

        return success("", {
            hasComp: true,
            comp: {
                id: compId,
                name: comp.name,
                fps: comp.frameRate,
                frameDuration: comp.frameDuration,
                duration: comp.duration,
                time: wsTime,
                displayStartTime: wsDisplayStart,
                dropFrame: wsDropFrame,
                width: comp.width,
                height: comp.height
            },
            selection: {
                hasComp: true,
                compName: comp.name,
                selectedCount: sel.length,
                textLayerCount: textLayers.length,
                textLayers: textLayers
            },
            multiTextCount: textLayers.length
        });
    } catch (e) {
        return error(e.toString());
    }
}

_debugLog("[TEXTORO] LayerOperations module loaded!");
