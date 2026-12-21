/**
 * TEXTORO - MOGRT Builder Manager Module (Essential Graphics Studio)
 * بناء وفحص وتصدير قوالب Motion Graphics Templates (.mogrt)
 * v1.1.0 - Verified against After Effects 25.3.2x2
 *
 * Dependencies: Config.jsx, Utilities.jsx, TypewriterManager.jsx, BoxManager.jsx, MotionManager.jsx
 *
 * Verified AE 25.3.2 APIs used:
 * - comp.motionGraphicsTemplateName
 * - comp.motionGraphicsTemplateControllerCount
 * - comp.getMotionGraphicsTemplateControllerName(idx)   (1-indexed)
 * - comp.setMotionGraphicsControllerName(idx, name)     (no "Template" in setter)
 * - comp.openInEssentialGraphics()
 * - comp.exportAsMotionGraphicsTemplate(overwrite, fsPath)
 * - prop.canAddToMotionGraphicsTemplate(comp)
 * - prop.addToMotionGraphicsTemplateAs(comp, label)     (prepends at index 1 -> inject in reverse order)
 * - comp.markerProperty + MarkerValue.protectedRegion = true
 */

_debugLog("[TEXTORO] Loading MogrtManager module...");

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});

// Module load flag
var MOGRTMANAGER_MODULE_LOADED = true;

// ═══════════════════════════════════════════════════════════════════
// CURATED MOGRT CONTROL CATALOG (Exact Controller Registry Names)
// ═══════════════════════════════════════════════════════════════════

var MOGRT_TEXT_EFFECTS = [
    { name: "Font Size", label: "Font Size", egp: "Font Size", bundle: "essential" },
    { name: "Text Color", label: "Text Color", egp: "Text Color", bundle: "essential" },
    { name: "TW Auto", label: "Auto Typing", egp: "Auto Typing", bundle: "pro" },
    { name: "TW Progress", label: "Type Progress", egp: "Type Progress", bundle: "pro" },
    { name: "Show Cursor", label: "Show Cursor", egp: "Show Cursor", bundle: "standard" },
    { name: "Cursor Color", label: "Cursor Color", egp: "Cursor Color", bundle: "standard" },
    { name: "Cursor Type", label: "Cursor Style", egp: "Cursor Style", bundle: "pro" },
    { name: "Cursor Before Text", label: "Cursor Front", egp: "Cursor Before Text", bundle: "pro" },
    { name: "Cursor Spacing", label: "Cursor Space", egp: "Cursor Spacing", bundle: "pro" },
    { name: "Blink Speed", label: "Blink Speed", egp: "Blink Speed", bundle: "pro" },
    { name: "Type Blur", label: "Type Blur", egp: "Type Blur", bundle: "standard" },
    { name: "Blur Out", label: "Blur Out", egp: "Blur Out", bundle: "pro" },
    { name: "Word Mode", label: "Word Mode", egp: "Word Mode", bundle: "pro" },
    { name: "TW Reverse", label: "Reverse Type", egp: "Reverse Type", bundle: "pro" },
    { name: "Random Speed", label: "Random Speed", egp: "Random Speed", bundle: "pro" },
    { name: "Easing Type", label: "Type Easing", egp: "Type Easing", bundle: "pro" },
    { name: "Easing Strength", label: "Ease Strength", egp: "Type Ease Strength", bundle: "pro" }
];

var MOGRT_BOX_EFFECTS = [
    { name: "Fill Color", label: "Fill Color", egp: "Box Fill Color", bundle: "essential" },
    { name: "Fill Opacity", label: "Fill Opacity", egp: "Box Fill Opacity", bundle: "essential" },
    { name: "Box Opacity", label: "Box Opacity", egp: "Box Opacity", bundle: "essential" },
    { name: "Padding Left", label: "Pad Left", egp: "Box Padding Left", bundle: "standard" },
    { name: "Padding Right", label: "Pad Right", egp: "Box Padding Right", bundle: "standard" },
    { name: "Padding Top", label: "Pad Top", egp: "Box Padding Top", bundle: "standard" },
    { name: "Padding Bottom", label: "Pad Bottom", egp: "Box Padding Bottom", bundle: "standard" },
    { name: "Corner Radius", label: "Corner Radius", egp: "Box Corner Radius", bundle: "standard" },
    { name: "Corner TL", label: "Corner TL", egp: "Box Corner TL", bundle: "standard" },
    { name: "Corner TR", label: "Corner TR", egp: "Box Corner TR", bundle: "standard" },
    { name: "Corner BR", label: "Corner BR", egp: "Box Corner BR", bundle: "standard" },
    { name: "Corner BL", label: "Corner BL", egp: "Box Corner BL", bundle: "standard" },
    { name: "Stroke Color", label: "Stroke Color", egp: "Box Stroke Color", bundle: "standard" },
    { name: "Stroke Width", label: "Stroke Width", egp: "Box Stroke Width", bundle: "standard" },
    { name: "Stroke Opacity", label: "Stroke Opacity", egp: "Box Stroke Opacity", bundle: "pro" },
    { name: "Stroke Align", label: "Stroke Align", egp: "Box Stroke Align", bundle: "pro" },
    { name: "Stroke Top", label: "Stroke Top", egp: "Box Stroke Top", bundle: "pro" },
    { name: "Stroke Right", label: "Stroke Right", egp: "Box Stroke Right", bundle: "pro" },
    { name: "Stroke Bottom", label: "Stroke Bottom", egp: "Box Stroke Bottom", bundle: "pro" },
    { name: "Stroke Left", label: "Stroke Left", egp: "Box Stroke Left", bundle: "pro" },
    { name: "Stroke Dash", label: "Stroke Dash", egp: "Box Stroke Dash", bundle: "pro" },
    { name: "Stroke Gap", label: "Stroke Gap", egp: "Box Stroke Gap", bundle: "pro" },
    { name: "Trim Start", label: "Trim Start", egp: "Box Trim Start", bundle: "pro" },
    { name: "Trim End", label: "Trim End", egp: "Box Trim End", bundle: "pro" },
    { name: "Trim Offset", label: "Trim Offset", egp: "Box Trim Offset", bundle: "pro" },
    { name: "Path Offset", label: "Path Offset", egp: "Box Path Offset", bundle: "pro" },
    { name: "Lock Box Size", label: "Lock Size", egp: "Lock Box Size", bundle: "pro" }
];

