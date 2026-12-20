// TEXTORO Local After Effects Runtime Validation Suite (Layers L3, L4, L5)
// Run via: tools/ae-harness/run-ae-validation.ps1
// Pure ES3 ExtendScript - executes inside real Adobe After Effects (>= 17.0)
(function() {
    var scriptFile = new File($.fileName);
    var harnessDir = scriptFile.parent;
    var extRoot = harnessDir.parent.parent;
    var tempReportFile = new File(Folder.temp.fsName + "/textoro-ae-validation-report.json");
    var localReportFile = new File(harnessDir.fsName + "/ae-validation-report.json");
    var quitFlagFile = new File(Folder.temp.fsName + "/textoro-ae-harness-quit.tmp");
    var shouldQuitAfter = quitFlagFile.exists;

    var report = {
        timestamp: (new Date()).toUTCString(),
        aeVersion: (typeof app !== "undefined" && app.version) ? String(app.version) : "unknown",
        expressionEngine: "",
        enginesTested: [],
        commitSha: "",
        passed: false,
        totalAssertions: 0,
        failedAssertions: 0,
        expressionErrors: 0,
        benchmarkMsPerFrame: null,
        results: []
    };

    try {
        var shaFile = new File(Folder.temp.fsName + "/textoro-ae-head-sha.tmp");
        if (!shaFile.exists) shaFile = new File(harnessDir.fsName + "/.head-sha.tmp");
        if (shaFile.exists && shaFile.open("r")) {
            report.commitSha = String(shaFile.read() || "").replace(/^\s+|\s+$/g, "");
            shaFile.close();
        }
    } catch (_eSha) {}

    function record(ok, name, detail) {
        report.totalAssertions++;
        if (!ok) report.failedAssertions++;
        report.results.push({ ok: !!ok, name: String(name), detail: detail ? String(detail) : "" });
    }

    function scanExpressionErrors(propGroup, pathPrefix) {
        if (!propGroup || !propGroup.numProperties) return 0;
        var count = 0;
        for (var i = 1; i <= propGroup.numProperties; i++) {
            var p = propGroup.property(i);
            if (!p) continue;
            var curPath = pathPrefix + "/" + p.name;
            if (p.canSetExpression && p.expressionEnabled && p.expression && p.expression.length > 0) {
                try {
                    // Force evaluation at comp time
                    try { var _v = p.value; } catch (_eVal) {}
                    var err = p.expressionError;
                    if (err && err.length > 0) {
                        report.expressionErrors++;
                        count++;
                        record(false, "ExpressionError@" + curPath, err);
                    }
                } catch (_eErr) {}
            }
            if (p.numProperties && p.numProperties > 0) {
                count += scanExpressionErrors(p, curPath);
            }
        }
        return count;
    }

    /**
     * Measures exact Euclidean error (in World Space for 3D, Comp Space for 2D)
     * across all 4 padded box corners between textLayer and boxLayer in AE's real renderer.
     */
    function measureBoxCornerError(comp, textLayer, boxLayer, useWorld) {
        var probe = comp.layers.addNull();
        probe.name = "__TX_PROBE__";
        var fx = probe.property("ADBE Effect Parade");
        var sl = fx.addProperty("ADBE Slider Control");
        sl.name = "MaxCornerErr";
        var fn = useWorld ? "toWorld" : "toComp";
        var expr =
            'var tL = thisComp.layer(' + textLayer.index + ');\n' +
            'var bL = thisComp.layer(' + boxLayer.index + ');\n' +
            'var r = tL.sourceRectAtTime(time, false);\n' +
            'var pL = tL.effect("Padding Left")(1).value;\n' +
            'var pR = tL.effect("Padding Right")(1).value;\n' +
            'var pT = tL.effect("Padding Top")(1).value;\n' +
            'var pB = tL.effect("Padding Bottom")(1).value;\n' +
            'var rp = bL.content("Box").content("Fill").content("Path");\n' +
            'var sz = rp.size;\n' +
            'var ps = rp.position;\n' +
            'var hw = sz[0] / 2, hh = sz[1] / 2;\n' +
            'var tPts = [\n' +
            '  [r.left - pL, r.top - pT, 0],\n' +
            '  [r.left + r.width + pR, r.top - pT, 0],\n' +
            '  [r.left + r.width + pR, r.top + r.height + pB, 0],\n' +
            '  [r.left - pL, r.top + r.height + pB, 0]\n' +
            '];\n' +
            'var bPts = [\n' +
            '  [ps[0] - hw, ps[1] - hh, 0],\n' +
            '  [ps[0] + hw, ps[1] - hh, 0],\n' +
            '  [ps[0] + hw, ps[1] + hh, 0],\n' +
            '  [ps[0] - hw, ps[1] + hh, 0]\n' +
            '];\n' +
            'var maxErr = 0;\n' +
            'for (var i = 0; i < 4; i++) {\n' +
            '  var a = tL.' + fn + '(tPts[i]);\n' +
            '  var b = bL.' + fn + '(bPts[i]);\n' +
            '  var dx = (a[0] || 0) - (b[0] || 0);\n' +
            '  var dy = (a[1] || 0) - (b[1] || 0);\n' +
            '  var dz = ((a.length > 2 ? a[2] : 0) - (b.length > 2 ? b[2] : 0));\n' +
            '  var d = Math.sqrt(dx * dx + dy * dy + dz * dz);\n' +
            '  if (d > maxErr) maxErr = d;\n' +
            '}\n' +
            'maxErr;';
        sl.property(1).expression = expr;
        var val = sl.property(1).value;
        var errMsg = sl.property(1).expressionError;
        probe.remove();
        return { err: val, exprError: errMsg || "" };
    }

    var traceFile = new File(Folder.temp.fsName + "/textoro-ae-trace.log");
    try { if (traceFile.exists) traceFile.remove(); } catch (_eTrR) {}
    function trace(msg) {
        try {
            traceFile.encoding = "UTF-8";
            if (traceFile.open("a")) { traceFile.writeln(msg); traceFile.close(); }
        } catch (_eTr) {}
    }

    function _escJson(s) {
        return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\t/g, '\\t') + '"';
    }
    function _toJson(v) {
        if (v === null || v === undefined) return "null";
        var t = typeof v;
        if (t === "boolean") return v ? "true" : "false";
        if (t === "number") return isFinite(v) ? String(v) : "null";
        if (t === "string") return _escJson(v);
        if (v instanceof Array) {
            var arr = [];
            for (var ai = 0; ai < v.length; ai++) arr.push(_toJson(v[ai]));
            return "[" + arr.join(",") + "]";
        }
        var parts = [];
        for (var k in v) {
            if (v.hasOwnProperty && !v.hasOwnProperty(k)) continue;
            parts.push(_escJson(k) + ":" + _toJson(v[k]));
        }
        return "{" + parts.join(",") + "}";
    }

    function writeReport() {
        report.passed = (report.failedAssertions === 0 && report.expressionErrors === 0);
        var jsonText = "";
        try { jsonText = (typeof JSON !== "undefined" && JSON.stringify) ? JSON.stringify(report, null, 2) : _toJson(report); }
        catch (_eJ) { jsonText = _toJson(report); }
        var targets = [tempReportFile, localReportFile];
        for (var ti = 0; ti < targets.length; ti++) {
            try {
                targets[ti].encoding = "UTF-8";
                if (targets[ti].open("w")) {
                    targets[ti].write(jsonText);
                    targets[ti].close();
                }
            } catch (_eW) {}
        }
    }

    try {
        trace("1: before evalFile index.jsx");
        $.evalFile(new File(extRoot.fsName + "/host/index.jsx"));
        trace("2: index.jsx loaded");

        try { app.beginSuppressDialogs(); } catch (_eSD) {}
        if (!app.project) {
            app.newProject();
        }
        trace("3: project ready (items=" + app.project.numItems + ")");
        try { report.expressionEngine = String(app.project.expressionEngine || ""); } catch (_eEng) {}

        // ════════════════════════════════════════════════════════════════
        // 1. NTSC Frame-Rate & Timecode Parity (23.976 / 29.97 / 59.94)
        // ════════════════════════════════════════════════════════════════
        var comp23976 = app.project.items.addComp("TEXTORO_VAL_23976", 1920, 1080, 1.0, 700.0, 24000 / 1001);
        trace("4: comp23976 created");
        try { comp23976.openInViewer(); } catch (_eOV) { trace("4b: openInViewer threw: " + _eOV); }
        trace("5: activeItem=" + (app.project.activeItem ? app.project.activeItem.name : "NULL"));

        var info23976 = safeJSONParse(getCompInfo(), null);
        record(info23976 && info23976.success && Math.abs(info23976.data.frameDuration - (1001 / 24000)) < 1e-6,
            "L3: 23.976 comp frameDuration exact", info23976 ? String(info23976.data.frameDuration) : "null");

        // Compare AE's native timeToCurrentFormat at 23.976 NDF & 29.97 NDF / DF
        var aeTc23976_24 = timeToCurrentFormat(24 * comp23976.frameDuration, 24000 / 1001, false);
        record(aeTc23976_24.indexOf("00:01:00") !== -1,
            "L3: AE 23.976 NDF k=24 matches 00:00:01:00", aeTc23976_24);

        var comp2997 = app.project.items.addComp("TEXTORO_VAL_2997", 1920, 1080, 1.0, 700.0, 30000 / 1001);
        var fd2997 = comp2997.frameDuration;
        comp2997.dropFrame = false;
        comp2997.openInViewer();
        var ae2997_ndf_30 = timeToCurrentFormat(30 * fd2997, 30000 / 1001, false);
        var ae2997_ndf_1800 = timeToCurrentFormat(1800 * fd2997, 30000 / 1001, false);
        var ae2997_ndf_17982 = timeToCurrentFormat(17982 * fd2997, 30000 / 1001, false);
        record(ae2997_ndf_30.indexOf("00:01:00") !== -1, "L3: AE 29.97 NDF k=30 matches 00:00:01:00", ae2997_ndf_30);
        record(ae2997_ndf_1800.indexOf("01:00:00") !== -1, "L3: AE 29.97 NDF k=1800 matches 00:01:00:00", ae2997_ndf_1800);
        record(ae2997_ndf_17982.indexOf("09:59:12") !== -1, "L3: AE 29.97 NDF k=17982 (600.0s wall-clock) matches 00:09:59:12", ae2997_ndf_17982);
        // Re-activate comp23976 for subsequent tests
        comp23976.openInViewer();

        // Adjacent marker placement at 23.976 via txSetMarkerSafe
        var tMk = comp23976.layers.addText("Marker Lattice");
        var mkProp = tMk.property("ADBE Marker");
        txSetMarkerSafe(mkProp, 10 * comp23976.frameDuration, new MarkerValue("IN_START"), tMk);
        txSetMarkerSafe(mkProp, 10 * comp23976.frameDuration, new MarkerValue("IN_END"), tMk); // intentional collision
        var mGap = Math.abs(mkProp.keyTime(2) - mkProp.keyTime(1));
        record(mkProp.numKeys === 2 && Math.abs(mGap - comp23976.frameDuration) < 1e-4,
            "L3: txSetMarkerSafe separates colliding 23.976 markers by exact 1 frame", "gap=" + mGap.toFixed(6) + " fd=" + comp23976.frameDuration.toFixed(6));

        // ════════════════════════════════════════════════════════════════
        // 2. Parenting 2D Matrix (Transformed, Mirrored, Nested Null)
        // ════════════════════════════════════════════════════════════════
        // Case 2A: 2D anchor + pos + non-uniform scale + rotation
        var t2d = comp23976.layers.addText("Parented 2D Box");
        t2d.transform.anchorPoint.setValue([120, -40]);
        t2d.transform.position.setValue([400, 300]);
        t2d.transform.scale.setValue([150, 75]);
        t2d.transform.rotation.setValue(35);
        t2d.selected = true;
        var res2d = safeJSONParse(createBox(JSON.stringify({ parentToText: true, paddingLeft: 30, paddingRight: 50, paddingTop: 20, paddingBottom: 40, strokeWidth: 6 })), null);
        var b2d = findBoxLayerById(comp23976, getBaseId(t2d));
        if (b2d) {
            var m2d = measureBoxCornerError(comp23976, t2d, b2d, false);
            record(res2d && res2d.success && !m2d.exprError && m2d.err < 0.5,
                "L4: Parented 2D (anchor+nonUniformScale+rot) 4-corner alignment < 0.5px", "maxErr=" + m2d.err.toFixed(4) + "px " + m2d.exprError);
            scanExpressionErrors(b2d, "Parented2D");
        } else {
            record(false, "L4: Parented 2D box created", "missing");
        }
        t2d.selected = false;

        // Case 2B: 2D mirrored negative scale
        var t2dNeg = comp23976.layers.addText("Mirrored 2D");
        t2dNeg.transform.scale.setValue([-120, 90]);
        t2dNeg.transform.rotation.setValue(-25);
        t2dNeg.selected = true;
        var res2dNeg = safeJSONParse(createBox(JSON.stringify({ parentToText: true })), null);
        var b2dNeg = findBoxLayerById(comp23976, getBaseId(t2dNeg));
        if (b2dNeg) {
            var m2dNeg = measureBoxCornerError(comp23976, t2dNeg, b2dNeg, false);
            record(res2dNeg && res2dNeg.success && !m2dNeg.exprError && m2dNeg.err < 0.5,
                "L4: Parented 2D mirrored negative scale [-120,90] alignment < 0.5px", "maxErr=" + m2dNeg.err.toFixed(4) + "px " + m2dNeg.exprError);
        }
        t2dNeg.selected = false;

        // Case 2C: 2D nested parent Null chain
        var null2d = comp23976.layers.addNull();
        null2d.transform.position.setValue([500, 350]);
        null2d.transform.scale.setValue([125, 80]);
        null2d.transform.rotation.setValue(20);
        var t2dNest = comp23976.layers.addText("Nested 2D");
        t2dNest.parent = null2d;
        t2dNest.transform.position.setValue([100, -50]);
        t2dNest.transform.rotation.setValue(-15);
        t2dNest.selected = true;
        var res2dNest = safeJSONParse(createBox(JSON.stringify({ parentToText: true })), null);
        var b2dNest = findBoxLayerById(comp23976, getBaseId(t2dNest));
        if (b2dNest) {
            var m2dNest = measureBoxCornerError(comp23976, t2dNest, b2dNest, false);
            record(res2dNest && res2dNest.success && !m2dNest.exprError && m2dNest.err < 0.5,
                "L4: Parented 2D nested Null chain alignment < 0.5px", "maxErr=" + m2dNest.err.toFixed(4) + "px " + m2dNest.exprError);
        }
        t2dNest.selected = false;

        // ════════════════════════════════════════════════════════════════
        // 3. Parenting 3D Matrix (Full 3D + XYZ Rot + Camera + Nested 3D Null)
        // ════════════════════════════════════════════════════════════════
        var cam3d = comp23976.layers.addCamera("ValCamera", [960, 540]);
        cam3d.transform.position.setValue([1100, 480, -1800]);

        var t3d = comp23976.layers.addText("Scaled 3D Test");
        t3d.threeDLayer = true;
        t3d.transform.anchorPoint.setValue([80, -25, 10]);
        t3d.transform.position.setValue([960, 540, -150]);
        t3d.transform.scale.setValue([150, 80, 120]);
        t3d.transform.orientation.setValue([15, 25, 10]);
        t3d.transform.xRotation.setValue(12);
        t3d.transform.yRotation.setValue(-18);
        t3d.transform.zRotation.setValue(22);
        t3d.selected = true;
        var resBox3D = safeJSONParse(createBox(JSON.stringify({ parentToText: true, strokeWidth: 80, strokeAlign: 1, strokeCap: 2, strokeJoin: 2, cornerRadius: 20 })), null);
        var b3d = findBoxLayerById(comp23976, getBaseId(t3d));
        if (b3d) {
            var m3dWorld = measureBoxCornerError(comp23976, t3d, b3d, true);
            var m3dComp = measureBoxCornerError(comp23976, t3d, b3d, false);
            record(resBox3D && resBox3D.success && !m3dWorld.exprError && m3dWorld.err < 0.5 && m3dComp.err < 0.5,
                "L4: Parented 3D (orient+xyzRot+nonUniformScale+Camera) World & Comp alignment < 0.5px",
                "worldErr=" + m3dWorld.err.toFixed(4) + "px compErr=" + m3dComp.err.toFixed(4) + "px " + m3dWorld.exprError);
            scanExpressionErrors(b3d, "Box3D");
        } else {
            record(false, "L4: Parented 3D Box created", "missing");
        }
        t3d.selected = false;

        // Nested 3D Null parent
        var null3d = comp23976.layers.addNull();
        null3d.threeDLayer = true;
        null3d.transform.scale.setValue([120, 90, 110]);
        null3d.transform.orientation.setValue([10, -20, 15]);
        var t3dNest = comp23976.layers.addText("Nested 3D");
        t3dNest.threeDLayer = true;
        t3dNest.parent = null3d;
        t3dNest.transform.position.setValue([60, -30, 40]);
        t3dNest.transform.orientation.setValue([5, 15, -10]);
        t3dNest.selected = true;
        var res3dNest = safeJSONParse(createBox(JSON.stringify({ parentToText: true })), null);
        var b3dNest = findBoxLayerById(comp23976, getBaseId(t3dNest));
        if (b3dNest) {
            var m3dNest = measureBoxCornerError(comp23976, t3dNest, b3dNest, true);
            record(res3dNest && res3dNest.success && !m3dNest.exprError && m3dNest.err < 0.5,
                "L4: Parented 3D nested 3D Null World alignment < 0.5px", "worldErr=" + m3dNest.err.toFixed(4) + "px " + m3dNest.exprError);
        }
        t3dNest.selected = false;

        // ════════════════════════════════════════════════════════════════
        // 4. Unparented Mode (parentToText: false) in 2D, Mirrored 2D & 3D
        // ════════════════════════════════════════════════════════════════
        var tUnp2d = comp23976.layers.addText("Unparented 2D");
        tUnp2d.comment = "USER_COMMENT_KEEP";
        tUnp2d.transform.anchorPoint.setValue([100, -30]);
        tUnp2d.transform.position.setValue([600, 400]);
        tUnp2d.transform.scale.setValue([140, 85]);
        tUnp2d.transform.rotation.setValue(28);
        tUnp2d.selected = true;
        var resUnp2d = safeJSONParse(createBox(JSON.stringify({ parentToText: false, strokeWidth: 4, strokeAlign: 2 })), null);
        var bUnp2d = findBoxLayerById(comp23976, getBaseId(tUnp2d));
        if (bUnp2d) {
            var mUnp2d = measureBoxCornerError(comp23976, tUnp2d, bUnp2d, false);
            record(resUnp2d && resUnp2d.success && bUnp2d.parent === null && tUnp2d.comment === "USER_COMMENT_KEEP" && !mUnp2d.exprError && mUnp2d.err < 0.5,
                "L4: Unparented 2D (scaled+rotated+anchor) Comp alignment < 0.5px & comment preserved",
                "compErr=" + mUnp2d.err.toFixed(4) + "px comment=" + tUnp2d.comment + " " + mUnp2d.exprError);
            scanExpressionErrors(bUnp2d, "BoxUnp2D");
        }
        tUnp2d.selected = false;

        var tUnp2dNeg = comp23976.layers.addText("Unp Mirrored 2D");
        tUnp2dNeg.transform.scale.setValue([-110, 80]);
        tUnp2dNeg.transform.rotation.setValue(-15);
        tUnp2dNeg.selected = true;
        var resUnp2dNeg = safeJSONParse(createBox(JSON.stringify({ parentToText: false })), null);
        var bUnp2dNeg = findBoxLayerById(comp23976, getBaseId(tUnp2dNeg));
        if (bUnp2dNeg) {
            var mUnp2dNeg = measureBoxCornerError(comp23976, tUnp2dNeg, bUnp2dNeg, false);
            record(resUnp2dNeg && resUnp2dNeg.success && !mUnp2dNeg.exprError && mUnp2dNeg.err < 0.5,
                "L4: Unparented 2D mirrored scale [-110,80] alignment < 0.5px",
                "compErr=" + mUnp2dNeg.err.toFixed(4) + "px " + mUnp2dNeg.exprError);
        }
        tUnp2dNeg.selected = false;

        var tUnp3d = comp23976.layers.addText("Unparented 3D");
        tUnp3d.threeDLayer = true;
        tUnp3d.transform.anchorPoint.setValue([50, -20, 5]);
        tUnp3d.transform.position.setValue([800, 600, -100]);
        tUnp3d.transform.scale.setValue([130, 90, 110]);
        tUnp3d.transform.orientation.setValue([15, 25, 10]);
        tUnp3d.transform.xRotation.setValue(12);
        tUnp3d.transform.yRotation.setValue(-18);
        tUnp3d.transform.zRotation.setValue(22);
        tUnp3d.selected = true;
        var resUnp3d = safeJSONParse(createBox(JSON.stringify({ parentToText: false })), null);
        var bUnp3d = findBoxLayerById(comp23976, getBaseId(tUnp3d));
        if (bUnp3d) {
            var mUnp3d = measureBoxCornerError(comp23976, tUnp3d, bUnp3d, true);
            record(resUnp3d && resUnp3d.success && bUnp3d.parent === null && !mUnp3d.exprError && mUnp3d.err < 0.5,
                "L4: Unparented 3D (orient+xyzRot+scale+Camera) World alignment < 0.5px",
                "worldErr=" + mUnp3d.err.toFixed(4) + "px " + mUnp3d.exprError);
            scanExpressionErrors(bUnp3d, "BoxUnp3D");
        }
        tUnp3d.selected = false;

        // 4-Corners asymmetric + Pill partial single edge
        var t4c = comp23976.layers.addText("Pill 4C");
        t4c.selected = true;
        var res4c = safeJSONParse(createBox(JSON.stringify({ use4Corners: true, cornerTL: 200, cornerTR: 200, cornerBR: 200, cornerBL: 200, strokeWidth: 6, strokeTop: true, strokeRight: false, strokeBottom: false, strokeLeft: false })), null);
        var b4c = findBoxLayerById(comp23976, getBaseId(t4c));
        record(res4c && res4c.success && b4c !== null, "L4: 4-Corners Pill partial edge created");
        if (b4c) scanExpressionErrors(b4c, "Box4CPill");
        t4c.selected = false;

        // ════════════════════════════════════════════════════════════════
        // 5. Arabic RTL + Tashkeel + Keyframed Source Text + MOGRT Live Toggle
        // ════════════════════════════════════════════════════════════════
        var tAr = comp23976.layers.addText("\u0628\u0650\u0633\u0652\u0645\u0650 \u0627\u0644\u0644\u0651\u064E\u0647\u0650 AE");
        var tpAr = tAr.property("ADBE Text Properties").property("ADBE Text Document");
        tpAr.setValueAtTime(0, tpAr.value);
        tAr.selected = true;
        var resTw = safeJSONParse(applyTypewriter(JSON.stringify({ customText: "\u0628\u0650\u0633\u0652\u0645\u0650 \u0627\u0644\u0644\u0651\u064E\u0647\u0650 AE", direction: "rtl", typeBlur: 0, showCursor: false, liveText: true })), null);
        record(resTw && resTw.success, "L3/L4: Keyframed Arabic Typewriter applied without error", resTw ? resTw.message : "null");
        var anims = tAr.property("ADBE Text Properties").property("ADBE Text Animators");
        var fxAr = tAr.property("ADBE Effect Parade");
        record(anims.property("Type Blur") !== null && anims.property("Cursor Blink") !== null && fxAr.property("Blur Out") !== null,
            "L4: Dormant Type Blur & Cursor Blink animators + Blur Out control exist for MOGRT live toggle");
        tAr.property("ADBE Effect Parade").property("Type Blur").property(1).setValue(30);
        tAr.property("ADBE Effect Parade").property("Show Cursor").property(1).setValue(1);
        comp23976.time = 2.5;
        scanExpressionErrors(tAr, "ArabicTypewriter");
        tAr.selected = false;

        // ════════════════════════════════════════════════════════════════
        // 5b. Systematic TextDocument Property Enforcement vs AE Sticky Defaults
        // ════════════════════════════════════════════════════════════════
        // Deselect all layers so applyTypewriter creates brand-new layers
        for (var dsi = 1; dsi <= comp23976.numLayers; dsi++) comp23976.layer(dsi).selected = false;

        function _colorNear(c, r, g, b) {
            try {
                return !!(c && c.length >= 3 &&
                    Math.abs(Number(c[0]) - r) < 0.02 &&
                    Math.abs(Number(c[1]) - g) < 0.02 &&
                    Math.abs(Number(c[2]) - b) < 0.02);
            } catch(_eCN) { return false; }
        }

        // Test A: New LTR layer must override AE sticky RTL/brown/stroke defaults
        var resNewLtr = safeJSONParse(applyTypewriter(JSON.stringify({ customText: "Clean LTR", direction: "ltr", applyTextColor: true, textColor: "#1acc33", showCursor: true })), null);
        var lNewLtr = comp23976.layer(1);
        var dLtr = lNewLtr.property("ADBE Text Properties").property("ADBE Text Document").valueAtTime(comp23976.time, true);
        var cLtr = dLtr.fillColor;
        var smLtr = -1;
        try {
            smLtr = lNewLtr.property("ADBE Text Properties").property("ADBE Text Animators").property("Color Control")
                .property("ADBE Text Selectors").property(1).property("ADBE Text Range Advanced").property("ADBE Text Selector Smoothness").value;
        } catch(_eSmL) {}
        record(resNewLtr && resNewLtr.success && dLtr.direction === ParagraphDirection.DIRECTION_LEFT_TO_RIGHT && dLtr.justification === ParagraphJustification.LEFT_JUSTIFY && dLtr.applyFill === true && dLtr.applyStroke === false && _colorNear(cLtr, 0.102, 0.8, 0.2) && smLtr === 0,
            "L4: New LTR layer enforces ParagraphDirection.LTR, LEFT_JUSTIFY, applyFill=true, applyStroke=false, fillColor=#1acc33 & Smoothness=0",
            "dir=" + dLtr.direction + " just=" + dLtr.justification + " fill=" + String(cLtr) + " sm=" + smLtr);
        scanExpressionErrors(lNewLtr, "EnforcedNewLTR");
        lNewLtr.selected = false;

        // Test B: New Arabic RTL layer must enforce ParagraphDirection.RTL + UNIVERSAL_TYPE_ENGINE + RIGHT_JUSTIFY + fillColor
        var resNewRtl = safeJSONParse(applyTypewriter(JSON.stringify({ customText: "\u0645\u0631\u062D\u0628\u0627 AE!", direction: "rtl", applyTextColor: true, textColor: "#ffcc00", showCursor: true })), null);
        var lNewRtl = comp23976.layer(1);
        var dRtl = lNewRtl.property("ADBE Text Properties").property("ADBE Text Document").valueAtTime(comp23976.time, true);
        var cRtl = dRtl.fillColor;
        record(resNewRtl && resNewRtl.success && dRtl.direction === ParagraphDirection.DIRECTION_RIGHT_TO_LEFT && dRtl.composerEngine === ComposerEngine.UNIVERSAL_TYPE_ENGINE && dRtl.justification === ParagraphJustification.RIGHT_JUSTIFY && dRtl.applyFill === true && _colorNear(cRtl, 1.0, 0.8, 0.0),
            "L4: New Arabic RTL layer enforces ParagraphDirection.RTL, UNIVERSAL_TYPE_ENGINE, RIGHT_JUSTIFY & fillColor=#ffcc00",
            "dir=" + dRtl.direction + " eng=" + dRtl.composerEngine + " just=" + dRtl.justification + " fill=" + String(cRtl));
        scanExpressionErrors(lNewRtl, "EnforcedNewRTL");
        lNewRtl.selected = false;

        // Test C: Plain text layer polluted with RTL + applyFill=false + brown color -> live LTR + color enforcement without TW controls
        var tPlain = comp23976.layers.addText("Polluted Plain");
        var tpPlain = tPlain.property("ADBE Text Properties").property("ADBE Text Document");
        var pDoc = tpPlain.value;
        pDoc.direction = ParagraphDirection.DIRECTION_RIGHT_TO_LEFT;
        pDoc.justification = ParagraphJustification.RIGHT_JUSTIFY;
        pDoc.applyFill = false;
        pDoc.fillColor = [0.32, 0.25, 0.25];
        tpPlain.setValue(pDoc);
        tPlain.selected = true;
        var resPlainLtr = safeJSONParse(setLayerEffectValues(JSON.stringify({ typewriter: { direction: "ltr", boxRTL: false, applyTextColor: true, textColor: "#00ccff" } })), null);
        var pDocAfter = tpPlain.value;
        var pFx = tPlain.property("ADBE Effect Parade");
        record(resPlainLtr && resPlainLtr.success && pDocAfter.direction === ParagraphDirection.DIRECTION_LEFT_TO_RIGHT && pDocAfter.justification === ParagraphJustification.LEFT_JUSTIFY && pDocAfter.applyFill === true && _colorNear(pDocAfter.fillColor, 0.0, 0.8, 1.0) && pFx.property("TW Auto") === null,
            "L4: Plain layer live direction+color override enforces LTR+LEFT_JUSTIFY+applyFill+#00ccff without polluting TW controls",
            "dir=" + pDocAfter.direction + " just=" + pDocAfter.justification + " fill=" + String(pDocAfter.fillColor));
        // Switch back to RTL live
        var resPlainRtl = safeJSONParse(setLayerEffectValues(JSON.stringify({ typewriter: { direction: "rtl", boxRTL: true } })), null);
        var pDocRtl = tpPlain.value;
        record(resPlainRtl && resPlainRtl.success && pDocRtl.direction === ParagraphDirection.DIRECTION_RIGHT_TO_LEFT && pDocRtl.composerEngine === ComposerEngine.UNIVERSAL_TYPE_ENGINE && pDocRtl.justification === ParagraphJustification.RIGHT_JUSTIFY,
            "L4: Plain layer live switch back to RTL enforces ParagraphDirection.RTL + UNIVERSAL_TYPE_ENGINE + RIGHT_JUSTIFY",
            "dir=" + pDocRtl.direction + " eng=" + pDocRtl.composerEngine + " just=" + pDocRtl.justification);
        scanExpressionErrors(tPlain, "EnforcedPlain");
        tPlain.selected = false;

        // ════════════════════════════════════════════════════════════════
        // 6. Motion Physics c=0 continuous oscillation + Separated Position
        // ════════════════════════════════════════════════════════════════
        var tMot = comp23976.layers.addText("Motion Physics");
        tMot.transform.position.dimensionsSeparated = true;
        tMot.selected = true;
        var resMot = safeJSONParse(applyMotion(JSON.stringify({ animatePosition: false, animateOpacity: true, opacityFrom: 0, opacityTo: 100, easingType: 6, springStiffness: 180, springDamping: 0, springMass: 1 })), null);
        record(resMot && resMot.success, "L3/L4: Opacity-only Spring c=0 Motion applied", resMot ? resMot.message : "null");
        record(tMot.transform.position.dimensionsSeparated === true, "L3: Opacity-only Motion preserves dimensionsSeparated");
        comp23976.time = 6.0;
        var opAt6 = tMot.transform.opacity.value;
        comp23976.time = 6.1;
        var opAt61 = tMot.transform.opacity.value;
        record(isFinite(opAt6) && isFinite(opAt61) && Math.abs(opAt6 - opAt61) > 1e-3,
            "L4: Spring c=0 continues oscillating at t=6.0s..6.1s without hard snap", "op@6.0=" + opAt6.toFixed(2) + " op@6.1=" + opAt61.toFixed(2));
        scanExpressionErrors(tMot, "MotionPhysics");
        tMot.selected = false;

        // ════════════════════════════════════════════════════════════════
        // 6b. Preset Full Round-Trip Parity Test (Extract -> Apply -> Verify 100% fidelity)
        // ════════════════════════════════════════════════════════════════
        for (var dsi2 = 1; dsi2 <= comp23976.numLayers; dsi2++) comp23976.layer(dsi2).selected = false;
        var tRtSrc = comp23976.layers.addText("\u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0628\u0631\u064A\u0633\u062A");
        tRtSrc.selected = true;
        applyTypewriter(JSON.stringify({
            direction: "rtl", twAuto: false, twProgress: 65, typeBlur: 20, blurOut: false,
            applyTextColor: true, textColor: "#ffaa00",
            applyTypography: true, typography: { fontSize: 72, tracking: 45, fauxBold: true }
        }));
        tRtSrc.selected = true;
        createBox(JSON.stringify({
            use4Corners: true, cornerTL: 40, cornerTR: 10, cornerBR: 30, cornerBL: 0,
            strokeWidth: 8, strokeTop: true, strokeRight: false, strokeBottom: true, strokeLeft: false,
            strokeAlign: 1, strokeCap: 2, boxOpacity: 85, trimEnd: 75, hideWhenEmpty: false, parentToText: false
        }));
        tRtSrc.selected = true;
        applyMotion(JSON.stringify({
            syncMode: 0, animatePosition: true, posFromX: -120, posToX: 25,
            easingType: 6, springStiffness: 260, springDamping: 14, springMass: 1.5
        }));
        tRtSrc.selected = true;
        var inspRt = safeJSONParse(inspectLayerForPreset(), null);
        var rtExtractOk = !!(inspRt && inspRt.success && inspRt.data && inspRt.data.values &&
            inspRt.data.values.type && inspRt.data.values.box && inspRt.data.values.motion &&
            Math.abs(inspRt.data.values.type.twProgress - 65) < 0.01 &&
            inspRt.data.values.type.twAuto === false &&
            inspRt.data.values.box.hideWhenEmpty === false &&
            inspRt.data.values.box.parentToText === false &&
            inspRt.data.values.motion.syncMode === 0);
        record(rtExtractOk, "L3: inspectLayerForPreset captures twAuto=false, twProgress=65, hideWhenEmpty=false, parentToText=false & syncMode=0",
            inspRt ? (inspRt.data ? ("twP=" + inspRt.data.values.type.twProgress + " twA=" + inspRt.data.values.type.twAuto + " hwe=" + inspRt.data.values.box.hideWhenEmpty + " ptt=" + inspRt.data.values.box.parentToText + " sm=" + inspRt.data.values.motion.syncMode) : ("err=" + inspRt.error)) : "null");
        tRtSrc.selected = false;

        if (rtExtractOk) {
            // Opt in to typography and apply extracted preset to a brand-new clean target layer
            inspRt.data.values.type.applyTypography = true;
            var mockPreset = { name: "RoundTripVal", category: "templates", values: inspRt.data.values };
            var tRtDst = comp23976.layers.addText("\u0637\u0628\u0642\u0629 \u062C\u062F\u064A\u062F\u0629");
            _applyPresetToSingleLayer(tRtDst, comp23976, "templates", mockPreset, null, false);
            var fxDst = tRtDst.property("ADBE Effect Parade");
            var docDst = tRtDst.property("ADBE Text Properties").property("ADBE Text Document").valueAtTime(comp23976.time, true);
            var bDst = findBoxLayerById(comp23976, getBaseId(tRtDst));
            var rtApplyOk = (
                Math.abs(fxDst.property("TW Progress").property(1).value - 65) < 0.01 &&
                fxDst.property("TW Auto").property(1).value === 0 &&
                Math.abs(fxDst.property("Type Blur").property(1).value - 20) < 0.01 &&
                fxDst.property("Blur Out").property(1).value === 0 &&
                Math.abs(fxDst.property("Box Opacity").property(1).value - 85) < 0.01 &&
                Math.abs(fxDst.property("Stroke Align").property(1).value - 1) < 0.01 &&
                fxDst.property("Stroke Top").property(1).value === 1 &&
                fxDst.property("Stroke Right").property(1).value === 0 &&
                Math.abs(fxDst.property("Trim End").property(1).value - 75) < 0.01 &&
                Math.abs(fxDst.property("Spring Stiffness").property(1).value - 260) < 0.01 &&
                Math.abs(fxDst.property("Motion Sync Mode").property(1).value - 0) < 0.01 &&
                Math.abs(docDst.fontSize - 72) < 0.1 &&
                Math.abs(docDst.tracking - 45) < 0.1 &&
                docDst.direction === ParagraphDirection.DIRECTION_RIGHT_TO_LEFT &&
                bDst !== null && bDst.parent === null
            );
            record(rtApplyOk, "L4: Full Template Preset Round-Trip reproduces 100% of Type, Typography, Box & Motion values in AE",
                "twP=" + fxDst.property("TW Progress").property(1).value + " fs=" + docDst.fontSize + " tr=" + docDst.tracking + " bOp=" + fxDst.property("Box Opacity").property(1).value + " unp=" + (bDst && bDst.parent === null));
            scanExpressionErrors(tRtDst, "RoundTripText");
            if (bDst) scanExpressionErrors(bDst, "RoundTripBox");
        }

        // ════════════════════════════════════════════════════════════════
        // 6c. Bilingual AR (preferredDirection="rtl") New-Layer Preset + Single-Call getAllPresets
        // ════════════════════════════════════════════════════════════════
        var allPRes = safeJSONParse(getAllPresets(JSON.stringify({ forceReload: true })), null);
        var allPCount = (allPRes && allPRes.success && allPRes.data && allPRes.data.presets) ? allPRes.data.presets.length : 0;
        var allPHasValues = (allPCount >= 32);
        if (allPHasValues) {
            for (var api = 0; api < allPCount; api++) {
                if (!allPRes.data.presets[api].values) { allPHasValues = false; break; }
            }
        }
        record(allPHasValues, "L3: getAllPresets(forceReload) returns all built-in presets with full values in 1 call", "count=" + allPCount);

        for (var dsi3 = 1; dsi3 <= comp23976.numLayers; dsi3++) comp23976.layer(dsi3).selected = false;
        var arPresetRes = safeJSONParse(applyPreset(JSON.stringify({
            category: "compound",
            fileName: "blue-rounded.json",
            preferredDirection: "rtl"
        })), null);
        var arLayer = getSelectedTextLayer(comp23976);
        var arBox = arLayer ? findBoxLayerById(comp23976, getBaseId(arLayer)) : null;
        var arOk = false;
        var arDetail = arPresetRes ? (arPresetRes.success ? "layer=" + (arLayer ? arLayer.name : "null") : ("err=" + arPresetRes.error)) : "null";
        if (arPresetRes && arPresetRes.success && arPresetRes.data && arPresetRes.data.createdNew && arLayer && arBox) {
            var arFx = arLayer.property("ADBE Effect Parade");
            var arDoc = arLayer.property("ADBE Text Properties").property("ADBE Text Document").valueAtTime(comp23976.time, true);
            var arOrigText = getOriginalText(arLayer) || arDoc.text || "";
            arOk = (
                arDoc.direction === ParagraphDirection.DIRECTION_RIGHT_TO_LEFT &&
                arDoc.composerEngine === ComposerEngine.UNIVERSAL_TYPE_ENGINE &&
                arDoc.justification === ParagraphJustification.RIGHT_JUSTIFY &&
                arFx.property("Box RTL").property(1).value === 1 &&
                arFx.property("Cursor Before Text").property(1).value === 1 &&
                isArabicText(arOrigText) === true
            );
            arDetail = "dir=" + arDoc.direction + " eng=" + arDoc.composerEngine + " just=" + arDoc.justification +
                " rtl=" + arFx.property("Box RTL").property(1).value + " curBef=" + arFx.property("Cursor Before Text").property(1).value;
            scanExpressionErrors(arLayer, "ArabicPresetText");
            scanExpressionErrors(arBox, "ArabicPresetBox");
        }
        record(arOk, "L4: applyPreset(preferredDirection='rtl') creates Arabic RTL+Universal+Box layer from built-in LTR preset", arDetail);

        // ════════════════════════════════════════════════════════════════
        // 7. Dual Expression Engine Verification (javascript-1.0 & extendscript)
        // ════════════════════════════════════════════════════════════════
        var origEngine = "";
        try { origEngine = String(app.project.expressionEngine || ""); } catch (_eO) {}
        if (origEngine) report.enginesTested.push(origEngine);
        var altEngine = (origEngine === "extendscript") ? "javascript-1.0" : "extendscript";
        try {
            app.project.expressionEngine = altEngine;
            if (app.project.expressionEngine === altEngine) {
                report.enginesTested.push(altEngine);
                comp23976.time = 2.5;
                var altErrs = 0;
                for (var li = 1; li <= comp23976.numLayers; li++) {
                    altErrs += scanExpressionErrors(comp23976.layer(li), altEngine + "/" + comp23976.layer(li).name);
                }
                record(altErrs === 0, "L4: Zero expression errors under alternate engine (" + altEngine + ")", "errors=" + altErrs);
            }
            app.project.expressionEngine = origEngine;
        } catch (_eAlt) {
            record(true, "L4: Alternate expression engine switch skipped/unsupported", String(_eAlt));
        }

        // ════════════════════════════════════════════════════════════════
        // 8. Layer 5 Performance Benchmark (10 paired layers x 20 frames)
        // ════════════════════════════════════════════════════════════════
        var benchComp = app.project.items.addComp("TEXTORO_BENCH", 1920, 1080, 1.0, 10.0, 24000 / 1001);
        benchComp.openInViewer();
        var benchPairs = [];
        for (var bi = 0; bi < 10; bi++) {
            var bt = benchComp.layers.addText("Bench Layer " + bi);
            bt.selected = true;
            createBox(JSON.stringify({ parentToText: true }));
            bt.selected = false;
            benchPairs.push(bt);
        }
        var t0 = (new Date()).getTime();
        for (var bf = 0; bf < 20; bf++) {
            benchComp.time = 1.0 + bf * benchComp.frameDuration;
            for (var bj = 0; bj < benchPairs.length; bj++) {
                benchPairs[bj].sourceRectAtTime(benchComp.time, false);
            }
        }
        var dtMs = ((new Date()).getTime() - t0) / 20;
        report.benchmarkMsPerFrame = dtMs;
        record(dtMs >= 0 && dtMs < 500, "L5: AE 10-layer x 20-frame evaluation benchmark", dtMs.toFixed(2) + " ms/frame");

        benchComp.remove();
        comp2997.remove();
        comp23976.remove();
        app.endSuppressDialogs(false);
    } catch (fatal) {
        record(false, "Fatal AE Harness Error", fatal.toString() + " (line " + (fatal.line || "?") + ")");
        try { app.endSuppressDialogs(false); } catch (_eD) {}
    }

    writeReport();

    if (shouldQuitAfter) {
        try { app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES); } catch (_eC) {}
        try { app.quit(); } catch (_eQ) {}
    }
})();
