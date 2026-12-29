/**
 * TEXTORO - MOGRT Builder Manager Module (Essential Graphics Studio v2.0)
 * بناء وفحص وتصدير قوالب Motion Graphics Templates (.mogrt) بمعايير الإنتاج النهائي
 * v2.0.0 - Verified against After Effects 25.3.2x2
 *
 * Dependencies: Config.jsx, Utilities.jsx, TypewriterManager.jsx, BoxManager.jsx, MotionManager.jsx
 *
 * Verified AE 25.3.2 APIs used:
 * - comp.motionGraphicsTemplateName
 * - comp.motionGraphicsTemplateControllerCount
 * - comp.getMotionGraphicsTemplateControllerName(idx)   (1-indexed)
 * - comp.setMotionGraphicsControllerName(idx, name)     (no "Template" in setter)
 * - comp.openInEssentialGraphics()
 * - comp.exportAsMotionGraphicsTemplate(overwrite, folderPath)
 * - prop.canAddToMotionGraphicsTemplate(comp)
 * - prop.addToMotionGraphicsTemplateAs(comp, label)     (prepends at index 1 -> inject in reverse order)
 * - ADBE Dropdown Control: setPropertyParameters(items) FIRST, then parentProperty.name
 * - comp.markerProperty + MarkerValue.protectedRegion = true (Intro anchored at 0, Outro at comp.duration)
 */

_debugLog("[TEXTORO] Loading MogrtManager module v2.0...");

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
    { name: "Tracking", label: "Tracking", egp: "Letter Spacing", bundle: "pro" },
    { name: "Line Spacing", label: "Line Space", egp: "Line Spacing", bundle: "pro" },
    { name: "TW Auto", label: "Auto Typing", egp: "Auto Typing", bundle: "pro" },
    { name: "TW Progress", label: "Type Progress", egp: "Type Progress", bundle: "pro" },
    { name: "Show Cursor", label: "Show Cursor", egp: "Show Cursor", bundle: "standard" },
    { name: "Cursor Color", label: "Cursor Color", egp: "Cursor Color", bundle: "standard" },
    { name: "Cursor Type", label: "Cursor Style", egp: "Cursor Style", bundle: "pro" },
    { name: "Cursor Before Text", label: "Cursor Front", egp: "Cursor Before Text", bundle: "pro" },
    { name: "Cursor Spacing", label: "Cursor Space", egp: "Cursor Spacing", bundle: "pro" },
    { name: "Blink Speed", label: "Blink Speed", egp: "Blink Speed", bundle: "pro" },
    { name: "Blink In Hold", label: "Hold Blink", egp: "Cursor Blink In Hold", bundle: "pro" },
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
    { name: "Corner Full Round", label: "Full Pill", egp: "Box Full Round", bundle: "standard" },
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
    { name: "Pos To X", label: "Pos To X", egp: "Motion Pos To X", bundle: "pro" },
    { name: "Pos To Y", label: "Pos To Y", egp: "Motion Pos To Y", bundle: "pro" },
    { name: "Animate Scale", label: "Anim Scale", egp: "Animate Scale", bundle: "pro" },
    { name: "Scale From", label: "Scale From", egp: "Motion Scale From", bundle: "pro" },
    { name: "Scale To", label: "Scale To", egp: "Motion Scale To", bundle: "pro" },
    { name: "Animate Rotation", label: "Anim Rot", egp: "Animate Rotation", bundle: "pro" },
    { name: "Rot From", label: "Rot From", egp: "Motion Rotation From", bundle: "pro" },
    { name: "Rot To", label: "Rot To", egp: "Motion Rotation To", bundle: "pro" },
    { name: "Animate Opacity", label: "Anim Opacity", egp: "Animate Opacity", bundle: "pro" },
    { name: "Opacity From", label: "Opacity From", egp: "Motion Opacity From", bundle: "pro" },
    { name: "Opacity To", label: "Opacity To", egp: "Motion Opacity To", bundle: "pro" },
    { name: "Motion Easing Type", label: "Motion Ease", egp: "Motion Easing", bundle: "pro" },
    { name: "Motion Easing Strength", label: "Ease Power", egp: "Motion Ease Power", bundle: "pro" },
    { name: "Spring Stiffness", label: "Stiffness", egp: "Spring Stiffness", bundle: "pro" },
    { name: "Spring Damping", label: "Damping", egp: "Spring Damping", bundle: "pro" },
    { name: "Spring Mass", label: "Spring Mass", egp: "Spring Mass", bundle: "pro" },
    { name: "Spring Velocity Boost", label: "Vel Boost", egp: "Spring Velocity Boost", bundle: "pro" }
];

var MOGRT_TRANSFORM_PROPS = [
    { matchName: "ADBE Position", id: "tf:Position", label: "Layer Pos", egp: "Position", bundle: "standard" },
    { matchName: "ADBE Scale", id: "tf:Scale", label: "Layer Scale", egp: "Scale", bundle: "standard" },
    { matchName: "ADBE Rotate Z", id: "tf:Rotation", label: "Layer Rot", egp: "Rotation", bundle: "pro" },
    { matchName: "ADBE Opacity", id: "tf:Opacity", label: "Layer Opacity", egp: "Layer Opacity", bundle: "pro" }
];

// Human-readable Premiere Pro Dropdown specifications for numeric enum sliders
// Dropdown indices in AE are 1-based; offset converts (DropdownVal - offset = SliderVal)
var MOGRT_DROPDOWN_SPECS = {
    "Stroke Align": {
        menuName: "Stroke Align Menu",
        offset: 1,
        items: ["Center", "Inside", "Outside"]
    },
    "Cursor Type": {
        menuName: "Cursor Style Menu",
        offset: 1,
        skipIfNegative: true,
        items: ["| Bar", "_ Underscore", "\u2588 Block", "\u258C Half Block", "\u258E Thin Block", "\u25CF Circle", "\u25C6 Diamond"]
    },
    "Easing Type": {
        menuName: "Type Easing Menu",
        offset: 1,
        items: ["Linear", "Ease Out", "Ease In", "Ease In-Out"]
    },
    "Motion Easing Type": {
        menuName: "Motion Easing Menu",
        offset: 1,
        items: ["Linear", "Ease Out", "Ease In", "Ease In-Out", "Bounce", "Elastic", "Spring", "Elastic Physics"]
    }
};

// Plain-layer style chain expression (ES3-safe, dual engine JS/ExtendScript, preserves RTL & font family)
var MOGRT_PLAIN_STYLE_EXPR =
    'var fs = 0; try { fs = effect("Font Size")(1).value; } catch(e) { fs = 0; } ' +
    'var hasTr = false, tr = 0; try { tr = effect("Tracking")(1).value; hasTr = true; } catch(e) { hasTr = false; } ' +
    'var ld = 0; try { ld = effect("Line Spacing")(1).value; } catch(e) { ld = 0; } ' +
    'if ((fs > 0 || hasTr || ld > 0) && typeof style !== "undefined" && style && typeof style.setText === "function") { ' +
    'var s = style; ' +
    'if (fs > 0 && typeof s.setFontSize === "function") s = s.setFontSize(Math.max(1, fs)); ' +
    'if (hasTr && typeof s.setTracking === "function") s = s.setTracking(tr); ' +
    'if (ld > 0 && typeof s.setLeading === "function") { if (typeof s.setAutoLeading === "function") s = s.setAutoLeading(false); s = s.setLeading(Math.max(1, ld)); } ' +
    's.setText(value); } else { value; }';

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
    s = s.replace(/\.+$/, "");
    s = txTrim(s);
    if (s.length > 80) s = txTrim(s.substring(0, 80)).replace(/\.+$/, "");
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