var MOGRT_MOTION_EFFECTS = [
    { name: "Animate Position", label: "Anim Pos", egp: "Animate Position", bundle: "pro" },
    { name: "Pos From X", label: "Pos From X", egp: "Motion Pos X", bundle: "pro" },
    { name: "Pos From Y", label: "Pos From Y", egp: "Motion Pos Y", bundle: "pro" },
    { name: "Animate Scale", label: "Anim Scale", egp: "Animate Scale", bundle: "pro" },
    { name: "Scale From", label: "Scale From", egp: "Motion Scale From", bundle: "pro" },
    { name: "Animate Rotation", label: "Anim Rot", egp: "Animate Rotation", bundle: "pro" },
    { name: "Rot From", label: "Rot From", egp: "Motion Rotation From", bundle: "pro" },
    { name: "Animate Opacity", label: "Anim Opacity", egp: "Animate Opacity", bundle: "pro" },
    { name: "Opacity From", label: "Opacity From", egp: "Motion Opacity From", bundle: "pro" },
    { name: "Motion Easing Type", label: "Motion Ease", egp: "Motion Easing", bundle: "pro" },
    { name: "Motion Easing Strength", label: "Ease Power", egp: "Motion Ease Power", bundle: "pro" },
    { name: "Spring Stiffness", label: "Stiffness", egp: "Spring Stiffness", bundle: "pro" },
    { name: "Spring Damping", label: "Damping", egp: "Spring Damping", bundle: "pro" },
    { name: "Spring Mass", label: "Spring Mass", egp: "Spring Mass", bundle: "pro" }
];

var MOGRT_TRANSFORM_PROPS = [
    { matchName: "ADBE Position", id: "tf:Position", label: "Layer Pos", egp: "Position", bundle: "standard" },
    { matchName: "ADBE Scale", id: "tf:Scale", label: "Layer Scale", egp: "Scale", bundle: "standard" },
    { matchName: "ADBE Rotate Z", id: "tf:Rotation", label: "Layer Rot", egp: "Rotation", bundle: "pro" },
    { matchName: "ADBE Opacity", id: "tf:Opacity", label: "Layer Opacity", egp: "Layer Opacity", bundle: "pro" }
];

// ═══════════════════════════════════════════════════════════════════
// INTERNAL HELPERS (STRICT ES3)
// ═══════════════════════════════════════════════════════════════════

function _mogrtInArray(arr, val) {
    if (!arr) return false;
    for (var i = 0; i < arr.length; i++) {
        if (arr[i] === val) return true;
    }
    return false;
}

function _mogrtIsTextLayer(lyr) {
    if (!lyr) return false;
    try {
        if (lyr instanceof TextLayer) return true;
    } catch (_eTL) {}
    try {
        return !!(lyr.property && lyr.property("ADBE Text Properties"));
    } catch (_eTP) {}
    return false;
}

