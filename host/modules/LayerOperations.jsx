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
        
        var selectedLayers = comp.selectedLayers;
        if (selectedLayers.length === 0) return error("Select layers first");
        
        app.beginUndoGroup("TEXTORO - Offset Layers");
        undoStarted = true;

        var boxMapOff = (typeof buildBoxLayerMap === "function") ? buildBoxLayerMap(comp) : null;
        var linkedBoxMap = _collectLinkedBoxIndices(comp, selectedLayers, boxMapOff);
        var count = 0;
        for (var i = 0; i < selectedLayers.length; i++) {
            var layer = selectedLayers[i];
            if (layer.locked || linkedBoxMap.hasOwnProperty(String(layer.index))) continue;
            var newStart = layer.startTime + offset;
            _syncLinkedBoxStartTime(comp, layer, newStart, boxMapOff);
            layer.startTime = newStart;
            count++;
        }

        app.endUndoGroup();
        undoStarted = false;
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
        
        var selectedLayers = comp.selectedLayers;
        if (selectedLayers.length === 0) return error("Select layers first");
        
        // نسخ الطبقات لمصفوفة
        var boxMapStag = (typeof buildBoxLayerMap === "function") ? buildBoxLayerMap(comp) : null;
        var linkedBoxMap = _collectLinkedBoxIndices(comp, selectedLayers, boxMapStag);
        var layers = [];
        for (var i = 0; i < selectedLayers.length; i++) {
            if (selectedLayers[i].locked || linkedBoxMap.hasOwnProperty(String(selectedLayers[i].index))) continue;
            layers.push({
                layer: selectedLayers[i],
                index: selectedLayers[i].index,
                inPoint: selectedLayers[i].inPoint
            });
        }
        
        // ترتيب حسب index
        layers.sort(function(a, b) { return a.index - b.index; });

        // التقاط baseTime من الطبقة غير المقفلة الأولى وفق inPoint المرئي (يدعم الطبقات المقصوصة)
        var baseTime = layers.length > 0 ? layers[0].inPoint : 0;
        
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
            var stagStart = targetLayer.startTime + deltaStart;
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
        
        var selectedLayers = comp.selectedLayers;
        if (selectedLayers.length === 0) return error("Select layers first");
        
        app.beginUndoGroup("TEXTORO - Align Layers");
        undoStarted = true;

        var boxMapAln = (typeof buildBoxLayerMap === "function") ? buildBoxLayerMap(comp) : null;
        var linkedBoxMap = _collectLinkedBoxIndices(comp, selectedLayers, boxMapAln);
        var count = 0;
        for (var i = 0; i < selectedLayers.length; i++) {
            if (selectedLayers[i].locked || linkedBoxMap.hasOwnProperty(String(selectedLayers[i].index))) continue;
            var deltaAln = targetTime - selectedLayers[i].inPoint;
            var nextAlnStart = selectedLayers[i].startTime + deltaAln;
            _syncLinkedBoxStartTime(comp, selectedLayers[i], nextAlnStart, boxMapAln);
            selectedLayers[i].startTime = nextAlnStart;
            count++;
        }

        app.endUndoGroup();
        undoStarted = false;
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
    var fd = (frameDuration && frameDuration > 0) ? frameDuration : 0.04;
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

    // Phase 2: ترتيب تصاعدي وإدراج على شبكة فريمات صحيحة دقيقة k*fd (تدعم 23.976/29.97/59.94/60/120fps و t < 0)
    resolved.sort(function(a, b) { return a.newTime - b.newTime; });
    var inserted = [];
    for (var k = 0; k < resolved.length; k++) {
        var item = resolved[k];
        var rawK = item.newTime / fd;
        var frameIdx = (rawK >= 0) ? Math.floor(rawK + 0.5 + 1e-12) : Math.ceil(rawK - 0.5 - 1e-12);
        var insertTime = frameIdx * fd;
        var guard = 0;
        while (guard < 60) {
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
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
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
        
        markers.sort(function(a, b) { return a.time - b.time; });
        
        return success("", { markers: markers, count: markers.length });
        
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
        
        if (markersInput.length === 0) return error("No markers selected");
        if (offset === 0) return success("No changes", { count: 0, markers: [] });
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layerOps = {};
        for (var i = 0; i < markersInput.length; i++) {
            var m = markersInput[i];
            var layerIndex = parseInt(m.layerIndex, 10);
            if (isNaN(layerIndex) || layerIndex <= 0) continue;
            
            if (!layerOps[layerIndex]) layerOps[layerIndex] = [];
            
            var oldTime = _toNumber(m.time, 0);
            layerOps[layerIndex].push({
                markerIndex: _parseMarkerIndex(m.markerIndex),
                type: m.type || "",
                time: oldTime,
                newTime: oldTime + offset
            });
        }
        
        app.beginUndoGroup("TEXTORO - Offset Markers");
        undoStarted = true;
        
        var count = 0;
        var skippedLocked = 0;
        var updatedMarkers = [];
        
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
        
        var markers = [];
        for (var i = 0; i < markersInput.length; i++) {
            var layerIndex = parseInt(markersInput[i].layerIndex, 10);
            if (isNaN(layerIndex) || layerIndex <= 0) continue;
            
            markers.push({
                layerIndex: layerIndex,
                markerIndex: _parseMarkerIndex(markersInput[i].markerIndex),
                type: markersInput[i].type || "",
                time: _toNumber(markersInput[i].time, 0)
            });
        }
        if (markers.length === 0) return error("No valid markers");
        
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
        for (var layerIdx in layerOps) {
            if (!layerOps.hasOwnProperty(layerIdx)) continue;
            var parsedLayerIdx = parseInt(layerIdx, 10);
            if (isNaN(parsedLayerIdx) || parsedLayerIdx < 1 || parsedLayerIdx > comp.numLayers) continue;
            var layer = comp.layer(parsedLayerIdx);
            if (!layer || layer.locked) continue;
            
            var markerProp = layer.property("ADBE Marker");
            if (!markerProp) continue;
            
            var ops = layerOps[layerIdx];
            ops.sort(_sortMarkerOpsDescending);
            
            for (var j = 0; j < ops.length; j++) {
                var op = ops[j];
                var keyIndex = _resolveMarkerKey(markerProp, op);
                if (keyIndex === -1) continue;
                
                markerProp.removeKey(keyIndex);
                count++;
            }
        }
        
        app.endUndoGroup();
        undoStarted = false;
        return success("Deleted " + count + " markers", { count: count, markers: [] });
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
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
function createNewTextLayer() {
    var undoStarted = false; // F-05
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");

        app.beginUndoGroup("TEXTORO - New Text Layer");
        undoStarted = true;

        var textLayer = comp.layers.addText("TEXTORO");
        textLayer.name = "TEXTORO";
        textLayer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width/2, comp.height/2]);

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
        try { compId = comp.id || 0; } catch (_eCID) {}

        return success("", {
            hasComp: true,
            comp: {
                id: compId,
                name: comp.name,
                fps: comp.frameRate,
                frameDuration: comp.frameDuration,
                duration: comp.duration,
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