function _mogrtEstimateSpringSettle(fx) {
    if (!fx) return 0;
    try {
        var eTypeEff = findEffectControl(fx, "Motion Easing Type");
        if (!eTypeEff) return 0;
        var eType = Math.round(Number(eTypeEff.property(1).value) || 0);
        if (eType !== 6 && eType !== 7) return 0;

        var strEff = findEffectControl(fx, "Motion Easing Strength");
        var str = strEff ? (Number(strEff.property(1).value) / 100) : 1.0;
        if (!isFinite(str)) str = 1.0;
        if (str <= 0) return 0; // Linear fallback follows markers/sliders directly

        var kEff = findEffectControl(fx, "Spring Stiffness");
        var cEff = findEffectControl(fx, "Spring Damping");
        var mEff = findEffectControl(fx, "Spring Mass");
        var vEff = findEffectControl(fx, "Spring Velocity Boost");
        var k = Math.max(0.01, kEff ? Number(kEff.property(1).value) : 180);
        var c = Math.max(0, cEff ? Number(cEff.property(1).value) : 18);
        var m = Math.max(0.001, mEff ? Number(mEff.property(1).value) : 1);
        var v0 = vEff ? (Number(vEff.property(1).value) / 100) : 0;
        if (eType === 7) { k *= 1.5; c *= 0.6; }
        if (str !== 1) { k *= str * str; c *= str; v0 *= str; }

        if (c <= 0.001) return 2.5; // Undamped oscillation: cap practical intro window
        var LN_EPS = 4.605170186; // 1% visual settling envelope for Responsive Design — Time
        var omega0 = Math.sqrt(k / m);
        var alpha = c / (2 * m);
        var zeta = alpha / omega0;
        var tSettle = 0;
        if (Math.abs(zeta - 1.0) < 1e-3) {
            var A = Math.abs(omega0 - v0);
            tSettle = (LN_EPS + Math.log(1 + Math.max(1, (A / omega0) * LN_EPS))) / Math.max(0.1, omega0);
        } else if (zeta < 1.0) {
            var wd = omega0 * Math.sqrt(1 - zeta * zeta);
            var amp = Math.sqrt(1 + ((alpha - v0) / wd) * ((alpha - v0) / wd));
            tSettle = (LN_EPS + Math.log(Math.max(1, amp))) / Math.max(0.1, alpha);
        } else {
            var wh = omega0 * Math.sqrt(zeta * zeta - 1);
            var rSlow = (omega0 * omega0) / (alpha + wh);
            var c1 = Math.abs((wh + alpha - v0) / (2 * wh));
            tSettle = (LN_EPS + Math.log(Math.max(1, c1))) / Math.max(0.1, rSlow);
        }
        return Math.max(0, Math.min(4.0, tSettle));
    } catch (_eSp) {
        return 0;
    }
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

function _mogrtReadLayerMarkerBounds(layer, compDur) {
    var res = {
        hasIn: false, hasInStart: false, hasInEnd: false, inStart: 0, inEnd: 0,
        hasOut: false, hasOutStart: false, hasOutEnd: false, outStart: 0, outEnd: 0,
        hasMInStart: false, mInStart: 0, mInEnd: 0,
        markersOutOfBounds: false
    };
    if (!layer) return res;
    try {
        var mk = layer.property("ADBE Marker");
        if (mk && mk.numKeys >= 1) {
            for (var i = 1; i <= mk.numKeys; i++) {
                var c = "";
                var t = 0;
                try {
                    c = String(mk.keyValue(i).comment || "");
                    t = mk.keyTime(i);
                } catch (_eM) { continue; }
                if (c.indexOf("TW_TEXT:") === 0 || c.indexOf("CURSOR_CHAR:") === 0) continue;
                if (t < -0.001 || (compDur > 0 && t > compDur + 0.001)) {
                    res.markersOutOfBounds = true;
                }
                if (c === "IN_START" || c === "M_IN_START") {
                    if (!res.hasInStart || t < res.inStart) res.inStart = t;
                    res.hasInStart = true;
                    res.hasIn = true;
                    if (c === "M_IN_START") { res.mInStart = t; res.hasMInStart = true; }
                } else if (c === "IN_END" || c === "M_IN_END") {
                    if (!res.hasInEnd || t > res.inEnd) res.inEnd = t;
                    res.hasInEnd = true;
                    res.hasIn = true;
                    if (c === "M_IN_END") res.mInEnd = t;
                } else if (c === "OUT_START" || c === "M_OUT_START") {
                    if (!res.hasOutStart || t < res.outStart) res.outStart = t;
                    res.hasOutStart = true;
                    res.hasOut = true;
                } else if (c === "OUT_END" || c === "M_OUT_END") {
                    if (!res.hasOutEnd || t > res.outEnd) res.outEnd = t;
                    res.hasOutEnd = true;
                    res.hasOut = true;
                }
            }
        }
        // Also incorporate manual Motion timing sliders (Motion Sync Mode == 0)
        try {
            var fxM = layer.property("ADBE Effect Parade");
            if (fxM && findEffectControl(fxM, "Motion In Start")) {
                var smCtrl = findEffectControl(fxM, "Motion Sync Mode");
                var smVal = smCtrl ? Math.round(Number(smCtrl.property(1).value) || 0) : 0;
                if (smVal === 0) {
                    var inPtM = (layer.inPoint !== undefined) ? layer.inPoint : 0;
                    var mIS = findEffectControl(fxM, "Motion In Start").property(1).value;
                    var mIE = findEffectControl(fxM, "Motion In End") ? findEffectControl(fxM, "Motion In End").property(1).value : mIS;
                    var absMIS = inPtM + mIS;
                    var absMIE = inPtM + mIE;
                    if (!res.hasInStart || absMIS < res.inStart) { res.inStart = absMIS; res.hasInStart = true; }
                    if (!res.hasInEnd || absMIE > res.inEnd) { res.inEnd = absMIE; res.hasInEnd = true; }
                    if (!res.hasMInStart) { res.mInStart = absMIS; res.hasMInStart = true; }
                    res.mInEnd = absMIE;
                    res.hasIn = true;
                    var mOSCtrl = findEffectControl(fxM, "Motion Out Start");
                    var mOECtrl = findEffectControl(fxM, "Motion Out End");
                    var mOS = mOSCtrl ? mOSCtrl.property(1).value : -1;
                    var mOE = mOECtrl ? mOECtrl.property(1).value : -1;
                    if (mOS >= 0 && mOE >= mOS) {
                        var absMOS = inPtM + mOS;
                        var absMOE = inPtM + mOE;
                        if (!res.hasOutStart || absMOS < res.outStart) { res.outStart = absMOS; res.hasOutStart = true; }
                        if (!res.hasOutEnd || absMOE > res.outEnd) { res.outEnd = absMOE; res.hasOutEnd = true; }
                        res.hasOut = true;
                    }
                }
            }
        } catch (_eManM) {}

        if (res.hasIn && !res.hasInStart && res.hasInEnd) res.inStart = layer.inPoint;
        if (res.hasIn && !res.hasInEnd && res.hasInStart) res.inEnd = res.inStart;
        if (res.hasIn && res.inEnd < res.inStart) res.inEnd = res.inStart;
        if (res.hasOut && !res.hasOutStart && res.hasOutEnd) res.outStart = res.outEnd;
        if (res.hasOut && !res.hasOutEnd && res.hasOutStart) res.outEnd = res.outStart;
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
        var compDurRef = Number(comp.duration) || 0;
        for (var r = 0; r < regions.length; r++) {
            var reg = regions[r];
            var lc = reg.comment.toLowerCase();
            var isTailOutro = (lc.indexOf("outro") !== -1) ||
                (lc.indexOf("intro") === -1 && compDurRef > 0.2 && reg.start > 0.05 && Math.abs(reg.end - compDurRef) <= 0.1);
            if (!out.hasOutro && isTailOutro) {
                out.hasOutro = true;
                out.outroStart = reg.start;
                out.outroEnd = reg.end;
            } else if (!out.hasIntro && (lc.indexOf("intro") !== -1 || r === 0)) {
                out.hasIntro = true;
                out.introStart = reg.start;
                out.introEnd = reg.end;
            } else if (!out.hasOutro) {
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

function _mogrtBuildLayerControls(comp, textLayer, egpNames, fxMapIn) {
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

    // 2. Effect Controls discovered live on the layer (+ auto-provisionable typography controls)
    var fx = null;
    try { fx = textLayer.property("ADBE Effect Parade"); } catch (_eFx) {}
    var fxMap = fxMapIn || (fx ? getEffectControlMap(fx) : {});

    // Auto-provisionable typography controls for plain or TEXTORO-owned text layers
    // Skip fontSize/tracking/leading auto-provisioning if a non-TW layer has a custom user Source Text expression
    var isCustomNonTwExpr = false;
    if (textProp) {
        try {
            var existingStExpr = String(textProp.expression || "");
            var hasTwOnLayer = !!fxMap["TW Auto"];
            if (!hasTwOnLayer && existingStExpr.length > 0 &&
                existingStExpr.indexOf("TEXTORO") === -1 &&
                existingStExpr.indexOf('"Font Size"') === -1 &&
                existingStExpr.indexOf('"Line Spacing"') === -1) {
                isCustomNonTwExpr = true;
            }
        } catch (_eCExpr) {}
    }

    var autoTypoSpecs = [
        { name: "Font Size", kind: "fontSize", label: "Font Size", egp: "Font Size", bundle: "essential" },
        { name: "Text Color", kind: "textColor", label: "Text Color", egp: "Text Color", bundle: "essential" },
        { name: "Tracking", kind: "tracking", label: "Tracking", egp: "Letter Spacing", bundle: "pro" },
        { name: "Line Spacing", kind: "leading", label: "Line Space", egp: "Line Spacing", bundle: "pro" }
    ];
    if (textProp) {
        for (var ai = 0; ai < autoTypoSpecs.length; ai++) {
            var aSpec = autoTypoSpecs[ai];
            if (isCustomNonTwExpr && aSpec.kind !== "textColor") continue;
            if (!fxMap[aSpec.name]) {
                controls.push({
                    id: "fx:" + aSpec.name,
                    layerIndex: textLayer.index,
                    group: "text",
                    kind: aSpec.kind,
                    effectName: aSpec.name,
                    label: aSpec.label,
                    defaultEgpLabel: aSpec.egp,
                    bundle: aSpec.bundle,
                    alreadyInEgp: _mogrtInArray(egpNames, aSpec.egp) || _mogrtInArray(egpNames, aSpec.name)
                });
            }
        }
    }

    function collectEffects(catalog, groupKey) {
        if (!fx) return;
        for (var i = 0; i < catalog.length; i++) {
            var spec = catalog[i];
            var eff = fxMap[spec.name] || null;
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
                isDropdownEligible: !!MOGRT_DROPDOWN_SPECS[spec.name],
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

function _mogrtEnsureTypographyExpression(layer, fx) {
    try {
        var tp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        if (!tp || !tp.canSetExpression) return;
        var curExpr = String(tp.expression || "");
        if (!curExpr) {
            tp.expression = MOGRT_PLAIN_STYLE_EXPR;
        } else if (curExpr.indexOf('"Line Spacing"') === -1 && findEffectControl(fx, "TW Auto") && typeof buildSourceTextExpr === "function") {
            tp.expression = buildSourceTextExpr();
        }
    } catch (_eET) {}
}

function _mogrtEnsureDropdownProxy(layer, fx, effName, sliderProp) {
    var spec = MOGRT_DROPDOWN_SPECS[effName];
    if (!spec || !fx || !sliderProp) return sliderProp;
    try {
        var curVal = Math.round(Number(sliderProp.value) || 0);
        if (spec.skipIfNegative && curVal < 0) return sliderProp;

        var existing = findEffectControl(fx, spec.menuName);
        if (existing) {
            return existing.property(1);
        }

        // VERIFIED AE 25.3.2 API ORDER:
        // 1. Add ADBE Dropdown Control
        // 2. Call setPropertyParameters(items) FIRST (returns refreshed menu property!)
        // 3. Rename newMenu.parentProperty.name AFTER setPropertyParameters
        // 4. Set value & wire underlying slider expression to the dropdown
        var dd = fx.addProperty("ADBE Dropdown Control");
        var newMenu = dd.property(1).setPropertyParameters(spec.items);
        var ddGroup = newMenu.parentProperty;
        ddGroup.name = spec.menuName;
        var freshMenu = ddGroup.property(1);

        var ddIdx = curVal + spec.offset;
        if (ddIdx < 1) ddIdx = 1;
        if (ddIdx > spec.items.length) ddIdx = spec.items.length;
        freshMenu.setValue(ddIdx);

        // Re-fetch slider property safely after effect parade mutation
        var freshSliderEff = findEffectControl(fx, effName);
        if (freshSliderEff && freshSliderEff.property(1) && freshSliderEff.property(1).canSetExpression) {
            var offsetCode = (spec.offset > 0) ? (" - " + spec.offset) : ((spec.offset < 0) ? (" + " + (-spec.offset)) : "");
            freshSliderEff.property(1).expression = 'effect("' + spec.menuName + '")(1).value' + offsetCode + ';';
        }

        return freshMenu;
    } catch (_eDD) {
        return sliderProp;
    }
}

function _mogrtProvisionControlOnComp(comp, item, useDropdowns) {
    if (!comp || !item) return;
    var idx = parseInt(item.layerIndex, 10);
    if (isNaN(idx) || idx < 1 || idx > comp.numLayers) return;
    var layer = null;
    try { layer = comp.layer(idx); } catch (_eL) { return; }
    if (!layer) return;

    var wasLocked = false;
    try {
        wasLocked = !!layer.locked;
        if (wasLocked) layer.locked = false;
    } catch (_eULP) {}

    try {
        if (item.kind === "textColor") {
            try {
                var fxTC = layer.property("ADBE Effect Parade");
                if (!findEffectControl(fxTC, "Text Color")) {
                    var animsTC = layer.property("ADBE Text Properties").property("ADBE Text Animators");
                    if (typeof syncTextColorAnimator === "function") {
                        syncTextColorAnimator(layer, animsTC, fxTC, null);
                    } else {
                        addColor(fxTC, "Text Color", [1, 1, 1]);
                    }
                }
            } catch (_eTCProv) {}
            return;
        }

        if (item.kind === "fontSize" || item.kind === "tracking" || item.kind === "leading") {
            try {
                var fxTyp = layer.property("ADBE Effect Parade");
                var tpTyp = layer.property("ADBE Text Properties").property("ADBE Text Document");
                var effName = (item.kind === "fontSize") ? "Font Size" : ((item.kind === "tracking") ? "Tracking" : "Line Spacing");
                var existingTypEff = findEffectControl(fxTyp, effName);
                if (!existingTypEff) {
                    var initVal = 0;
                    try {
                        var docTyp = (typeof readPreExpressionTextDoc === "function")
                            ? readPreExpressionTextDoc(tpTyp, comp.time)
                            : tpTyp.valueAtTime(comp.time, true);
                        if (item.kind === "fontSize") initVal = (docTyp && docTyp.fontSize > 0) ? Math.round(docTyp.fontSize) : 60;
                        else if (item.kind === "tracking") initVal = (docTyp && !isNaN(docTyp.tracking)) ? Math.round(docTyp.tracking) : 0;
                        else if (item.kind === "leading") initVal = (docTyp && !docTyp.autoLeading && docTyp.leading > 0) ? Math.round(docTyp.leading) : 0;
                    } catch (_eRT) { initVal = (item.kind === "fontSize") ? 60 : 0; }
                    addSlider(fxTyp, effName, initVal);
                } else if (item.kind === "fontSize") {
                    try {
                        var fsPropP = existingTypEff.property(1);
                        if (fsPropP && !fsPropP.isTimeVarying && !fsPropP.expressionEnabled && Number(fsPropP.value) <= 0) {
                            var docFsP = (typeof readPreExpressionTextDoc === "function")
                                ? readPreExpressionTextDoc(tpTyp, comp.time)
                                : tpTyp.valueAtTime(comp.time, true);
                            fsPropP.setValue((docFsP && docFsP.fontSize > 0) ? Math.round(docFsP.fontSize) : 60);
                        }
                    } catch (_eFsInitP) {}
                }
                _mogrtEnsureTypographyExpression(layer, layer.property("ADBE Effect Parade"));
            } catch (_eTypProv) {}
            return;
        }

        if (item.kind === "effect") {
            var eName = String(item.effectName || "");
            if (eName === "Font Size") {
                try {
                    var fxFsE = layer.property("ADBE Effect Parade");
                    var effFsE = findEffectControl(fxFsE, "Font Size");
                    var fsPropE = effFsE ? effFsE.property(1) : null;
                    if (fsPropE && !fsPropE.isTimeVarying && !fsPropE.expressionEnabled && Number(fsPropE.value) <= 0) {
                        var tpFsE = layer.property("ADBE Text Properties").property("ADBE Text Document");
                        var docFsE = (typeof readPreExpressionTextDoc === "function")
                            ? readPreExpressionTextDoc(tpFsE, comp.time)
                            : tpFsE.valueAtTime(comp.time, true);
                        fsPropE.setValue((docFsE && docFsE.fontSize > 0) ? Math.round(docFsE.fontSize) : 60);
                    }
                } catch (_eFsInitE) {}
            }
            if (useDropdowns && MOGRT_DROPDOWN_SPECS[eName]) {
                try {
                    var fxDD = layer.property("ADBE Effect Parade");
                    var effDD = findEffectControl(fxDD, eName);
                    if (effDD && effDD.property(1)) {
                        _mogrtEnsureDropdownProxy(layer, fxDD, eName, effDD.property(1));
                    }
                } catch (_eDDP) {}
            }
        }
    } finally {
        if (wasLocked) {
            try { layer.locked = true; } catch (_eRLP) {}
        }
    }
}

function _mogrtResolvePropertyOnComp(comp, item, useDropdowns) {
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
    if (item.kind === "textColor") {
        try {
            var effTC = findEffectControl(layer.property("ADBE Effect Parade"), "Text Color");
            return effTC ? effTC.property(1) : null;
        } catch (_eTC) { return null; }
    }
    if (item.kind === "fontSize" || item.kind === "tracking" || item.kind === "leading") {
        try {
            var effName = (item.kind === "fontSize") ? "Font Size" : ((item.kind === "tracking") ? "Tracking" : "Line Spacing");
            var effTyp = findEffectControl(layer.property("ADBE Effect Parade"), effName);
            return effTyp ? effTyp.property(1) : null;
        } catch (_eTyp) { return null; }
    }
    if (item.kind === "effect") {
        try {
            var fx = layer.property("ADBE Effect Parade");
            var eName = String(item.effectName || "");
            if (useDropdowns && MOGRT_DROPDOWN_SPECS[eName]) {
                var ddSpec = MOGRT_DROPDOWN_SPECS[eName];
                var ddEff = findEffectControl(fx, ddSpec.menuName);
                if (ddEff && ddEff.property(1)) return ddEff.property(1);
            }
            var eff = findEffectControl(fx, eName);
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

/**
 * إنشاء نسخة تصدير نظيفة تماماً (0 متحكمات EGP قديمة مضمونة 100%)
 * - إذا كان الكومب الأصلي يحتوي 0 متحكمات EGP: يستخدم comp.duplicate() (سريع ومثالي).
 * - إذا كان الكومب الأصلي يحتوي متحكمات EGP قديمة: ينشئ Comp جديداً نظيفاً وينسخ كل الطبقات
 *   (مع فك القفل المؤقت للطبقات المقفلة كطبقة الصندوق Box ثم إعادة القفل) واستعادة كاملة لروابط Parenting و"Target Text"!
 */
function _mogrtCreateCleanCloneComp(comp, templateName) {
    var safeName = _mogrtSanitizeFilename(templateName || (comp ? comp.name : "TEXTORO_Template"));
    var existingCount = 0;
    try { existingCount = comp.motionGraphicsTemplateControllerCount || 0; } catch (_eC) {}

    if (existingCount === 0) {
        var fastClone = comp.duplicate();
        fastClone.name = safeName;
        return { comp: fastClone, mode: "duplicate" };
    }

    // Record exact parenting, static local transforms, locked state, Track Mattes & ALL Layer-Index effect refs before copyToComp
    var parentMap = [];
    var staticLocalTfMap = [];
    var lockedMap = [];
    var targetTextMap = [];
    var layerRefMap = [];
    var trackMatteMap = [];
    var i;
    for (i = 1; i <= comp.numLayers; i++) {
        var origLyr = comp.layer(i);
        lockedMap[i] = !!origLyr.locked;

        var pIdx = 0;
        try { if (origLyr.parent) pIdx = origLyr.parent.index; } catch (_eP) { pIdx = 0; }
        parentMap[i] = pIdx;

        // Capture exact static raw local transforms for parented layers so parenting restoration is 0.000px exact
        // even when parent has Scale=[0,0], Motion expressions, or 3D orientation at comp.time.
        var localTf = null;
        if (pIdx > 0) {
            try {
                var oTf = origLyr.property("ADBE Transform Group");
                if (oTf) {
                    localTf = {};
                    var tfNames = ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate Z", "ADBE Orientation", "ADBE Rotate X", "ADBE Rotate Y"];
                    for (var tni = 0; tni < tfNames.length; tni++) {
                        var tName = tfNames[tni];
                        try {
                            var tpOrig = oTf.property(tName);
                            if (tpOrig && tName === "ADBE Position" && tpOrig.dimensionsSeparated) {
                                var sepNames = ["ADBE Position_0", "ADBE Position_1", "ADBE Position_2"];
                                for (var sni = 0; sni < sepNames.length; sni++) {
                                    try {
                                        var spOrig = oTf.property(sepNames[sni]);
                                        if (spOrig && !spOrig.isTimeVarying && !spOrig.expressionEnabled) {
                                            localTf[sepNames[sni]] = spOrig.value;
                                        }
                                    } catch (_eSepR) {}
                                }
                                continue;
                            }
                            if (tpOrig && !tpOrig.isTimeVarying && !tpOrig.expressionEnabled) {
                                localTf[tName] = tpOrig.value;
                            }
                        } catch (_eTfR) {}
                    }
                }
            } catch (_eTfAll) { localTf = null; }
        }
        staticLocalTfMap[i] = localTf;

        // Track Matte metadata (AE 2023+ independent trackMatteLayer & legacy trackMatteType)
        var tmInfo = null;
        try {
            var tmType = origLyr.trackMatteType;
            if (tmType && tmType !== TrackMatteType.NO_TRACK_MATTE) {
                var tmIdx = 0;
                try { if (origLyr.trackMatteLayer) tmIdx = origLyr.trackMatteLayer.index; } catch (_eTML) { tmIdx = 0; }
                tmInfo = { type: tmType, matteIdx: tmIdx };
            }
        } catch (_eTM) { tmInfo = null; }
        trackMatteMap[i] = tmInfo;

        var ttIdx = 0;
        var lRefs = [];
        try {
            var fxL = origLyr.property("ADBE Effect Parade");
            if (fxL) {
                var ttEff = findEffectControl(fxL, "Target Text");
                if (ttEff && ttEff.property(1)) {
                    var ttVal = ttEff.property(1).value;
                    if (ttVal > 0) ttIdx = Math.round(ttVal);
                }
                for (var eIdx = 1; eIdx <= fxL.numProperties; eIdx++) {
                    var effG = fxL.property(eIdx);
                    if (!effG || !effG.numProperties) continue;
                    for (var pIdxE = 1; pIdxE <= effG.numProperties; pIdxE++) {
                        try {
                            var ep = effG.property(pIdxE);
                            if (ep && ep.propertyValueType === PropertyValueType.LAYER_INDEX) {
                                var lv = Math.round(Number(ep.value) || 0);
                                if (lv > 0) lRefs.push({ eIdx: eIdx, pIdx: pIdxE, layerIdx: lv });
                            }
                        } catch (_eLR) {}
                    }
                }
            }
        } catch (_eTT) { ttIdx = 0; }
        targetTextMap[i] = ttIdx;
        layerRefMap[i] = lRefs;
    }

    var fresh = app.project.items.addComp(
        safeName,
        comp.width,
        comp.height,
        comp.pixelAspect,
        comp.duration,
        comp.frameRate
    );

    try {
        try { fresh.bgColor = comp.bgColor; } catch (_eBG) {}
        try { fresh.renderer = comp.renderer; } catch (_eRnd) {}
        try { fresh.displayStartTime = comp.displayStartTime; } catch (_eDST) {}
        try { fresh.hideShyLayers = comp.hideShyLayers; } catch (_eShy) {}
        try { fresh.preserveNestedFrameRate = comp.preserveNestedFrameRate; } catch (_ePNF) {}
        try { fresh.preserveNestedResolution = comp.preserveNestedResolution; } catch (_ePNR) {}
        try { fresh.motionBlur = comp.motionBlur; } catch (_eMB) {}
        try { fresh.shutterAngle = comp.shutterAngle; } catch (_eSA) {}
        try { fresh.shutterPhase = comp.shutterPhase; } catch (_eSP) {}
        try { fresh.frameBlending = comp.frameBlending; } catch (_eFB) {}
        try { fresh.workAreaStart = comp.workAreaStart; } catch (_eWS) {}
        try { fresh.workAreaDuration = comp.workAreaDuration; } catch (_eWD) {}
        try { fresh.time = comp.time; } catch (_eFT) {}

        // Copy comp markers (preserves cue/chapter markers & existing protected regions)
        try {
            var origCM = comp.markerProperty;
            var freshCM = fresh.markerProperty;
            if (origCM && freshCM && origCM.numKeys > 0) {
                for (var cmI = 1; cmI <= origCM.numKeys; cmI++) {
                    try {
                        freshCM.setValueAtTime(origCM.keyTime(cmI), origCM.keyValue(cmI));
                    } catch (_eCMK) {}
                }
            }
        } catch (_eCM) {}

        // Copy layers in reverse stack order (unlocking temporarily for locked layers, restoring lock immediately)
        for (i = comp.numLayers; i >= 1; i--) {
            var srcLyr = comp.layer(i);
            var wasLocked = lockedMap[i];
            if (wasLocked) {
                try { srcLyr.locked = false; } catch (_eUL) {}
            }
            try {
                srcLyr.copyToComp(fresh);
            } finally {
                if (wasLocked) {
                    try { srcLyr.locked = true; } catch (_eRL) {}
                }
            }
        }

        // Unlock all copied layers before restoring parenting, mattes & effect links
        for (i = 1; i <= fresh.numLayers; i++) {
            try { if (fresh.layer(i).locked) fresh.layer(i).locked = false; } catch (_eUN) {}
        }

        // Restore Parenting in topological order (parents before children).
        // VERIFIED AE 25.3.2 BEHAVIOR: copyToComp() bakes world transforms onto unparented copies
        // (e.g. parented Box at local [0,0] becomes world [960,600]). Therefore:
        // 1. childLyr.parent = parLyr converts world transforms back into parent local space (preserves keyframed children).
        // 2. For static (non-keyframed, non-expression) transform properties, restoring the exact original local value
        //    guarantees 0.000px identity even if parent has Scale=[0,0] or Motion expressions at comp.time.
        var parentedDone = {};
        var _restoreParentTopo = function(idx, depth) {
            if (parentedDone[idx] || depth > 64) return;
            parentedDone[idx] = true;
            var savedP = parentMap[idx];
            if (savedP > 0 && savedP <= fresh.numLayers && savedP !== idx) {
                _restoreParentTopo(savedP, depth + 1);
                var childLyr = fresh.layer(idx);
                var parLyr = fresh.layer(savedP);
                try {
                    childLyr.parent = parLyr;
                } catch (_eRP) {}
                var savedLocal = staticLocalTfMap[idx];
                if (savedLocal) {
                    try {
                        var cTf = childLyr.property("ADBE Transform Group");
                        if (cTf) {
                            var tfKeys = ["ADBE Anchor Point", "ADBE Position", "ADBE Position_0", "ADBE Position_1", "ADBE Position_2", "ADBE Scale", "ADBE Rotate Z", "ADBE Orientation", "ADBE Rotate X", "ADBE Rotate Y"];
                            for (var tki = 0; tki < tfKeys.length; tki++) {
                                var tk = tfKeys[tki];
                                if (savedLocal[tk] !== undefined) {
                                    try {
                                        var cProp = cTf.property(tk);
                                        if (cProp && !cProp.isTimeVarying && !cProp.expressionEnabled) {
                                            if (tk === "ADBE Position" && cProp.dimensionsSeparated) continue;
                                            cProp.setValue(savedLocal[tk]);
                                        }
                                    } catch (_eTfW) {}
                                }
                            }
                        }
                    } catch (_eTfRestore) {}
                }
            }
        }
        for (i = 1; i <= fresh.numLayers; i++) {
            _restoreParentTopo(i, 0);
        }

        // Restore Track Mattes & Layer-Index effect controls ("Target Text", Set Matte, etc.)
        for (i = 1; i <= fresh.numLayers; i++) {
            var newLyr = fresh.layer(i);
            var tm = trackMatteMap[i];
            if (tm && tm.type) {
                try {
                    if (tm.matteIdx > 0 && tm.matteIdx <= fresh.numLayers && typeof newLyr.setTrackMatte === "function") {
                        newLyr.setTrackMatte(fresh.layer(tm.matteIdx), tm.type);
                    } else {
                        newLyr.trackMatteType = tm.type;
                    }
                } catch (_eRTM) {}
            }
            var lRefsR = layerRefMap[i];
            if (lRefsR && lRefsR.length > 0) {
                try {
                    var newFxAll = newLyr.property("ADBE Effect Parade");
                    if (newFxAll) {
                        for (var rIdx = 0; rIdx < lRefsR.length; rIdx++) {
                            var refItem = lRefsR[rIdx];
                            if (refItem.layerIdx > 0 && refItem.layerIdx <= fresh.numLayers) {
                                try {
                                    var effTarget = newFxAll.property(refItem.eIdx);
                                    if (effTarget && effTarget.property(refItem.pIdx)) {
                                        effTarget.property(refItem.pIdx).setValue(refItem.layerIdx);
                                    }
                                } catch (_eRLR) {}
                            }
                        }
                    }
                } catch (_eFXR) {}
            }
            var savedTT = targetTextMap[i];
            if (savedTT > 0 && savedTT <= fresh.numLayers) {
                try {
                    var newFx = newLyr.property("ADBE Effect Parade");
                    var newTTEff = newFx ? findEffectControl(newFx, "Target Text") : null;
                    if (newTTEff && newTTEff.property(1)) {
                        newTTEff.property(1).setValue(savedTT);
                    }
                } catch (_eRTT) {}
            }
            if (lockedMap[i]) {
                try { newLyr.locked = true; } catch (_eRLN) {}
            }
        }

        return { comp: fresh, mode: "zero-stale-rebuild" };
    } catch (eRebuild) {
        try { fresh.remove(); } catch (_eRmFail) {}
        throw eRebuild;
    }
}

function _mogrtComputePeakPosterTime(compDur, frameDur, regions, comp) {
    var fd = (frameDur > 0) ? frameDur : (1 / 25);
    var maxT = Math.max(0, compDur - fd);
    var minVisIn = 0;
    var allTwReverse = false;
    var revFullSample = -1;

    if (comp) {
        var twCount = 0;
        var revCount = 0;
        var foundVis = false;
        for (var li = 1; li <= comp.numLayers; li++) {
            try {
                var lyr = comp.layer(li);
                if (!lyr || !_mogrtIsTextLayer(lyr) || !lyr.enabled) continue;
                var lip = Math.max(0, Number(lyr.inPoint) || 0);
                if (!foundVis || lip < minVisIn) { minVisIn = lip; foundVis = true; }
                var fxL = lyr.property("ADBE Effect Parade");
                if (fxL && findEffectControl(fxL, "TW Auto")) {
                    twCount++;
                    var revEff = findEffectControl(fxL, "TW Reverse");
                    if (revEff && revEff.property(1).value >= 0.5) {
                        revCount++;
                        var bL = _mogrtReadLayerMarkerBounds(lyr, compDur);
                        if (bL.hasInStart && bL.inStart > lip + fd) {
                            var preT = Math.max(lip, bL.inStart - fd);
                            if (revFullSample < 0 || preT < revFullSample) revFullSample = preT;
                        }
                    }
                }
            } catch (_ePL) {}
        }
        allTwReverse = (twCount > 0 && revCount === twCount);
    }

    // Reverse Typewriter layers start 100% visible BEFORE IN_START and erase during IN!
    if (allTwReverse && revFullSample >= 0) {
        return Math.max(minVisIn, Math.min(maxT, (minVisIn + revFullSample) * 0.5));
    }

    if (!regions) return Math.max(minVisIn, Math.min(maxT, minVisIn + (maxT - minVisIn) * 0.5));
    var inE = toFiniteNumber(regions.introEnd, 0);
    var outS = toFiniteNumber(regions.outroStart, 0);
    var floorIn = Math.max(minVisIn, inE);
    if (inE > 0 && outS > floorIn + fd) {
        return Math.max(minVisIn, Math.min(maxT, (floorIn + outS) * 0.5));
    }
    if (inE <= 0 && outS > minVisIn + fd) {
        // OUT-only animation: peak visibility is BEFORE outroStart
        return Math.max(minVisIn, Math.min(maxT, (minVisIn + outS) * 0.5));
    }
    if (inE > 0 && floorIn < maxT) {
        return Math.max(minVisIn, Math.min(maxT, floorIn + Math.min(1.0, (maxT - floorIn) * 0.5)));
    }
    return Math.max(minVisIn, Math.min(maxT, minVisIn + (maxT - minVisIn) * 0.5));
}

function _mogrtApplyProtectedRegionsInternal(comp, regions) {
    if (!comp || !regions) return false;
    var mp = null;
    try { mp = comp.markerProperty; } catch (_eMP) { return false; }
    if (!mp) return false;

    // Remove ALL existing protectedRegion comp markers (both TEXTORO and AE-native protected regions)
    for (var i = mp.numKeys; i >= 1; i--) {
        try {
            var mv = mp.keyValue(i);
            if (mv && mv.protectedRegion) {
                mp.removeKey(i);
            }
        } catch (_eRm) {}
    }

    if (!regions.enabled) return true;

    var compDur = Number(comp.duration) || 10;
    var frameDur = Number(comp.frameDuration) || (1 / 25);
    var snapPR = function(sec) {
        if (typeof txSnapTimeToComp === "function") return txSnapTimeToComp(comp, sec);
        var k = Math.floor((sec / frameDur) + 0.5 + 1e-12);
        return k * frameDur;
    };
    var introStart = snapPR(toFiniteNumber(regions.introStart, 0));
    var introEnd = snapPR(toFiniteNumber(regions.introEnd, 0));
    var outroStart = snapPR(toFiniteNumber(regions.outroStart, 0));
    var outroEnd = snapPR(toFiniteNumber(regions.outroEnd, 0));

    if (introStart < 0) introStart = 0;
    if (introEnd > compDur) introEnd = compDur;
    if (outroStart < 0) outroStart = 0;
    if (outroEnd > compDur) outroEnd = compDur;

    // Prevent overlap between Intro and Outro protected regions
    if (introEnd > introStart && outroEnd > outroStart && introEnd > outroStart) {
        var mid = snapPR((introEnd + outroStart) / 2);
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

function _mogrtInjectControlsReverse(comp, controls, useDropdowns) {
    // PASS 1: Provision all effects & Dropdown proxies FIRST so ADBE Effect Parade
    // mutations cannot invalidate Property handles cached during Pass 2!
    for (var p = 0; p < controls.length; p++) {
        _mogrtProvisionControlOnComp(comp, controls[p], useDropdowns);
    }

    // Deduplicate EGP labels in forward visual order BEFORE reverse injection
    var existingEgp = _mogrtReadCompEgpNames(comp);
    var usedLabels = {};
    for (var ei = 0; ei < existingEgp.length; ei++) {
        usedLabels[existingEgp[ei]] = 1;
    }
    var resolvedLabels = [];
    for (var f = 0; f < controls.length; f++) {
        var rawLbl = txTrim(String(controls[f].egpLabel || controls[f].label || controls[f].effectName || "Control"));
        if (!rawLbl) rawLbl = "Control";
        var uniqueLbl = rawLbl;
        if (usedLabels[uniqueLbl]) {
            var suffix = 2;
            while (usedLabels[rawLbl + " (" + suffix + ")"]) suffix++;
            uniqueLbl = rawLbl + " (" + suffix + ")";
        }
        usedLabels[uniqueLbl] = 1;
        resolvedLabels[f] = uniqueLbl;
    }

    // PASS 2: Fresh property lookup & REVERSE-ORDER EGP injection (AE prepends at index 1)
    var addedCount = 0;
    var skippedCount = 0;
    var dropdownCount = 0;

    for (var r = controls.length - 1; r >= 0; r--) {
        var item = controls[r];
        var prop = _mogrtResolvePropertyOnComp(comp, item, useDropdowns);
        if (!prop) {
            skippedCount++;
            continue;
        }
        var canAdd = false;
        try { canAdd = !!prop.canAddToMotionGraphicsTemplate(comp); } catch (_eC) { canAdd = false; }
        if (!canAdd) {
            skippedCount++;
            continue;
        }
        var label = resolvedLabels[r] || "Control";
        var isActualDropdown = false;
        try {
            var ddSpecChk = (useDropdowns && item.kind === "effect") ? MOGRT_DROPDOWN_SPECS[String(item.effectName || "")] : null;
            if (prop.parentProperty && (
                prop.parentProperty.matchName === "ADBE Dropdown Control" ||
                (ddSpecChk && prop.parentProperty.name === ddSpecChk.menuName)
            )) {
                isActualDropdown = true;
            }
        } catch (_eIsDD) {}

        var ok = false;
        try {
            if (typeof prop.addToMotionGraphicsTemplateAs === "function") {
                ok = !!prop.addToMotionGraphicsTemplateAs(comp, label);
            } else {
                ok = !!prop.addToMotionGraphicsTemplate(comp);
                if (ok && typeof comp.setMotionGraphicsControllerName === "function") {
                    try { comp.setMotionGraphicsControllerName(1, label); } catch (_eRn) {}
                }
            }
        } catch (_eAdd) {
            ok = false;
        }
        if (ok) {
            addedCount++;
            if (isActualDropdown) {
                dropdownCount++;
            }
        } else {
            skippedCount++;
        }
    }

    return { addedCount: addedCount, skippedCount: skippedCount, dropdownCount: dropdownCount };
}

// ═══════════════════════════════════════════════════════════════════
// PUBLIC HOST APIs (ALLOWLISTED IN HostBridge.js)
// ═══════════════════════════════════════════════════════════════════

/**
 * 1. فحص الكومبوزيشن النشط وطبقات TEXTORO لإعداد تبويب MOGRT (Preflight v2)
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
        var projectSavedOk = false;
        try { projectSavedOk = !!(app.project && app.project.file && app.project.file.exists); } catch (_ePS) {}

        var compDur = Number(comp.duration) || 10;
        var frameDur = Number(comp.frameDuration) || (1 / 25);

        var layers = [];
        var liveTextIssues = [];
        var rtlIssues = [];
        var manualLockBoxIssues = [];
        var outOfBoundsIssues = [];
        var exprErrorDetails = [];
        var totalExprErrors = 0;
        var dormantAnimatorsOk = true;
        var fontsSeen = {};
        var fontsList = [];
        var fauxStyleCount = 0;

        var sugInEnd = 0;
        var sugOutStart = -1;
        var hasInMarkers = false;
        var hasOutMarkers = false;
        var boxMap = (typeof buildBoxLayerMap === "function") ? buildBoxLayerMap(comp) : null;

        for (var i = 1; i <= comp.numLayers; i++) {
            var lyr = comp.layer(i);
            if (!lyr || !_mogrtIsTextLayer(lyr)) continue;
            var isGuideOrHidden = false;
            try { isGuideOrHidden = (!lyr.enabled || !!lyr.guideLayer); } catch (_eGH) {}
            if (lyr.guideLayer) continue;

            var status = getLayerStatus(lyr);
            var fx = null;
            try { fx = lyr.property("ADBE Effect Parade"); } catch (_eFx) {}
            var fxMap = fx ? getEffectControlMap(fx) : {};

            var hasLiveCtrl = false;
            var liveVal = true;
            var twAutoVal = true;
            var lockBoxVal = false;
            var hasTWCtrl = !!fxMap["TW Auto"];
            var hasBoxCtrl = !!(fxMap["Fill Color"] || fxMap["Padding Left"]);
            var hasMotCtrl = !!fxMap["Motion In Start"];

            if (fx) {
                var liveEff = fxMap["Live Text"] || null;
                if (liveEff) {
                    hasLiveCtrl = true;
                    try { liveVal = (liveEff.property(1).value >= 0.5); } catch (_eLV) {}
                }
                var autoEff = fxMap["TW Auto"] || null;
                if (autoEff) {
                    try { twAutoVal = (autoEff.property(1).value >= 0.5); } catch (_eAV) {}
                }
                var lockEff = fxMap["Lock Box Size"] || null;
                if (lockEff) {
                    try { lockBoxVal = (lockEff.property(1).value >= 0.5); } catch (_eLK) {}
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
                    var pvDoc = (typeof readPreExpressionTextDoc === "function")
                        ? readPreExpressionTextDoc(tp, comp.time)
                        : tp.valueAtTime(comp.time, true);
                    preview = String((pvDoc && pvDoc.text) || "");
                }
            } catch (_ePv) {}
            preview = txTrim(preview).replace(/[\r\n]+/g, " ");
            if (preview.length > 36) preview = preview.substring(0, 36) + "...";

            // RTL readiness via Utilities.jsx (Law 3) + Font Audit for Premiere Pro portability (active renderable layers only)
            var rtlInfo = inspectLayerRtlReadiness(lyr);
            if (!isGuideOrHidden) {
                try {
                    var tpFont = lyr.property("ADBE Text Properties").property("ADBE Text Document");
                    var _auditDocFont = function(dObj) {
                        if (!dObj) return;
                        var fName = String(dObj.font || "");
                        if (fName && !fontsSeen[fName]) {
                            fontsSeen[fName] = true;
                            fontsList.push(fName);
                        }
                        if (dObj.fauxBold || dObj.fauxItalic) {
                            fauxStyleCount++;
                        }
                    };
                    if (tpFont) {
                        if (tpFont.numKeys > 0) {
                            for (var fk = 1; fk <= tpFont.numKeys; fk++) {
                                try { _auditDocFont(tpFont.keyValue(fk)); } catch (_eFK) {}
                            }
                        } else {
                            var docFont = (typeof readPreExpressionTextDoc === "function")
                                ? readPreExpressionTextDoc(tpFont, comp.time)
                                : tpFont.valueAtTime(comp.time, true);
                            _auditDocFont(docFont);
                        }
                    }
                } catch (_eFnt) {}
            }

            // Dormant animators check for Typewriter layers
            var dormantOk = !isTW || _mogrtCheckDormantAnimators(lyr);
            if (!isGuideOrHidden && !dormantOk) dormantAnimatorsOk = false;

            // Expression errors on text layer + paired box layer (single-pass O(N) box map)
            var lyrErrs = _mogrtScanLayerExprErrors(lyr, exprErrorDetails);
            var boxLayer = boxMap ? boxMap.getForLayer(lyr) : null;
            if (!boxLayer && typeof _findAssociatedBoxLayer === "function") {
                boxLayer = _findAssociatedBoxLayer(lyr, comp);
            }
            if (!boxLayer) {
                var baseId = getBaseId(lyr);
                if (baseId) boxLayer = findBoxLayerById(comp, baseId);
            }
            if (boxLayer) {
                lyrErrs += _mogrtScanLayerExprErrors(boxLayer, exprErrorDetails);
            }
            if (!isGuideOrHidden) totalExprErrors += lyrErrs;

            if (!isGuideOrHidden && isTW && (!hasLiveCtrl || !liveVal)) {
                liveTextIssues.push({ layerIndex: lyr.index, layerName: lyr.name });
            }
            if (!isGuideOrHidden && !rtlInfo.rtlReady) {
                rtlIssues.push({ layerIndex: lyr.index, layerName: lyr.name });
            }
            if (!isGuideOrHidden && isTW && isBox && !twAutoVal && lockBoxVal) {
                manualLockBoxIssues.push({ layerIndex: lyr.index, layerName: lyr.name });
            }

            // Compute marker bounds + Spring Physics settling tail for Broadcast Responsive Design — Time
            var bounds = _mogrtReadLayerMarkerBounds(lyr, compDur);
            var springSettle = _mogrtEstimateSpringSettle(fx);
            if (bounds.hasOut && springSettle > 0 && bounds.outStart + springSettle > compDur + frameDur) {
                bounds.markersOutOfBounds = true;
            }
            if (!isGuideOrHidden && bounds.markersOutOfBounds) {
                outOfBoundsIssues.push({ layerIndex: lyr.index, layerName: lyr.name });
            }
            if (!isGuideOrHidden && bounds.hasIn) {
                var layerInEnd = bounds.inEnd;
                if (springSettle > 0) {
                    var mStartBase = bounds.hasMInStart ? bounds.mInStart : Math.max(0, bounds.inStart);
                    var settleEnd = mStartBase + springSettle;
                    if (settleEnd > layerInEnd) layerInEnd = settleEnd;
                }
                if (layerInEnd > sugInEnd) sugInEnd = layerInEnd;
                hasInMarkers = true;
            }
            if (!isGuideOrHidden && bounds.hasOut) {
                var safeOutStartB = Math.max(0, bounds.outStart);
                if (!hasOutMarkers || safeOutStartB < sugOutStart) sugOutStart = safeOutStartB;
                hasOutMarkers = true;
            }

            var controls = _mogrtBuildLayerControls(comp, lyr, egpNames, fxMap);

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

        // Broadcast Responsive Design — Time anchoring:
        // Intro MUST start at 0.0s (prevents blank lead-in stretch in Premiere Pro)
        // Outro MUST end at comp.duration (prevents dead tail stretch in Premiere Pro)
        var finalInEnd = hasInMarkers ? Math.min(compDur, sugInEnd + frameDur) : 0;
        var finalOutStart = hasOutMarkers ? Math.max(0, sugOutStart - frameDur) : 0;
        var finalOutEnd = hasOutMarkers ? compDur : 0;
        if (hasInMarkers && hasOutMarkers && finalInEnd >= finalOutStart) {
            var splitT = (finalInEnd + finalOutStart) * 0.5;
            finalInEnd = Math.max(frameDur, splitT - frameDur);
            finalOutStart = Math.min(compDur - frameDur, splitT + frameDur);
        }

        var existingRegions = _mogrtReadCompProtectedRegions(comp);
        var suggestedRegions = {
            hasMarkers: (hasInMarkers || hasOutMarkers),
            introStart: 0,
            introEnd: finalInEnd,
            outroStart: finalOutStart,
            outroEnd: finalOutEnd
        };

        var suggestedPosterTime = _mogrtComputePeakPosterTime(compDur, frameDur, suggestedRegions, comp);

        var engineJsOk = (!exprEngine || exprEngine === "javascript-1.0");
        var liveTextOk = (liveTextIssues.length === 0);
        var rtlOk = (rtlIssues.length === 0);
        var exprErrorsOk = (totalExprErrors === 0);
        var boxBoundsOk = (manualLockBoxIssues.length === 0 && outOfBoundsIssues.length === 0);

        var compIdVal = 0;
        try { compIdVal = comp.id || 0; } catch (_eCID) {}
        var projectKey = "unsaved";
        try {
            if (app.project && app.project.file && app.project.file.name) {
                projectKey = String(app.project.file.name).replace(/[^A-Za-z0-9_\u0600-\u06FF-]/g, "_");
            }
        } catch (_ePK) {}
        var fontsOk = (fauxStyleCount === 0);

        return success("Comp inspected for MOGRT", {
            projectKey: projectKey,
            compId: compIdVal,
            compName: comp.name,
            templateName: templateName,
            duration: compDur,
            playheadTime: comp.time,
            suggestedPosterTime: suggestedPosterTime,
            fps: comp.frameRate,
            frameDuration: frameDur,
            width: comp.width,
            height: comp.height,
            expressionEngine: exprEngine || "javascript-1.0",
            egpCount: egpNames.length,
            egpNames: egpNames,
            existingRegions: existingRegions,
            suggestedRegions: suggestedRegions,
            fonts: fontsList,
            layers: layers,
            preflight: {
                projectSavedOk: projectSavedOk,
                liveTextOk: liveTextOk,
                liveTextIssues: liveTextIssues,
                exprErrorsOk: exprErrorsOk,
                totalExprErrors: totalExprErrors,
                exprErrorDetails: exprErrorDetails,
                dormantAnimatorsOk: dormantAnimatorsOk,
                rtlOk: rtlOk,
                rtlIssues: rtlIssues,
                engineJsOk: engineJsOk,
                boxBoundsOk: boxBoundsOk,
                manualLockBoxIssues: manualLockBoxIssues,
                outOfBoundsIssues: outOfBoundsIssues,
                fontsOk: fontsOk,
                fontsList: fontsList,
                fauxStyleCount: fauxStyleCount,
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

                // 2a. Enable Live Text == 1 (or upgrade legacy v1.0/v1.3 TW layers missing Live Text)
                var fx = null;
                try { fx = lyr.property("ADBE Effect Parade"); } catch (_eFx) {}
                if (fx) {
                    var liveEff = findEffectControl(fx, "Live Text");
                    var isTwFix = !!(findEffectControl(fx, "TW Auto") || (getLayerStatus(lyr).hasTypewriter));
                    if (!liveEff && isTwFix) {
                        var storedLeg = "";
                        try {
                            if (typeof getTextFromMarker === "function") storedLeg = getTextFromMarker(lyr.property("ADBE Marker")) || "";
                        } catch (_eMkL) {}
                        if (!storedLeg) storedLeg = getOriginalText(lyr) || "";
                        if (storedLeg) enforceTextDocumentProperties(lyr, { text: storedLeg, applyTextColor: false });
                        addCheckbox(fx, "Live Text", true);
                        try {
                            var tpUp = lyr.property("ADBE Text Properties").property("ADBE Text Document");
                            if (tpUp && tpUp.canSetExpression && typeof buildSourceTextExpr === "function") {
                                tpUp.expression = buildSourceTextExpr();
                            }
                        } catch (_eUpEx) {}
                        fixedLive++;
                    } else if (liveEff) {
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
        if (args.expectedCompId !== undefined && args.expectedCompId !== null && Number(args.expectedCompId) > 0) {
            try {
                if (comp.id && comp.id !== Number(args.expectedCompId)) {
                    return error("Active composition changed — please refresh the MOGRT tab first");
                }
            } catch (_eCIDP) {}
        }
        var controls = (args && txIsArray(args.controls)) ? args.controls : [];
        if (controls.length === 0) return error("Select at least one property to expose");

        var templateName = txTrim(String(args.templateName || comp.name || "TEXTORO_Template"));

        app.beginUndoGroup("TEXTORO: Push to Essential Graphics");
        var injectRes = { addedCount: 0, skippedCount: 0, dropdownCount: 0 };
        var regionsApplied = false;
        try {
            try { comp.motionGraphicsTemplateName = templateName; } catch (_eTN) {}
            if (args.protectedRegions) {
                regionsApplied = _mogrtApplyProtectedRegionsInternal(comp, args.protectedRegions);
            }
            // Keep original comp clean (no proxy dropdown mutations on Push unless explicitly requested)
            injectRes = _mogrtInjectControlsReverse(comp, controls, args.useDropdowns === true);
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
 * 5. تصدير .MOGRT نظيف عبر True Zero-Stale Clean Clone + Dropdowns + Auto Poster Frame
 */
function exportCleanMogrt(argsJson) {
    try {
        var comp = getActiveComp();
        if (!comp) return error("No active composition");

        var args = safeJSONParse(argsJson, {}) || {};
        if (args.expectedCompId !== undefined && args.expectedCompId !== null && Number(args.expectedCompId) > 0) {
            try {
                if (comp.id && comp.id !== Number(args.expectedCompId)) {
                    return error("Active composition changed — please refresh the MOGRT tab before exporting");
                }
            } catch (_eCIDE) {}
        }
        var controls = (args && txIsArray(args.controls)) ? args.controls : [];
        if (controls.length === 0) return error("Select at least one property before exporting MOGRT");

        var templateName = txTrim(String(args.templateName || comp.name || "TEXTORO_Template"));
        var safeBase = _mogrtSanitizeFilename(templateName);
        var useCleanClone = (args.cleanClone !== false);
        var useDropdowns = (args.useDropdowns !== false);
        var posterMode = (args.posterMode === "playhead") ? "playhead" : "auto";

        // 1. In interactive mode (no explicit outputPath), ensure project is saved first so AE doesn't abort export
        if (!args.outputPath) {
            var hasSavedFile = false;
            try { hasSavedFile = !!(app.project && app.project.file && app.project.file.exists); } catch (_eSF) {}
            if (!hasSavedFile) {
                try {
                    if (app.project && typeof app.project.saveWithDialog === "function") {
                        var savedOk = app.project.saveWithDialog();
                        if (!savedOk) {
                            return JSON.stringify({ success: false, cancelled: true, error: "Save your After Effects project before exporting MOGRT" });
                        }
                    }
                } catch (_eSD) {}
            }
        }

        // 2. Resolve output path BEFORE duplicating anything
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
            // Keep Premiere Pro Essential Graphics template display name synced with decoded OS filename
            var chosenFileName = (typeof txDecodeFileName === "function") ? txDecodeFileName(destFile) : String(destFile.displayName || destFile.name || "");
            var chosenBase = chosenFileName.replace(/\.mogrt$/i, "");
            if (chosenBase) {
                safeBase = _mogrtSanitizeFilename(chosenBase);
                templateName = chosenBase;
            }
        }

        // Ensure parent folder exists
        try {
            if (destFile.parent && !destFile.parent.exists) destFile.parent.create();
        } catch (_ePf) {}

        var destFsName = destFile.fsName;
        var exportComp = comp;
        var cloneComp = null;
        var cloneMode = "direct";
        var tmpExportDir = null;
        var injectRes = { addedCount: 0, skippedCount: 0, dropdownCount: 0 };
        var regionsApplied = false;
        var exportedOk = false;
        var rawExportRet = false;
        var cloneEgpNames = [];
        var resolvedPosterTime = comp.time;
        var origCompTime = comp.time;

        var startedUndo = false;
        // NOTE (Verified AE 25.3.2): layer.copyToComp() throws if called inside an open Undo Group
        // when layers have parenting/expressions. Clean Clone never mutates the original comp anyway,
        // so only open an Undo Group for direct (non-clone) export.
        if (!useCleanClone) {
            app.beginUndoGroup("TEXTORO: Export MOGRT");
            startedUndo = true;
        }
        try {
            if (useCleanClone) {
                var built = _mogrtCreateCleanCloneComp(comp, safeBase);
                cloneComp = built.comp;
                cloneMode = built.mode;
                exportComp = cloneComp;
            }

            try { exportComp.motionGraphicsTemplateName = safeBase; } catch (_eTN2) {}

            if (args.protectedRegions) {
                regionsApplied = _mogrtApplyProtectedRegionsInternal(exportComp, args.protectedRegions);
            }

            // Compute & set Poster Frame for crisp Premiere Pro thumbnail preview
            if (posterMode === "auto") {
                if (args.posterTime !== undefined && args.posterTime !== null && !isNaN(Number(args.posterTime))) {
                    resolvedPosterTime = Math.max(0, Math.min(Math.max(0, exportComp.duration - exportComp.frameDuration), Number(args.posterTime)));
                } else {
                    resolvedPosterTime = _mogrtComputePeakPosterTime(exportComp.duration, exportComp.frameDuration, args.protectedRegions, exportComp);
                }
            } else {
                resolvedPosterTime = origCompTime;
            }
            try { exportComp.time = resolvedPosterTime; } catch (_ePT) {}

            injectRes = _mogrtInjectControlsReverse(exportComp, controls, useDropdowns);
            cloneEgpNames = _mogrtReadCompEgpNames(exportComp);

            if (typeof exportComp.exportAsMotionGraphicsTemplate !== "function") {
                return error("This version of After Effects does not support exportAsMotionGraphicsTemplate");
            }

            // VERIFIED AE 25.3.2 API BEHAVIOR:
            // exportAsMotionGraphicsTemplate(overwrite, folderPath) takes a DIRECTORY path
            // and writes "<motionGraphicsTemplateName>.mogrt" inside that folder.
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
            if (!useCleanClone) {
                try { comp.time = origCompTime; } catch (_eRestT) {}
            }
            if (cloneComp) {
                try { cloneComp.remove(); } catch (_eRmClone) {}
                // Restore original comp in Essential Graphics panel so AE doesn't leave EGP blank!
                try {
                    if (comp && typeof comp.openInEssentialGraphics === "function") {
                        comp.openInEssentialGraphics();
                    }
                } catch (_eReopenEgp) {}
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
            if (startedUndo) {
                try { app.endUndoGroup(); } catch (_eEU) {}
            }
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
                    cloneMode: cloneMode,
                    posterTime: resolvedPosterTime,
                    addedCount: injectRes.addedCount,
                    dropdownCount: injectRes.dropdownCount,
                    regionsApplied: regionsApplied,
                    egpCount: cloneEgpNames.length,
                    egpNames: cloneEgpNames
                }
            });
        }

        var decodedOutName = (typeof txDecodeFileName === "function") ? txDecodeFileName(verifyFile) : String(verifyFile.displayName || verifyFile.name || "");
        return success("Exported MOGRT: " + decodedOutName, {
            path: destFsName,
            fileName: decodedOutName,
            fileSize: fileSize,
            templateName: templateName,
            cleanClone: useCleanClone,
            cloneMode: cloneMode,
            posterTime: resolvedPosterTime,
            addedCount: injectRes.addedCount,
            skippedCount: injectRes.skippedCount,
            dropdownCount: injectRes.dropdownCount,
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

_debugLog("[TEXTORO] MogrtManager v2.0 loaded successfully!");