function _mogrtSanitizeFilename(name) {
    var s = txTrim(String(name || "TEXTORO_Template"));
    s = s.replace(/[\\\/:*?"<>|]/g, "_");
    s = s.replace(/\s+/g, " ");
    if (!s || s === "." || s === "..") s = "TEXTORO_Template";
    var upper = s.toUpperCase();
    var reserved = ["CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9"];
    if (_mogrtInArray(reserved, upper)) s = s + "_Template";
    return s;
}

function _mogrtReadCompEgpNames(comp) {
    var names = [];
    if (!comp) return names;
    var count = 0;
    try { count = comp.motionGraphicsTemplateControllerCount || 0; } catch (_eC) { count = 0; }
    for (var i = 1; i <= count; i++) {
        try {
            names.push(String(comp.getMotionGraphicsTemplateControllerName(i) || ""));
        } catch (_eN) {}
    }
    return names;
}

function _mogrtScanLayerExprErrors(layer, outList) {
    var count = 0;
    if (!layer) return 0;
    function walk(pg, pathPrefix) {
        if (!pg || !pg.numProperties) return;
        for (var i = 1; i <= pg.numProperties; i++) {
            var p = null;
            try { p = pg.property(i); } catch (_eP) { continue; }
            if (!p) continue;
            var pName = "";
            try { pName = p.name; } catch (_ePN) {}
            var curPath = pathPrefix ? (pathPrefix + " > " + pName) : pName;
            try {
                if (p.canSetExpression && p.expressionEnabled && p.expressionError && String(p.expressionError).length > 0) {
                    count++;
                    if (outList && outList.length < 6) {
                        outList.push(layer.name + " :: " + curPath + " -> " + String(p.expressionError));
                    }
                }
            } catch (_eEx) {}
            try {
                if (p.numProperties && p.numProperties > 0) {
                    walk(p, curPath);
                }
            } catch (_eRec) {}
        }
    }
    walk(layer, "");
    return count;
}

function _mogrtReadLayerMarkerBounds(layer) {
    var res = { hasIn: false, inStart: -1, inEnd: -1, hasOut: false, outStart: -1, outEnd: -1 };
    if (!layer) return res;
    try {
        var mk = layer.property("ADBE Marker");
        if (!mk || mk.numKeys < 1) return res;
        for (var i = 1; i <= mk.numKeys; i++) {
            var c = "";
            var t = 0;
            try {
                c = String(mk.keyValue(i).comment || "");
                t = mk.keyTime(i);
            } catch (_eM) { continue; }
            if (c === "IN_START" || c === "M_IN_START") {
                if (!res.hasIn || t < res.inStart) res.inStart = t;
                res.hasIn = true;
            } else if (c === "IN_END" || c === "M_IN_END") {
                if (!res.hasIn || t > res.inEnd) res.inEnd = t;
                res.hasIn = true;
            } else if (c === "OUT_START" || c === "M_OUT_START") {
                if (!res.hasOut || t < res.outStart) res.outStart = t;
                res.hasOut = true;
            } else if (c === "OUT_END" || c === "M_OUT_END") {
                if (!res.hasOut || t > res.outEnd) res.outEnd = t;
                res.hasOut = true;
            }
        }
        if (res.hasIn && res.inStart < 0 && res.inEnd >= 0) res.inStart = layer.inPoint;
        if (res.hasIn && res.inEnd < res.inStart) res.inEnd = res.inStart;
        if (res.hasOut && res.outStart < 0 && res.outEnd >= 0) res.outStart = res.outEnd;
        if (res.hasOut && res.outEnd < res.outStart) res.outEnd = res.outStart;
    } catch (_eMk) {}
    return res;
}

function _mogrtReadCompProtectedRegions(comp) {
    var out = { hasIntro: false, introStart: 0, introEnd: 0, hasOutro: false, outroStart: 0, outroEnd: 0, count: 0 };
    if (!comp) return out;
    try {
        var mp = comp.markerProperty;
        if (!mp || mp.numKeys < 1) return out;
        var regions = [];
        for (var i = 1; i <= mp.numKeys; i++) {
            var mv = null;
            var kt = 0;
            try {
                mv = mp.keyValue(i);
                kt = mp.keyTime(i);
            } catch (_eK) { continue; }
            if (!mv || !mv.protectedRegion) continue;
            var dur = Number(mv.duration) || 0;
            if (dur <= 0) continue;
            regions.push({ comment: String(mv.comment || ""), start: kt, end: kt + dur });
        }
        out.count = regions.length;
        for (var r = 0; r < regions.length; r++) {
            var reg = regions[r];
            var lc = reg.comment.toLowerCase();
            if (!out.hasIntro && (lc.indexOf("intro") !== -1 || r === 0)) {
                out.hasIntro = true;
                out.introStart = reg.start;
                out.introEnd = reg.end;
            } else if (!out.hasOutro && (lc.indexOf("outro") !== -1 || r > 0)) {
                out.hasOutro = true;
                out.outroStart = reg.start;
                out.outroEnd = reg.end;
            }
        }
    } catch (_eR) {}
    return out;
}

function _mogrtCheckDormantAnimators(textLayer) {
    if (!textLayer) return true;
    try {
        var tp = textLayer.property("ADBE Text Properties");
        if (!tp) return true;
        var anims = tp.property("ADBE Text Animators");
        if (!anims) return false;
        var hasCursor = false;
        var hasBlur = false;
        for (var i = 1; i <= anims.numProperties; i++) {
            var nm = String(anims.property(i).name || "");
            if (nm === "Cursor Blink") hasCursor = true;
            if (nm === "Type Blur") hasBlur = true;
        }
        return hasCursor && hasBlur;
    } catch (_eA) {}
    return false;
}

function _mogrtBuildLayerControls(comp, textLayer, egpNames) {
    var controls = [];
    if (!textLayer) return controls;

    // 1. Source Text (Always first in Text group)
    var textProp = null;
    try { textProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document"); } catch (_eT) {}
    if (textProp) {
        var canAddTxt = true;
        try { canAddTxt = !!textProp.canAddToMotionGraphicsTemplate(comp); } catch (_eCA) {}
        if (canAddTxt) {
            controls.push({
                id: "sourceText",
                layerIndex: textLayer.index,
                group: "text",
                kind: "sourceText",
                effectName: "Source Text",
                label: "Source Text",
                defaultEgpLabel: "Source Text",
                bundle: "essential",
                alreadyInEgp: _mogrtInArray(egpNames, "Source Text")
            });
        }
    }

    // 2. Effect Controls discovered live on the layer
    var fx = null;
    try { fx = textLayer.property("ADBE Effect Parade"); } catch (_eFx) {}

    // Auto-provisionable Font Size slider for plain or legacy layers lacking "Font Size" effect
    if (textProp && (!fx || !findEffectControl(fx, "Font Size"))) {
        controls.push({
            id: "fx:Font Size",
            layerIndex: textLayer.index,
            group: "text",
            kind: "fontSize",
            effectName: "Font Size",
            label: "Font Size",
            defaultEgpLabel: "Font Size",
            bundle: "essential",
            alreadyInEgp: _mogrtInArray(egpNames, "Font Size")
        });
    }

    function collectEffects(catalog, groupKey) {
        if (!fx) return;
        for (var i = 0; i < catalog.length; i++) {
            var spec = catalog[i];
            var eff = findEffectControl(fx, spec.name);
            if (!eff) continue;
            var param = null;
            try { param = eff.property(1); } catch (_eP1) {}
            if (!param) continue;
            var canAdd = true;
            try { canAdd = !!param.canAddToMotionGraphicsTemplate(comp); } catch (_eCA2) {}
            if (!canAdd) continue;
            controls.push({
                id: "fx:" + spec.name,
                layerIndex: textLayer.index,
                group: groupKey,
                kind: "effect",
                effectName: spec.name,
                label: spec.label,
                defaultEgpLabel: spec.egp,
                bundle: spec.bundle,
                alreadyInEgp: _mogrtInArray(egpNames, spec.egp) || _mogrtInArray(egpNames, spec.name)
            });
        }
    }

    collectEffects(MOGRT_TEXT_EFFECTS, "text");
    collectEffects(MOGRT_BOX_EFFECTS, "box");
    collectEffects(MOGRT_MOTION_EFFECTS, "motion");

    // 3. Transform Properties (skip Position if separated to avoid AE separated-position error)
    var tf = null;
    try { tf = textLayer.property("ADBE Transform Group"); } catch (_eTf) {}
    if (tf) {
        for (var ti = 0; ti < MOGRT_TRANSFORM_PROPS.length; ti++) {
            var tSpec = MOGRT_TRANSFORM_PROPS[ti];
            var tProp = null;
            try { tProp = tf.property(tSpec.matchName); } catch (_eTP) {}
            if (!tProp) continue;
            if (tSpec.matchName === "ADBE Position") {
                var sep = false;
                try { sep = !!tProp.dimensionsSeparated; } catch (_eSep) {}
                if (sep) continue;
            }
            var canAddTf = true;
            try { canAddTf = !!tProp.canAddToMotionGraphicsTemplate(comp); } catch (_eCAT) {}
            if (!canAddTf) continue;
            controls.push({
                id: tSpec.id,
                layerIndex: textLayer.index,
                group: "motion",
                kind: "transform",
                effectName: tSpec.matchName,
                label: tSpec.label,
                defaultEgpLabel: tSpec.egp,
                bundle: tSpec.bundle,
                alreadyInEgp: _mogrtInArray(egpNames, tSpec.egp)
            });
        }
    }

    return controls;
}

function _mogrtResolvePropertyOnComp(comp, item) {
    if (!comp || !item) return null;
    var idx = parseInt(item.layerIndex, 10);
    if (isNaN(idx) || idx < 1 || idx > comp.numLayers) return null;
    var layer = null;
    try { layer = comp.layer(idx); } catch (_eL) { return null; }
    if (!layer) return null;

    if (item.kind === "sourceText") {
        try {
            return layer.property("ADBE Text Properties").property("ADBE Text Document");
        } catch (_eST) { return null; }
    }
    if (item.kind === "fontSize") {
        try {
            var fxFs = layer.property("ADBE Effect Parade");
            var effFs = findEffectControl(fxFs, "Font Size");
            var tpFs = layer.property("ADBE Text Properties").property("ADBE Text Document");
            if (!effFs) {
                var initFs = 60;
                try {
                    var docFs = tpFs.valueAtTime(comp.time, true);
                    if (docFs && docFs.fontSize > 0) initFs = Math.round(docFs.fontSize);
                } catch (_eReadFs) {}
                effFs = addSlider(fxFs, "Font Size", initFs);
            }
            // Ensure Source Text expression respects "Font Size" Slider cleanly (both plain & legacy TW layers)
            if (tpFs && tpFs.canSetExpression) {
                var curExpr = String(tpFs.expression || "");
                if (!curExpr) {
                    tpFs.expression = 'var fs = 0; try { fs = effect("Font Size")(1).value; } catch(e) {} if (fs > 0 && typeof style !== "undefined" && style && typeof style.setFontSize === "function") { style.setFontSize(Math.max(1, fs)).setText(value); } else { value; }';
                } else if (curExpr.indexOf('"Font Size"') === -1 && findEffectControl(fxFs, "TW Auto") && typeof buildSourceTextExpr === "function") {
                    tpFs.expression = buildSourceTextExpr();
                }
            }
            return effFs ? effFs.property(1) : null;
        } catch (_eFSProv) { return null; }
    }
    if (item.kind === "effect") {
        try {
            var fx = layer.property("ADBE Effect Parade");
            var eff = findEffectControl(fx, String(item.effectName || ""));
            return eff ? eff.property(1) : null;
        } catch (_eEF) { return null; }
    }
    if (item.kind === "transform") {
        try {
            var tf = layer.property("ADBE Transform Group");
            var tp = tf ? tf.property(String(item.effectName || "")) : null;
            if (tp && item.effectName === "ADBE Position" && tp.dimensionsSeparated) return null;
            return tp;
        } catch (_eTF) { return null; }
    }
    return null;
}

function _mogrtApplyProtectedRegionsInternal(comp, regions) {
    if (!comp || !regions) return false;
    var mp = null;
    try { mp = comp.markerProperty; } catch (_eMP) { return false; }
    if (!mp) return false;

    // Remove existing TEXTORO-managed protected region markers ("Intro" / "Outro")
    for (var i = mp.numKeys; i >= 1; i--) {
        try {
            var mv = mp.keyValue(i);
            var c = String((mv && mv.comment) || "");
            if (mv && mv.protectedRegion && (c === "Intro" || c === "Outro" || c === "TEXTORO Intro" || c === "TEXTORO Outro")) {
                mp.removeKey(i);
            }
        } catch (_eRm) {}
    }

    if (!regions.enabled) return true;

    var compDur = Number(comp.duration) || 10;
    var frameDur = Number(comp.frameDuration) || (1 / 25);
    var introStart = toFiniteNumber(regions.introStart, 0);
    var introEnd = toFiniteNumber(regions.introEnd, 0);
    var outroStart = toFiniteNumber(regions.outroStart, 0);
    var outroEnd = toFiniteNumber(regions.outroEnd, 0);

    if (introStart < 0) introStart = 0;
    if (introEnd > compDur) introEnd = compDur;
    if (outroStart < 0) outroStart = 0;
    if (outroEnd > compDur) outroEnd = compDur;

    // Prevent overlap between Intro and Outro protected regions
    if (introEnd > introStart && outroEnd > outroStart && introEnd > outroStart) {
        var mid = (introEnd + outroStart) / 2;
        introEnd = Math.max(introStart, mid - frameDur);
        outroStart = Math.min(outroEnd, mid + frameDur);
    }

    var appliedAny = false;
    if (introEnd - introStart >= frameDur * 0.5) {
        var mvIn = new MarkerValue("Intro");
        mvIn.duration = introEnd - introStart;
        mvIn.protectedRegion = true;
        mp.setValueAtTime(introStart, mvIn);
        appliedAny = true;
    }

    if (outroEnd - outroStart >= frameDur * 0.5) {
        var mvOut = new MarkerValue("Outro");
        mvOut.duration = outroEnd - outroStart;
        mvOut.protectedRegion = true;
        mp.setValueAtTime(outroStart, mvOut);
        appliedAny = true;
    }

    return appliedAny;
}

function _mogrtInjectControlsReverse(comp, controls) {
    var resolved = [];
    for (var i = 0; i < controls.length; i++) {
        var item = controls[i];
        var prop = _mogrtResolvePropertyOnComp(comp, item);
        if (!prop) continue;
        var canAdd = false;
        try { canAdd = !!prop.canAddToMotionGraphicsTemplate(comp); } catch (_eC) { canAdd = false; }
        if (!canAdd) continue;
        var label = txTrim(String(item.egpLabel || item.label || item.effectName || "Control"));
        if (!label) label = "Control";
        resolved.push({ prop: prop, label: label });
    }

    var addedCount = 0;
    var skippedCount = controls.length - resolved.length;

    // CRITICAL VERIFIED AE 25.3.2 BEHAVIOR:
    // addToMotionGraphicsTemplateAs() PREPENDS each new controller at index 1.
    // Injecting in REVERSE order guarantees top-to-bottom Premiere Pro ordering!
    for (var r = resolved.length - 1; r >= 0; r--) {
        var entry = resolved[r];
        var ok = false;
        try {
            if (typeof entry.prop.addToMotionGraphicsTemplateAs === "function") {
                ok = !!entry.prop.addToMotionGraphicsTemplateAs(comp, entry.label);
            } else {
                ok = !!entry.prop.addToMotionGraphicsTemplate(comp);
                if (ok && typeof comp.setMotionGraphicsControllerName === "function") {
                    try { comp.setMotionGraphicsControllerName(1, entry.label); } catch (_eRn) {}
                }
            }
        } catch (_eAdd) {
            ok = false;
        }
        if (ok) addedCount++;
        else skippedCount++;
    }

    return { addedCount: addedCount, skippedCount: skippedCount };
}

// ═══════════════════════════════════════════════════════════════════
// PUBLIC HOST APIs (ALLOWLISTED IN HostBridge.js)
// ═══════════════════════════════════════════════════════════════════

/**
 * 1. فحص الكومبوزيشن النشط وطبقات TEXTORO لإعداد تبويب MOGRT
 */
function inspectCompForMogrt(argsJson) {
    try {
        var comp = getActiveComp();
        if (!comp) return error("No active composition");

        var egpNames = _mogrtReadCompEgpNames(comp);
        var templateName = "";
        try { templateName = txTrim(String(comp.motionGraphicsTemplateName || "")); } catch (_eTN) {}
        if (!templateName) templateName = String(comp.name || "TEXTORO_Template");

        var exprEngine = "";
        try { exprEngine = String(app.project.expressionEngine || ""); } catch (_eEE) {}

        var layers = [];
        var liveTextIssues = [];
        var rtlIssues = [];
        var exprErrorDetails = [];
        var totalExprErrors = 0;
        var dormantAnimatorsOk = true;

        var sugInStart = -1;
        var sugInEnd = -1;
        var sugOutStart = -1;
        var sugOutEnd = -1;
        var hasSuggestedMarkers = false;

        for (var i = 1; i <= comp.numLayers; i++) {
            var lyr = comp.layer(i);
            if (!lyr || !_mogrtIsTextLayer(lyr)) continue;

            var status = getLayerStatus(lyr);
            var fx = null;
            try { fx = lyr.property("ADBE Effect Parade"); } catch (_eFx) {}

            var hasLiveCtrl = false;
            var liveVal = true;
            var hasTWCtrl = !!(fx && findEffectControl(fx, "TW Auto"));
            var hasBoxCtrl = !!(fx && (findEffectControl(fx, "Fill Color") || findEffectControl(fx, "Padding Left")));
            var hasMotCtrl = !!(fx && findEffectControl(fx, "Motion In Start"));

            if (fx) {
                var liveEff = findEffectControl(fx, "Live Text");
                if (liveEff) {
                    hasLiveCtrl = true;
                    try { liveVal = (liveEff.property(1).value >= 0.5); } catch (_eLV) {}
                }
            }

            var isTW = status.hasTypewriter || hasTWCtrl;
            var isBox = status.hasBox || hasBoxCtrl;
            var isMot = status.hasMotion || hasMotCtrl;
            var isTextoro = status.isTextoro || isTW || isBox || isMot;

            // Read preview text
            var preview = "";
            try {
                var orig = getOriginalText(lyr);
                if (orig) preview = String(orig);
                else {
                    var tp = lyr.property("ADBE Text Properties").property("ADBE Text Document");
                    preview = String(tp.valueAtTime(comp.time, true).text || "");
                }
            } catch (_ePv) {}
            preview = txTrim(preview).replace(/[\r\n]+/g, " ");
            if (preview.length > 36) preview = preview.substring(0, 36) + "...";

            // RTL readiness via Utilities.jsx (Law 3)
            var rtlInfo = inspectLayerRtlReadiness(lyr);

            // Dormant animators check for Typewriter layers
            var dormantOk = !isTW || _mogrtCheckDormantAnimators(lyr);
            if (!dormantOk) dormantAnimatorsOk = false;

            // Expression errors on text layer + paired box layer
            var lyrErrs = _mogrtScanLayerExprErrors(lyr, exprErrorDetails);
            var boxLayer = null;
            var baseId = getBaseId(lyr);
            if (baseId) boxLayer = findBoxLayerById(comp, baseId);
            if (boxLayer) {
                lyrErrs += _mogrtScanLayerExprErrors(boxLayer, exprErrorDetails);
            }
            totalExprErrors += lyrErrs;

            if (isTW && hasLiveCtrl && !liveVal) {
                liveTextIssues.push({ layerIndex: lyr.index, layerName: lyr.name });
            }
            if (!rtlInfo.rtlReady) {
                rtlIssues.push({ layerIndex: lyr.index, layerName: lyr.name });
            }

            var bounds = _mogrtReadLayerMarkerBounds(lyr);
            if (bounds.hasIn) {
                if (!hasSuggestedMarkers || sugInStart < 0 || bounds.inStart < sugInStart) sugInStart = bounds.inStart;
                if (bounds.inEnd > sugInEnd) sugInEnd = bounds.inEnd;
                hasSuggestedMarkers = true;
            }
            if (bounds.hasOut) {
                if (sugOutStart < 0 || bounds.outStart < sugOutStart) sugOutStart = bounds.outStart;
                if (bounds.outEnd > sugOutEnd) sugOutEnd = bounds.outEnd;
                hasSuggestedMarkers = true;
            }

            var controls = _mogrtBuildLayerControls(comp, lyr, egpNames);

            layers.push({
                index: lyr.index,
                name: lyr.name,
                displayName: preview ? preview : lyr.name,
                textPreview: preview,
                selected: !!lyr.selected,
                locked: !!lyr.locked,
                isTextoro: isTextoro,
                hasT: isTW,
                hasB: isBox || !!boxLayer,
                hasM: isMot,
                hasLiveTextCtrl: hasLiveCtrl,
                liveTextEnabled: liveVal,
                isArabic: rtlInfo.isArabic,
                rtlReady: rtlInfo.rtlReady,
                dormantAnimatorsReady: dormantOk,
                exprErrorCount: lyrErrs,
                markerBounds: bounds,
                controls: controls
            });
        }

        var existingRegions = _mogrtReadCompProtectedRegions(comp);
        var compDur = Number(comp.duration) || 10;
        var suggestedRegions = {
            hasMarkers: hasSuggestedMarkers,
            introStart: (sugInStart >= 0) ? Math.max(0, sugInStart) : 0,
            introEnd: (sugInEnd > 0) ? Math.min(compDur, sugInEnd) : 0,
            outroStart: (sugOutStart >= 0) ? Math.max(0, sugOutStart) : 0,
            outroEnd: (sugOutEnd > 0) ? Math.min(compDur, sugOutEnd) : 0
        };

        var engineJsOk = (!exprEngine || exprEngine === "javascript-1.0");
        var liveTextOk = (liveTextIssues.length === 0);
        var rtlOk = (rtlIssues.length === 0);
        var exprErrorsOk = (totalExprErrors === 0);

        return success("Comp inspected for MOGRT", {
            compName: comp.name,
            templateName: templateName,
            duration: compDur,
            fps: comp.frameRate,
            frameDuration: comp.frameDuration,
            width: comp.width,
            height: comp.height,
            expressionEngine: exprEngine || "javascript-1.0",
            egpCount: egpNames.length,
            egpNames: egpNames,
            existingRegions: existingRegions,
            suggestedRegions: suggestedRegions,
            layers: layers,
            preflight: {
                liveTextOk: liveTextOk,
                liveTextIssues: liveTextIssues,
                exprErrorsOk: exprErrorsOk,
                totalExprErrors: totalExprErrors,
                exprErrorDetails: exprErrorDetails,
                dormantAnimatorsOk: dormantAnimatorsOk,
                rtlOk: rtlOk,
                rtlIssues: rtlIssues,
                engineJsOk: engineJsOk,
                canAutoFix: (!liveTextOk || !rtlOk || !engineJsOk)
            }
        });
    } catch (e) {
        return error("MOGRT inspect error: " + e.toString());
    }
}

/**
 * 2. إصلاح جاهزية الـ MOGRT تلقائياً بضغطة واحدة (Live Text + Arabic RTL + JS Engine)
 */
function autoFixMogrtReadiness(argsJson) {
    try {
        var comp = getActiveComp();
        if (!comp) return error("No active composition");

        var args = safeJSONParse(argsJson, {}) || {};
        var filterIndices = (args && txIsArray(args.layerIndices) && args.layerIndices.length > 0) ? args.layerIndices : null;

        var fixedLive = 0;
        var fixedRtl = 0;
        var fixedEngine = false;
        var skippedLocked = 0;

        app.beginUndoGroup("TEXTORO: MOGRT Auto-Fix");
        try {
            // 1. Ensure modern JS expression engine for Premiere Pro MOGRT compatibility
            try {
                if (app.project && app.project.expressionEngine && app.project.expressionEngine !== "javascript-1.0") {
                    app.project.expressionEngine = "javascript-1.0";
                    if (app.project.expressionEngine === "javascript-1.0") fixedEngine = true;
                }
            } catch (_eEng) {}

            // 2. Fix layers
            for (var i = 1; i <= comp.numLayers; i++) {
                var lyr = comp.layer(i);
                if (!lyr || !_mogrtIsTextLayer(lyr)) continue;
                if (filterIndices && !_mogrtInArray(filterIndices, lyr.index)) continue;

                if (lyr.locked) {
                    skippedLocked++;
                    continue;
                }

                // 2a. Enable Live Text == 1 and sync stored TW_TEXT / comment text into Source Text safely
                var fx = null;
                try { fx = lyr.property("ADBE Effect Parade"); } catch (_eFx) {}
                if (fx) {
                    var liveEff = findEffectControl(fx, "Live Text");
                    if (liveEff) {
                        var lv = 1;
                        try { lv = liveEff.property(1).value; } catch (_eLV) {}
                        if (lv < 0.5) {
                            var stored = "";
                            try {
                                if (typeof getTextFromMarker === "function") {
                                    var mkProp = lyr.property("ADBE Marker");
                                    stored = getTextFromMarker(mkProp) || "";
                                }
                            } catch (_eMk) {}
                            if (!stored) stored = getOriginalText(lyr) || "";
                            if (stored) {
                                // Safely write real text to TextDocument while preserving expression
                                enforceTextDocumentProperties(lyr, { text: stored, applyTextColor: false });
                            }
                            liveEff.property(1).setValue(1);
                            fixedLive++;
                        }
                    }
                }

                // 2b. Fix Arabic RTL + Universal Type Engine via Law 3 single source of truth
                var rtlInfo = inspectLayerRtlReadiness(lyr);
                if (rtlInfo.isArabic && !rtlInfo.rtlReady) {
                    enforceTextDocumentProperties(lyr, {
                        direction: "rtl",
                        enforceJustification: true,
                        applyTextColor: false
                    });
                    fixedRtl++;
                }
            }
        } finally {
            app.endUndoGroup();
        }

        if (skippedLocked > 0 && fixedLive === 0 && fixedRtl === 0 && !fixedEngine) {
            return error("Selected text layer is locked");
        }

        return success("MOGRT readiness auto-fixed", {
            fixedLiveText: fixedLive,
            fixedRtl: fixedRtl,
            fixedEngine: fixedEngine,
            skippedLocked: skippedLocked
        });
    } catch (e) {
        return error("MOGRT auto-fix error: " + e.toString());
    }
}

/**
 * 3. تطبيق مناطق الحماية الزمنية (Responsive Design — Time) على الكومب النشط
 */
function applyMogrtProtectedRegions(argsJson) {
    try {
        var comp = getActiveComp();
        if (!comp) return error("No active composition");

        var args = safeJSONParse(argsJson, {}) || {};
        app.beginUndoGroup("TEXTORO: MOGRT Protected Regions");
        var applied = false;
        try {
            applied = _mogrtApplyProtectedRegionsInternal(comp, args);
        } finally {
            app.endUndoGroup();
        }

        var current = _mogrtReadCompProtectedRegions(comp);
        return success(args.enabled ? "Protected regions applied" : "Protected regions cleared", {
            applied: applied,
            regions: current
        });
    } catch (e) {
        return error("Protected regions error: " + e.toString());
    }
}

/**
 * 4. حقن الخصائص المختارة في Essential Graphics بالترتيب الصحيح (Reverse Order)
 */
function pushToEssentialGraphics(argsJson) {
    try {
        var comp = getActiveComp();
        if (!comp) return error("No active composition");

        var args = safeJSONParse(argsJson, {}) || {};
        var controls = (args && txIsArray(args.controls)) ? args.controls : [];
        if (controls.length === 0) return error("Select at least one property to expose");

        var templateName = txTrim(String(args.templateName || comp.name || "TEXTORO_Template"));

        app.beginUndoGroup("TEXTORO: Push to Essential Graphics");
        var injectRes = { addedCount: 0, skippedCount: 0 };
        var regionsApplied = false;
        try {
            try { comp.motionGraphicsTemplateName = templateName; } catch (_eTN) {}
            if (args.protectedRegions && args.protectedRegions.enabled) {
                regionsApplied = _mogrtApplyProtectedRegionsInternal(comp, args.protectedRegions);
            }
            injectRes = _mogrtInjectControlsReverse(comp, controls);
        } finally {
            app.endUndoGroup();
        }

        if (args.openPanel !== false) {
            try { comp.openInEssentialGraphics(); } catch (_eOp) {}
        }

        var egpNames = _mogrtReadCompEgpNames(comp);
        return success("Pushed " + injectRes.addedCount + " control(s) to Essential Graphics", {
            templateName: templateName,
            addedCount: injectRes.addedCount,
            skippedCount: injectRes.skippedCount,
            regionsApplied: regionsApplied,
            egpCount: egpNames.length,
            egpNames: egpNames
        });
    } catch (e) {
        return error("Push to EGP error: " + e.toString());
    }
}

/**
 * 5. تصدير .MOGRT نظيف عبر Clean Clone Export (لا يترك أي بقايا في الكومب الأصلي)
 */
function exportCleanMogrt(argsJson) {
    try {
        var comp = getActiveComp();
        if (!comp) return error("No active composition");

        var args = safeJSONParse(argsJson, {}) || {};
        var controls = (args && txIsArray(args.controls)) ? args.controls : [];
        if (controls.length === 0) return error("Select at least one property before exporting MOGRT");

        var templateName = txTrim(String(args.templateName || comp.name || "TEXTORO_Template"));
        var safeBase = _mogrtSanitizeFilename(templateName);
        var useCleanClone = (args.cleanClone !== false);

        // 1. Resolve output path BEFORE duplicating anything
        var destFile = null;
        if (args.outputPath && String(args.outputPath).length > 0) {
            var rawOut = String(args.outputPath);
            if (!/\.mogrt$/i.test(rawOut)) rawOut = rawOut + ".mogrt";
            destFile = new File(rawOut);
        } else {
            var defaultFolder = Folder.desktop;
            try {
                var docs = new Folder(Folder.myDocuments.fsName + "/TEXTORO/MOGRTs");
                if (!docs.exists) docs.create();
                if (docs.exists) defaultFolder = docs;
            } catch (_eDf) {}
            var suggested = new File(defaultFolder.fsName + "/" + safeBase + ".mogrt");
            destFile = suggested.saveDlg("Export TEXTORO Motion Graphics Template", "Motion Graphics Template:*.mogrt");
            if (!destFile) {
                return JSON.stringify({ success: false, cancelled: true, error: "Export cancelled" });
            }
            if (!/\.mogrt$/i.test(destFile.fsName)) {
                destFile = new File(destFile.fsName + ".mogrt");
            }
        }

        // Ensure parent folder exists
        try {
            if (destFile.parent && !destFile.parent.exists) destFile.parent.create();
        } catch (_ePf) {}

        var destFsName = destFile.fsName;
        var exportComp = comp;
        var cloneComp = null;
        var tmpExportDir = null;
        var injectRes = { addedCount: 0, skippedCount: 0 };
        var regionsApplied = false;
        var exportedOk = false;
        var rawExportRet = false;
        var cloneEgpNames = [];

        app.beginUndoGroup("TEXTORO: Export MOGRT");
        try {
            if (useCleanClone) {
                cloneComp = comp.duplicate();
                cloneComp.name = templateName;
                exportComp = cloneComp;
            }

            try { exportComp.motionGraphicsTemplateName = templateName; } catch (_eTN2) {}

            if (args.protectedRegions && args.protectedRegions.enabled) {
                regionsApplied = _mogrtApplyProtectedRegionsInternal(exportComp, args.protectedRegions);
            }

            injectRes = _mogrtInjectControlsReverse(exportComp, controls);
            cloneEgpNames = _mogrtReadCompEgpNames(exportComp);

            if (typeof exportComp.exportAsMotionGraphicsTemplate !== "function") {
                return error("This version of After Effects does not support exportAsMotionGraphicsTemplate");
            }

            // VERIFIED AE 25.3.2 API BEHAVIOR:
            // exportAsMotionGraphicsTemplate(overwrite, folderPath) takes a DIRECTORY path
            // and writes "<motionGraphicsTemplateName>.mogrt" inside that folder.
            // Opening the target comp in Essential Graphics ensures AE binds the right EGP context.
            try {
                if (typeof exportComp.openInEssentialGraphics === "function") {
                    exportComp.openInEssentialGraphics();
                }
            } catch (_eOpenEgp) {}

            tmpExportDir = new Folder(Folder.temp.fsName + "/tx_mogrt_" + (new Date()).getTime());
            if (!tmpExportDir.exists) tmpExportDir.create();

            rawExportRet = false;
            try {
                rawExportRet = !!exportComp.exportAsMotionGraphicsTemplate(true, tmpExportDir.fsName);
            } catch (_eExpCall) {
                rawExportRet = false;
            }

            // Check produced .mogrt regardless of rawExportRet (handles AE 24+ false-negative return quirk)
            var produced = tmpExportDir.getFiles("*.mogrt");
            var srcMogrt = null;
            if (produced && produced.length > 0) {
                for (var pi = 0; pi < produced.length; pi++) {
                    if (produced[pi] instanceof File && produced[pi].length > 0) {
                        srcMogrt = produced[pi];
                        break;
                    }
                }
            }
            if (srcMogrt) {
                if (destFile.exists) {
                    try { destFile.remove(); } catch (_eRmOld) {}
                }
                exportedOk = !!srcMogrt.copy(destFsName);
            } else {
                exportedOk = false;
            }
        } finally {
            if (cloneComp) {
                try { cloneComp.remove(); } catch (_eRmClone) {}
            }
            if (tmpExportDir && tmpExportDir.exists) {
                try {
                    var leftovers = tmpExportDir.getFiles();
                    for (var li = 0; li < leftovers.length; li++) {
                        try { leftovers[li].remove(); } catch (_eRmL) {}
                    }
                    tmpExportDir.remove();
                } catch (_eRmDir) {}
            }
            app.endUndoGroup();
        }

        var verifyFile = new File(destFsName);
        var fileExists = verifyFile.exists;
        var fileSize = fileExists ? (verifyFile.length || 0) : 0;

        if (!exportedOk || !fileExists || fileSize <= 0) {
            return JSON.stringify({
                success: false,
                error: "MOGRT file was not written. Ensure your After Effects project is saved before exporting.",
                data: {
                    path: destFsName,
                    apiReturned: rawExportRet,
                    cleanClone: useCleanClone,
                    addedCount: injectRes.addedCount,
                    regionsApplied: regionsApplied,
                    egpCount: cloneEgpNames.length,
                    egpNames: cloneEgpNames
                }
            });
        }

        return success("Exported MOGRT: " + verifyFile.name, {
            path: destFsName,
            fileName: verifyFile.name,
            fileSize: fileSize,
            templateName: templateName,
            cleanClone: useCleanClone,
            addedCount: injectRes.addedCount,
            skippedCount: injectRes.skippedCount,
            regionsApplied: regionsApplied,
            egpCount: cloneEgpNames.length,
            egpNames: cloneEgpNames
        });
    } catch (e) {
        return error("MOGRT export error: " + e.toString());
    }
}

/**
 * 6. فتح لوحة Essential Graphics الأصلية في After Effects للكومب النشط
 */
function openEssentialGraphics(argsJson) {
    try {
        var comp = getActiveComp();
        if (!comp) return error("No active composition");
        if (typeof comp.openInEssentialGraphics === "function") {
            comp.openInEssentialGraphics();
            return success("Opened Essential Graphics panel");
        }
        return error("openInEssentialGraphics is not available in this AE version");
    } catch (e) {
        return error("Open EGP error: " + e.toString());
    }
}

_debugLog("[TEXTORO] MogrtManager module loaded successfully!");
