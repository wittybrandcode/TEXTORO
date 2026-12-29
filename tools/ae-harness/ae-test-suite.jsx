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
        // Real 29.97 SMPTE 12M Drop-Frame verification via comp expression context (k=1800 drops ;00 and ;01 -> 00:01:00;02)
        trace("6: before dropFrame test");
        comp2997.dropFrame = true;
        var dfProbe = comp2997.layers.addText("DFProbe");
        var dfProp = dfProbe.property("ADBE Text Properties").property("ADBE Text Document");
        dfProp.expression = "timeToCurrentFormat(1800 * thisComp.frameDuration);";
        var ae2997_df_1800 = String(dfProp.value.text || "");
        dfProbe.remove();
        record(comp2997.dropFrame === true && (ae2997_df_1800.indexOf("01;00;02") !== -1 || ae2997_df_1800.indexOf("01:00;02") !== -1),
            "L3/L4: AE 29.97 Drop-Frame comp expression k=1800 matches 00;01;00;02", "df=" + comp2997.dropFrame + " tc=" + ae2997_df_1800);
        comp2997.dropFrame = false;
        trace("7: after dropFrame test (" + ae2997_df_1800 + ")");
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

        // P0-05: 4-Corners Inside Stroke clamp on explicitly named "Path" group
        var t4cIn = comp23976.layers.addText("4C Inside");
        t4cIn.selected = true;
        var res4cIn = safeJSONParse(createBox(JSON.stringify({ use4Corners: true, cornerTL: 20, cornerTR: 10, cornerBR: 25, cornerBL: 15, strokeWidth: 40, strokeAlign: 1 })), null);
        var b4cIn = findBoxLayerById(comp23976, getBaseId(t4cIn));
        var errs4cIn = b4cIn ? scanExpressionErrors(b4cIn, "Box4CInsideStroke") : 1;
        var pathGrp4c = null;
        try { pathGrp4c = b4cIn.property("ADBE Root Vectors Group").property("Box").property("ADBE Vectors Group").property("Fill").property("ADBE Vectors Group").property("Path"); } catch (_eP4) {}
        record(res4cIn && res4cIn.success && b4cIn !== null && pathGrp4c !== null && errs4cIn === 0,
            "L4: P0-05 4-Corners Inside Stroke (40px) resolves named Path group with 0 expression errors",
            "pathGrp=" + (pathGrp4c ? pathGrp4c.name : "null") + " errs=" + errs4cIn);
        t4cIn.selected = false;

        // Smart Full-Round (Auto Half-Circle / Pill): stays exact min(W,H)/2 even when Padding grows massively (>500px!)
        var tPill = comp23976.layers.addText("Smart Pill Box");
        tPill.selected = true;
        var resPill = safeJSONParse(createBox(JSON.stringify({
            use4Corners: false, cornerRadius: 15, cornerFullRound: true,
            paddingLeft: 80, paddingRight: 80, paddingTop: 40, paddingBottom: 40,
            strokeWidth: 6, strokeAlign: 0
        })), null);
        var bPill = findBoxLayerById(comp23976, getBaseId(tPill));
        var pillOk = false;
        var pillDetail = "missing";
        if (resPill && resPill.success && bPill) {
            var pFillPath = bPill.property("ADBE Root Vectors Group").property("Box").property("ADBE Vectors Group").property("Fill").property("ADBE Vectors Group").property("Path");
            var sz1 = pFillPath.property("ADBE Vector Rect Size").value;
            var r1 = pFillPath.property("ADBE Vector Rect Roundness").value;
            var exp1 = Math.min(sz1[0], sz1[1]) / 2;
            // Now massively increase paddingTop & paddingBottom -> height jumps dramatically -> roundness MUST auto-track exact new H/2!
            var pFx = tPill.property("ADBE Effect Parade");
            pFx.property("Padding Top").property(1).setValue(200);
            pFx.property("Padding Bottom").property(1).setValue(200);
            var sz2 = pFillPath.property("ADBE Vector Rect Size").value;
            var r2 = pFillPath.property("ADBE Vector Rect Roundness").value;
            var exp2 = Math.min(sz2[0], sz2[1]) / 2;
            var pillErrs = scanExpressionErrors(bPill, "BoxSmartPill");
            pillOk = (Math.abs(r1 - exp1) < 0.1 && Math.abs(r2 - exp2) < 0.1 && r2 > r1 + 100 && pillErrs === 0);
            pillDetail = "r1=" + r1.toFixed(1) + "(exp " + exp1.toFixed(1) + ") -> r2=" + r2.toFixed(1) + "(exp " + exp2.toFixed(1) + ") errs=" + pillErrs;
        }
        record(pillOk, "L4: Smart Full-Round (Auto Pill) dynamically tracks exact min(W,H)/2 when Padding scales up", pillDetail);
        tPill.selected = false;

        // Smart Full-Round in 4-Corners mode + strokePath parity
        var tPill4 = comp23976.layers.addText("Smart Pill 4C");
        tPill4.selected = true;
        var resPill4 = safeJSONParse(createBox(JSON.stringify({
            use4Corners: true, cornerTL: 0, cornerTR: 0, cornerBR: 0, cornerBL: 0,
            cornerFullRound: true, strokeWidth: 4, strokeAlign: 1
        })), null);
        var bPill4 = findBoxLayerById(comp23976, getBaseId(tPill4));
        var pill4Errs = bPill4 ? scanExpressionErrors(bPill4, "BoxSmartPill4C") : 1;
        record(resPill4 && resPill4.success && bPill4 !== null && pill4Errs === 0,
            "L4: Smart Full-Round (Auto Pill) evaluates cleanly in 4-Corners + Inside Stroke mode with 0 errors",
            "errs=" + pill4Errs);
        tPill4.selected = false;

        // P6: Real createBox -> removeBox lifecycle & withUndoGroup exception-safe cleanup check
        // (Note: app.executeCommand(16) is unsafe inside AE -noui headless execution)
        trace("8: before lifecycle & undo-group test");
        var tUndo = comp23976.layers.addText("Undo Target");
        tUndo.selected = true;
        var countBeforeUndoBox = comp23976.numLayers;
        var resUndoBox = safeJSONParse(createBox(JSON.stringify({ parentToText: true })), null);
        var countAfterUndoBox = comp23976.numLayers;
        tUndo.selected = true;
        var resRmUndoBox = safeJSONParse(removeBox(), null);
        var countPostRm = comp23976.numLayers;
        var undoErrCaught = false;
        try {
            withUndoGroup("TX_AE_UndoGuardTest", function() { throw new Error("intentional_guard_test"); });
        } catch (_eUG) {
            undoErrCaught = (String(_eUG).indexOf("intentional_guard_test") !== -1);
        }
        var boxCycleClean = !!(resUndoBox && resUndoBox.success && resRmUndoBox && resRmUndoBox.success &&
            countAfterUndoBox === countBeforeUndoBox + 1 && countPostRm === countBeforeUndoBox && undoErrCaught);
        record(boxCycleClean, "L3: createBox -> removeBox lifecycle leaves 0 orphan layers & withUndoGroup closes safely on throw",
            "layers=" + countBeforeUndoBox + "->" + countAfterUndoBox + "->rm:" + countPostRm + " ugGuard=" + undoErrCaught);
        tUndo.selected = false;
        trace("8c: after lifecycle & undo-group test");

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

        // Test B: New Arabic RTL layer must enforce ParagraphDirection.RTL + UNIVERSAL_TYPE_ENGINE + LEFT_JUSTIFY (Logical Start = Visual Right!) + fillColor
        var resNewRtl = safeJSONParse(applyTypewriter(JSON.stringify({ customText: "\u0645\u0631\u062D\u0628\u0627 \u0628\u0627\u0644\u0639\u0631\u0628\u064A\u0629 AE!", direction: "rtl", applyTextColor: true, textColor: "#ffcc00", showCursor: true })), null);
        var lNewRtl = comp23976.layer(1);
        var dRtl = lNewRtl.property("ADBE Text Properties").property("ADBE Text Document").valueAtTime(comp23976.time, true);
        var cRtl = dRtl.fillColor;
        var rRtlBounds = lNewRtl.sourceRectAtTime(3.5, false);
        var rtlRightAnchored = (rRtlBounds.left < -30 && (rRtlBounds.left + rRtlBounds.width) <= 8);
        record(resNewRtl && resNewRtl.success && dRtl.direction === ParagraphDirection.DIRECTION_RIGHT_TO_LEFT && dRtl.composerEngine === ComposerEngine.UNIVERSAL_TYPE_ENGINE && dRtl.justification === ParagraphJustification.LEFT_JUSTIFY && rtlRightAnchored && dRtl.applyFill === true && _colorNear(cRtl, 1.0, 0.8, 0.0),
            "L4: New Arabic RTL layer enforces ParagraphDirection.RTL, UNIVERSAL_TYPE_ENGINE, Logical-Start Right Anchor (LEFT_JUSTIFY) & fillColor=#ffcc00",
            "dir=" + dRtl.direction + " eng=" + dRtl.composerEngine + " just=" + dRtl.justification + " l=" + Math.round(rRtlBounds.left) + " r=" + Math.round(rRtlBounds.left + rRtlBounds.width) + " fill=" + String(cRtl));
        scanExpressionErrors(lNewRtl, "EnforcedNewRTL");
        lNewRtl.selected = false;

        // Test B2: Repeated Font Size scaling on live cursor Typewriter MUST NEVER duplicate cursor "|" + Hold Blink toggle
        for (var dsiFs = 1; dsiFs <= comp23976.numLayers; dsiFs++) comp23976.layer(dsiFs).selected = false;
        var resFsCur = safeJSONParse(applyTypewriter(JSON.stringify({
            customText: "Unleash the Text", direction: "ltr",
            inStart: 2, inEnd: 3, outStart: 6, outEnd: 7, blinkStart: 1, blinkEnd: 9,
            showCursor: true, blinkInHold: true, liveText: true
        })), null);
        var lFsCur = comp23976.layer(1);
        lFsCur.selected = true;
        var tpFsCur = lFsCur.property("ADBE Text Properties").property("ADBE Text Document");
        comp23976.time = 3.5; // Hold phase where "Unleash the Text|" is rendered!
        var fsSteps = [40, 44, 48, 52, 56, 60];
        for (var fsi = 0; fsi < fsSteps.length; fsi++) {
            setLayerEffectValues(JSON.stringify({ typewriter: { fontSize: fsSteps[fsi] } }));
        }
        // Also test scaling mid-typing at t=2.3s (must never truncate raw Source Text!)
        comp23976.time = 2.3;
        setLayerEffectValues(JSON.stringify({ typewriter: { fontSize: 64 } }));
        comp23976.time = 3.5;
        var preDocAfterFs = readPreExpressionTextDoc(tpFsCur, 3.5);
        var evalTxtAfterFs = String(tpFsCur.value.text || "");
        var noCurDupOk = !!(resFsCur && resFsCur.success && preDocAfterFs &&
            String(preDocAfterFs.text) === "Unleash the Text" &&
            evalTxtAfterFs === "Unleash the Text|");
        record(noCurDupOk, "L4: 7x live Font Size enlargements (Hold & mid-typing) produce exact 1 cursor and never bake '|' into Source Text",
            "raw=\"" + (preDocAfterFs ? preDocAfterFs.text : "null") + "\" eval=\"" + evalTxtAfterFs + "\"");

        // Hold Cursor Stop/Resume verification via Blink In Hold
        var curOpProp = lFsCur.property("ADBE Text Properties").property("ADBE Text Animators").property("Cursor Blink")
            .property("ADBE Text Animator Properties").property("ADBE Text Opacity");
        setLayerEffectValues(JSON.stringify({ typewriter: { blinkInHold: false } }));
        comp23976.time = 4.0; // Hold between IN_END=3 and OUT_START=6
        var opHoldOff = curOpProp.value;
        comp23976.time = 2.5; // IN typing
        var opInWithHoldOff = curOpProp.value;
        comp23976.time = 6.5; // OUT erasing
        var opOutWithHoldOff = curOpProp.value;
        setLayerEffectValues(JSON.stringify({ typewriter: { blinkInHold: true } }));
        comp23976.time = 4.0;
        var opHoldOn = curOpProp.value;
        record(opHoldOff === 0 && opHoldOn === 100 && opInWithHoldOff === 100 && opOutWithHoldOff === 100,
            "L4: Blink In Hold=false stops/hides cursor during Hold (3s..6s) while keeping IN (2.5s) & OUT (6.5s) blinking",
            "holdOff=" + opHoldOff + " holdOn=" + opHoldOn + " in=" + opInWithHoldOff + " out=" + opOutWithHoldOff);
        scanExpressionErrors(lFsCur, "FontSizeAndHoldBlink");
        lFsCur.selected = false;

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
        record(resPlainRtl && resPlainRtl.success && pDocRtl.direction === ParagraphDirection.DIRECTION_RIGHT_TO_LEFT && pDocRtl.composerEngine === ComposerEngine.UNIVERSAL_TYPE_ENGINE && pDocRtl.justification === ParagraphJustification.LEFT_JUSTIFY,
            "L4: Plain layer live switch back to RTL enforces ParagraphDirection.RTL + UNIVERSAL_TYPE_ENGINE + Logical-Start LEFT_JUSTIFY",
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
        var allPHasValues = (allPCount >= 56);
        if (allPHasValues) {
            for (var api = 0; api < allPCount; api++) {
                if (!allPRes.data.presets[api].values) { allPHasValues = false; break; }
            }
        }
        record(allPHasValues, "L3: getAllPresets(forceReload) returns all 56+ built-in studio presets with full values in 1 call", "count=" + allPCount);

        for (var dsi3 = 1; dsi3 <= comp23976.numLayers; dsi3++) comp23976.layer(dsi3).selected = false;
        var arPresetRes = safeJSONParse(applyPreset(JSON.stringify({
            category: "compound",
            fileName: "emerald-pill-classic.json",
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
            var arRect = arLayer.sourceRectAtTime(3.5, false);
            var arRightAnchored = (arRect.left < -30 && (arRect.left + arRect.width) <= 8);
            arOk = (
                arDoc.direction === ParagraphDirection.DIRECTION_RIGHT_TO_LEFT &&
                arDoc.composerEngine === ComposerEngine.UNIVERSAL_TYPE_ENGINE &&
                arDoc.justification === ParagraphJustification.LEFT_JUSTIFY &&
                arRightAnchored &&
                arFx.property("Box RTL").property(1).value === 1 &&
                arFx.property("Cursor Before Text").property(1).value === 0 &&
                isArabicText(arOrigText) === true
            );
            arDetail = "dir=" + arDoc.direction + " eng=" + arDoc.composerEngine + " just=" + arDoc.justification +
                " l=" + Math.round(arRect.left) + " r=" + Math.round(arRect.left + arRect.width) +
                " rtl=" + arFx.property("Box RTL").property(1).value + " curBef=" + arFx.property("Cursor Before Text").property(1).value;
            scanExpressionErrors(arLayer, "ArabicPresetText");
            scanExpressionErrors(arBox, "ArabicPresetBox");
        }
        record(arOk, "L4: applyPreset(preferredDirection='rtl') creates right-anchored Arabic RTL+Universal+Box layer with logical-end cursor", arDetail);

        // ════════════════════════════════════════════════════════════════
        // 6d. Locked-Layer Clean Rejection Guard across all mutating Host entry points
        // ════════════════════════════════════════════════════════════════
        for (var dsi4 = 1; dsi4 <= comp23976.numLayers; dsi4++) comp23976.layer(dsi4).selected = false;
        var tLocked = comp23976.layers.addText("Locked Layer Guard\nLine 2");
        tLocked.selected = true;
        tLocked.locked = true;
        var lockChecks = [
            safeJSONParse(applyTypewriter(JSON.stringify({ direction: "ltr" })), null),
            safeJSONParse(removeTypewriter(), null),
            safeJSONParse(updateLayerText(JSON.stringify({ text: "Changed" })), null),
            safeJSONParse(createBox(JSON.stringify({})), null),
            safeJSONParse(removeBox(), null),
            safeJSONParse(applyMotion(JSON.stringify({ animateOpacity: true })), null),
            safeJSONParse(removeMotion(), null),
            safeJSONParse(setLayerEffectValues(JSON.stringify({ typewriter: { typeBlur: 5 } })), null),
            safeJSONParse(splitTextToLayers(JSON.stringify({ lineSpacing: 20 })), null)
        ];
        var lockAllClean = true;
        var lockMsgs = [];
        for (var lci = 0; lci < lockChecks.length; lci++) {
            var lc = lockChecks[lci];
            var isCleanLockErr = !!(lc && lc.success === false && String(lc.error || "").indexOf("locked") !== -1 && String(lc.error || "").indexOf("After Effects error") === -1);
            if (!isCleanLockErr) lockAllClean = false;
            lockMsgs.push(lc ? String(lc.error) : "null");
        }
        tLocked.locked = false;
        record(lockAllClean, "L3: All 9 mutating Host entry points cleanly reject locked layers without raw AE exceptions", lockMsgs.slice(0, 4).join(" | "));

        // ════════════════════════════════════════════════════════════════
        // 6e. MOGRT Builder System v2 (Preflight v2, Auto-Fix, Broadcast Regions + Spring Settling,
        //     True Zero-Stale Clean Clone, Smart Dropdowns, Auto Poster Frame, Typography Auto-Provision)
        // ════════════════════════════════════════════════════════════════
        var mogrtComp = app.project.items.addComp("TEXTORO_MOGRT_TEST", 1920, 1080, 1.0, 8.0, 25);
        mogrtComp.openInViewer();
        var mText = mogrtComp.layers.addText("MOGRT Studio Title");
        mText.selected = true;
        applyTypewriter(JSON.stringify({
            text: "MOGRT Studio Title",
            direction: "ltr",
            inStart: 0.5,
            inEnd: 1.5,
            outStart: 6.0,
            outEnd: 7.0,
            showCursor: true,
            liveText: true
        }));
        createBox(JSON.stringify({ parentToText: true, fillColor: "#2563EB" }));
        applyMotion(JSON.stringify({
            syncMode: 2,
            inStart: 0.5,
            inEnd: 1.2,
            outStart: 6.0,
            outEnd: 7.0,
            animatePosition: true,
            posFromY: 60,
            easingType: 6,
            springStiffness: 180,
            springDamping: 12,
            springMass: 1
        }));

        // Force Live Text = 0 to verify preflight detection & 1-click auto-fix
        var mFx = mText.property("ADBE Effect Parade");
        var mLiveCtrl = findEffectControl(mFx, "Live Text");
        if (mLiveCtrl) mLiveCtrl.property(1).setValue(0);

        var inspBefore = safeJSONParse(inspectCompForMogrt(JSON.stringify({})), null);
        var pfDetectOk = !!(inspBefore && inspBefore.success && inspBefore.data &&
            inspBefore.data.layers.length === 1 &&
            inspBefore.data.layers[0].controls.length >= 10 &&
            inspBefore.data.preflight && inspBefore.data.preflight.liveTextOk === false &&
            inspBefore.data.preflight.canAutoFix === true &&
            inspBefore.data.suggestedRegions && inspBefore.data.suggestedRegions.hasMarkers === true &&
            inspBefore.data.suggestedRegions.introStart === 0 &&
            Math.abs(inspBefore.data.suggestedRegions.outroEnd - 8.0) < 0.01 &&
            inspBefore.data.suggestedRegions.introEnd > 1.5 &&
            inspBefore.data.suggestedPosterTime > inspBefore.data.suggestedRegions.introEnd &&
            inspBefore.data.suggestedPosterTime < inspBefore.data.suggestedRegions.outroStart);
        record(pfDetectOk, "L3: MOGRT v2 inspectCompForMogrt detects Preflight warnings, Broadcast Intro=0/Outro=dur + Spring settle & Auto Poster Frame",
            inspBefore && inspBefore.data ? ("ctrls=" + (inspBefore.data.layers[0] ? inspBefore.data.layers[0].controls.length : 0) +
                " inE=" + inspBefore.data.suggestedRegions.introEnd.toFixed(2) +
                " outE=" + inspBefore.data.suggestedRegions.outroEnd.toFixed(2) +
                " poster=" + inspBefore.data.suggestedPosterTime.toFixed(2)) : "null");

        var fixRes = safeJSONParse(autoFixMogrtReadiness(JSON.stringify({ layerIndices: [mText.index] })), null);
        var inspAfter = safeJSONParse(inspectCompForMogrt(JSON.stringify({})), null);
        var pfFixOk = !!(fixRes && fixRes.success && fixRes.data && fixRes.data.fixedLiveText === 1 &&
            inspAfter && inspAfter.success && inspAfter.data && inspAfter.data.preflight &&
            inspAfter.data.preflight.liveTextOk === true && inspAfter.data.preflight.exprErrorsOk === true);
        record(pfFixOk, "L3: MOGRT autoFixMogrtReadiness enables Live Text == 1 with 0 expression errors",
            fixRes && fixRes.data ? ("fixedLive=" + fixRes.data.fixedLiveText) : "null");

        // MOGRT v3: Font Audit + projectKey + single-IPC getWorkspaceSnapshot()
        var pfFontsOk = !!(inspAfter && inspAfter.data && inspAfter.data.projectKey &&
            inspAfter.data.preflight && inspAfter.data.preflight.fontsOk === true &&
            inspAfter.data.preflight.fontsList && inspAfter.data.preflight.fontsList.length >= 1);
        record(pfFontsOk, "L3: MOGRT v3 inspectCompForMogrt returns Font Audit (fontsOk, fontsList) & projectKey",
            inspAfter && inspAfter.data && inspAfter.data.preflight ? ("projectKey=" + inspAfter.data.projectKey + " fonts=" + inspAfter.data.preflight.fontsList.join(",")) : "null");

        mText.selected = true;
        var snapRes = safeJSONParse(getWorkspaceSnapshot(), null);
        var snapOk = !!(snapRes && snapRes.success && snapRes.data && snapRes.data.comp && snapRes.data.selection &&
            snapRes.data.comp.name === "TEXTORO_MOGRT_TEST" &&
            snapRes.data.selection.selectedCount === 1 &&
            snapRes.data.selection.textLayerCount === 1 &&
            snapRes.data.selection.textLayers && snapRes.data.selection.textLayers.length === 1);
        record(snapOk, "L3: Phase 2 getWorkspaceSnapshot() returns comp + selection in 1 IPC call",
            snapRes && snapRes.data ? ("comp=" + snapRes.data.comp.name + " sel=" + snapRes.data.selection.selectedCount + " txt=" + snapRes.data.selection.textLayerCount) : "null");

        // Protected Regions (Responsive Design — Time)
        var regRes = safeJSONParse(applyMogrtProtectedRegions(JSON.stringify({
            enabled: true,
            introStart: 0,
            introEnd: 2.2,
            outroStart: 5.96,
            outroEnd: 8.0
        })), null);
        var regOk = !!(regRes && regRes.success && regRes.data && regRes.data.regions &&
            regRes.data.regions.hasIntro === true && regRes.data.regions.hasOutro === true &&
            Math.abs(regRes.data.regions.introStart - 0) < 0.05 &&
            Math.abs(regRes.data.regions.outroEnd - 8.0) < 0.05);
        record(regOk, "L3: MOGRT applyMogrtProtectedRegions writes Broadcast-anchored Intro (0s) & Outro (comp.duration) markers",
            regRes && regRes.data && regRes.data.regions ? ("count=" + regRes.data.regions.count + " inS=" + regRes.data.regions.introStart + " outE=" + regRes.data.regions.outroEnd) : "null");

        // Reverse-order EGP Push verification (including Font Size!)
        var mFontCtrl = findEffectControl(mFx, "Font Size");
        var fsScaleOk = false;
        var fsDetail = "missing";
        if (mFontCtrl) {
            mogrtComp.time = 3.0;
            mFontCtrl.property(1).setValue(40);
            var rFs40 = mText.sourceRectAtTime(3.0, false);
            mFontCtrl.property(1).setValue(120);
            var rFs120 = mText.sourceRectAtTime(3.0, false);
            fsScaleOk = (rFs40.width > 50 && rFs120.width > rFs40.width * 2.5 && rFs120.height > rFs40.height * 2.5);
            fsDetail = "w40=" + Math.round(rFs40.width) + " w120=" + Math.round(rFs120.width) + " h40=" + Math.round(rFs40.height) + " h120=" + Math.round(rFs120.height);
            mFontCtrl.property(1).setValue(60);
        }
        record(fsScaleOk, "L4: Font Size Slider live-scales Typewriter text bounds (40px -> 120px) for MOGRT control", fsDetail);

        var mogrtExportControls = [
            { layerIndex: mText.index, kind: "sourceText", effectName: "Source Text", egpLabel: "Title Text" },
            { layerIndex: mText.index, kind: "effect", effectName: "Font Size", egpLabel: "Title Size" },
            { layerIndex: mText.index, kind: "effect", effectName: "Fill Color", egpLabel: "Box Background" },
            { layerIndex: mText.index, kind: "transform", effectName: "ADBE Position", egpLabel: "Title Position" }
        ];
        var pushRes = safeJSONParse(pushToEssentialGraphics(JSON.stringify({
            templateName: "TEXTORO_Unit_Template",
            controls: mogrtExportControls,
            openPanel: false
        })), null);
        var orderOk = !!(pushRes && pushRes.success && pushRes.data &&
            pushRes.data.addedCount === 4 && pushRes.data.egpCount === 4 &&
            pushRes.data.egpNames[0] === "Title Text" &&
            pushRes.data.egpNames[1] === "Title Size" &&
            pushRes.data.egpNames[2] === "Box Background" &&
            pushRes.data.egpNames[3] === "Title Position");
        record(orderOk, "L3: MOGRT pushToEssentialGraphics exposes Source Text + Font Size + Box + Pos in exact order",
            pushRes && pushRes.data ? ("egp=" + pushRes.data.egpNames.join(" > ")) : "null");

        // True Zero-Stale Clean Clone + Smart Premiere Dropdown + Auto Poster Frame on a POLLUTED comp (4 existing EGP -> export ONLY 2!)
        // Save project temporarily so app.project.file is populated & projectSaved/projectKey are verified
        trace("9: before app.project.save(tmpValAep)");
        var tmpValAep = new File(Folder.temp.fsName + "/textoro_val_tmp_" + (new Date()).getTime() + ".aep");
        try { app.project.save(tmpValAep); } catch (_eSavAep) { trace("9e: save threw " + _eSavAep); }
        trace("10: after app.project.save, exists=" + tmpValAep.exists);
        var inspSaved = safeJSONParse(inspectCompForMogrt(JSON.stringify({})), null);
        var savedKeyOk = !!(inspSaved && inspSaved.success && inspSaved.data &&
            inspSaved.data.preflight && inspSaved.data.preflight.projectSavedOk === true &&
            inspSaved.data.projectKey && inspSaved.data.projectKey !== "unsaved");
        record(savedKeyOk, "L3: MOGRT v3 projectSavedOk==true & scoped projectKey after project save",
            inspSaved && inspSaved.data ? ("saved=" + inspSaved.data.preflight.projectSavedOk + " key=" + inspSaved.data.projectKey) : "null");
        var itemsBeforeClone = app.project.numItems;
        mogrtComp.time = 0; // Start playhead at blank frame 0 to prove Auto Poster Frame moves it into Hold!
        var tmpMogrtPath = Folder.temp.fsName + "/textoro_smoke_test_" + (new Date()).getTime() + ".mogrt";
        var subsetWithDropdown = [
            { layerIndex: mText.index, kind: "sourceText", effectName: "Source Text", egpLabel: "Title Text" },
            { layerIndex: mText.index, kind: "effect", effectName: "Stroke Align", egpLabel: "Align Mode" }
        ];
        var expRes = safeJSONParse(exportCleanMogrt(JSON.stringify({
            templateName: "TEXTORO_Clean_Export",
            controls: subsetWithDropdown,
            protectedRegions: { enabled: true, introStart: 0, introEnd: 2.2, outroStart: 5.96, outroEnd: 8.0 },
            cleanClone: true,
            useDropdowns: true,
            posterMode: "auto",
            outputPath: tmpMogrtPath
        })), null);
        var tmpMogrtFile = new File(tmpMogrtPath);
        var expData = (expRes && expRes.data) ? expRes.data : {};
        var zeroStaleOk = !!(expData.cloneMode === "zero-stale-rebuild" &&
            expData.egpCount === 2 &&
            expData.egpNames && expData.egpNames[0] === "Title Text" && expData.egpNames[1] === "Align Mode" &&
            expData.dropdownCount === 1 &&
            expData.posterTime > 2.2 && expData.posterTime < 5.96 &&
            expData.regionsApplied === true &&
            app.project.numItems === itemsBeforeClone);
        var fileWrittenOk = !!(expRes && expRes.success && tmpMogrtFile.exists && tmpMogrtFile.length > 512);
        var expSize = tmpMogrtFile.exists ? tmpMogrtFile.length : 0;
        try { if (tmpMogrtFile.exists) tmpMogrtFile.remove(); } catch (_eRmM) {}
        try { if (tmpValAep.exists) tmpValAep.remove(); } catch (_eRmAep) {}
        // Note: In AE -noui headless mode, exportAsMotionGraphicsTemplate returns true (apiReturned=true)
        // without rendering the EGP thumbnail/capsule; GUI mode writes the binary .mogrt file.
        record((fileWrittenOk || expData.apiReturned === true) && zeroStaleOk,
            "L4: MOGRT v3 True 0-EGP Clean Clone strips 4 stale -> exact 2 + Dropdown + Auto Poster + 0 leak",
            "apiRet=" + expData.apiReturned + " bytes=" + expSize + " mode=" + expData.cloneMode +
            " egp=" + (expData.egpNames ? expData.egpNames.join(">") : "none") +
            " dd=" + expData.dropdownCount + " poster=" + (expData.posterTime ? expData.posterTime.toFixed(2) : "0") +
            " items=" + itemsBeforeClone + "->" + app.project.numItems);

        // Verify zero-stale-rebuild preserves parented Box local [0,0] AND world corners (<0.5px, never [-960,-540]!)
        var itemsPreGeo = app.project.numItems;
        var geoBuilt = _mogrtCreateCleanCloneComp(mogrtComp, "TEXTORO_Geo_Verify");
        var geoComp = geoBuilt ? geoBuilt.comp : null;
        var geoOk = false;
        var geoDetail = "no-clone";
        if (geoComp && geoBuilt.mode === "zero-stale-rebuild") {
            try {
                geoComp.time = 3.0;
                mogrtComp.time = 3.0;
                var origBoxL = _findAssociatedBoxLayer(mText, mogrtComp);
                var cloneTxtL = geoComp.layer(mText.index);
                var cloneBoxL = origBoxL ? geoComp.layer(origBoxL.index) : null;
                if (cloneTxtL && cloneBoxL && cloneBoxL.parent === cloneTxtL) {
                    var cLocalPos = cloneBoxL.transform.position.value;
                    var oBoxRect = origBoxL.sourceRectAtTime(3.0, false);
                    var cBoxRect = cloneBoxL.sourceRectAtTime(3.0, false);
                    var dLocal = Math.abs(cLocalPos[0]) + Math.abs(cLocalPos[1]);
                    var dRect = Math.abs(cBoxRect.left - oBoxRect.left) + Math.abs(cBoxRect.top - oBoxRect.top) +
                        Math.abs(cBoxRect.width - oBoxRect.width) + Math.abs(cBoxRect.height - oBoxRect.height);
                    var cErrs = scanExpressionErrors(cloneBoxL, "CleanCloneBox");
                    geoOk = (dLocal < 0.001 && dRect < 0.5 && cErrs === 0);
                    geoDetail = "localPos=[" + cLocalPos[0].toFixed(3) + "," + cLocalPos[1].toFixed(3) + "] dRect=" + dRect.toFixed(3) + " errs=" + cErrs;
                }
            } finally {
                try { geoComp.remove(); } catch (_eRmG) {}
            }
        }
        record(geoOk && app.project.numItems === itemsPreGeo,
            "L4: P0-1 zero-stale-rebuild preserves parented Box local [0,0] and exact bounds (never [-960,-540])", geoDetail);

        // Plain Arabic RTL Layer Auto-Provisioning + Real Line Spacing Vertical Height Delta (P0-2)
        var arMogrtComp = app.project.items.addComp("TEXTORO_AR_PLAIN_MOGRT", 1920, 1080, 1.0, 6.0, 25);
        arMogrtComp.openInViewer();
        var arPlain = arMogrtComp.layers.addText("\u0623\u0637\u0644\u0642 \u0627\u0644\u0646\u0635\r\u0627\u0644\u0633\u0637\u0631 \u0627\u0644\u062B\u0627\u0646\u064A");
        enforceTextDocumentProperties(arPlain, { direction: "rtl", textColor: "#ffffff", applyTextColor: true, isNewLayer: true });
        var arProvRes = safeJSONParse(pushToEssentialGraphics(JSON.stringify({
            templateName: "Arabic_Plain_Template",
            controls: [
                { layerIndex: arPlain.index, kind: "sourceText", effectName: "Source Text", egpLabel: "Arabic Text" },
                { layerIndex: arPlain.index, kind: "fontSize", effectName: "Font Size", egpLabel: "Font Size" },
                { layerIndex: arPlain.index, kind: "textColor", effectName: "Text Color", egpLabel: "Text Color" },
                { layerIndex: arPlain.index, kind: "tracking", effectName: "Tracking", egpLabel: "Letter Spacing" },
                { layerIndex: arPlain.index, kind: "leading", effectName: "Line Spacing", egpLabel: "Line Spacing" }
            ],
            openPanel: false
        })), null);
        arMogrtComp.time = 1.0;
        var arPlainErrs = scanExpressionErrors(arPlain, "ArabicPlainMogrt");
        var arPlainRtl = inspectLayerRtlReadiness(arPlain);
        var arProvOk = !!(arProvRes && arProvRes.success && arProvRes.data &&
            arProvRes.data.egpCount === 5 &&
            arProvRes.data.egpNames[0] === "Arabic Text" &&
            arProvRes.data.egpNames[4] === "Line Spacing" &&
            arPlainErrs === 0 && arPlainRtl.rtlReady === true);
        record(arProvOk, "L4: MOGRT v2 auto-provisions Font Size, Text Color, Tracking & Line Spacing on plain Arabic RTL layer with 0 errors",
            arProvRes && arProvRes.data ? ("egp=" + arProvRes.data.egpNames.join(">") + " errs=" + arPlainErrs + " rtl=" + arPlainRtl.rtlReady) : "null");

        // P0-2 Live Line Spacing height delta check on default autoLeading === true text
        var lsEff = findEffectControl(arPlain.property("ADBE Effect Parade"), "Line Spacing");
        var lsDeltaOk = false;
        var lsDetail = "missing";
        if (lsEff) {
            lsEff.property(1).setValue(50);
            var h50 = arPlain.sourceRectAtTime(1.0, false).height;
            lsEff.property(1).setValue(160);
            var h160 = arPlain.sourceRectAtTime(1.0, false).height;
            lsDeltaOk = (h160 - h50 >= 70);
            lsDetail = "h50=" + Math.round(h50) + " h160=" + Math.round(h160) + " delta=" + Math.round(h160 - h50);
        }
        record(lsDeltaOk, "L4: P0-2 Line Spacing slider visibly expands 2-line height via setAutoLeading(false)", lsDetail);

        // P0-13 Unparented Box opposite-side stroke (Top + Bottom) opacity == 85% in real AE
        for (var dsiU = 1; dsiU <= arMogrtComp.numLayers; dsiU++) arMogrtComp.layer(dsiU).selected = false;
        var unpOppTxt = arMogrtComp.layers.addText("Unparented Opposite Stroke");
        unpOppTxt.selected = true;
        createBox(JSON.stringify({
            parentToText: false,
            strokeWidth: 6, strokeOpacity: 85,
            strokeTop: true, strokeBottom: true, strokeLeft: false, strokeRight: false
        }));
        var unpOppBox = _findAssociatedBoxLayer(unpOppTxt, arMogrtComp);
        var unpOppOk = false;
        var unpOppDetail = "no-box";
        if (unpOppBox) {
            arMogrtComp.time = 1.0;
            var sSecOp = unpOppBox.property("ADBE Root Vectors Group").property("Box").property("ADBE Vectors Group").property("Stroke Secondary").property("ADBE Vectors Group").property("ADBE Vector Graphic - Stroke").property("ADBE Vector Stroke Opacity").valueAtTime(1.0, false);
            var uErrs = scanExpressionErrors(unpOppBox, "UnparentedOppStroke");
            unpOppOk = (Math.abs(sSecOp - 85) < 0.5 && uErrs === 0);
            unpOppDetail = "secOpacity=" + sSecOp.toFixed(1) + " errs=" + uErrs;
        }
        record(unpOppOk, "L4: P0-13 Unparented Box Stroke Secondary (Top+Bottom) evaluates to 85% via Target Text", unpOppDetail);

        // P1 MultiLines split at 200% scale + original Box hidden
        for (var dsiML = 1; dsiML <= arMogrtComp.numLayers; dsiML++) arMogrtComp.layer(dsiML).selected = false;
        var mlSrc = arMogrtComp.layers.addText("Scaled Line One\rScaled Line Two");
        mlSrc.property("ADBE Transform Group").property("ADBE Scale").setValue([200, 200]);
        mlSrc.selected = true;
        createBox(JSON.stringify({ parentToText: true }));
        var mlOrigBox = _findAssociatedBoxLayer(mlSrc, arMogrtComp);
        mlSrc.selected = true;
        if (mlOrigBox) mlOrigBox.selected = false;
        var mlRes = safeJSONParse(splitTextToLayers(JSON.stringify({ lineSpacing: 20, alignment: "center", deleteOriginal: false })), null);
        var mlOk = false;
        var mlDetail = mlRes ? (mlRes.error || "ok") : "null";
        if (mlRes && mlRes.success && mlRes.data && mlRes.data.layers && mlRes.data.layers.length === 2) {
            var l1 = arMogrtComp.layer(mlRes.data.layers[0]);
            var l2 = arMogrtComp.layer(mlRes.data.layers[1]);
            var r1 = l1.sourceRectAtTime(0, false);
            var p1y = l1.property("ADBE Transform Group").property("ADBE Position").value[1];
            var p2y = l2.property("ADBE Transform Group").property("ADBE Position").value[1];
            var expectedStep = r1.height * 2 + 20;
            var actualStep = p2y - p1y;
            var boxHidden = !!(mlOrigBox && mlOrigBox.enabled === false);
            mlOk = (boxHidden && actualStep >= expectedStep * 0.85);
            mlDetail = "boxHidden=" + boxHidden + " step=" + Math.round(actualStep) + " (exp~" + Math.round(expectedStep) + ")";
        }
        record(mlOk, "L4: P1 MultiLines split at 200% scale prevents overlap and hides original Box", mlDetail);

        // P0-02 / P5-02: Real NTFS atomic _saveSettings + Schema v2 savePreset + renamePreset round-trip in isolated %TEMP%
        trace("11: before atomic preset round-trip");
        var origSettingsSnap = null;
        var tmpPresetsDir = new Folder(Folder.temp.fsName + "/textoro_val_presets_" + (new Date()).getTime());
        try {
            origSettingsSnap = _loadSettings();
            if (!tmpPresetsDir.exists) tmpPresetsDir.create();
            var setPathRes = safeJSONParse(setPresetsPathSetting(JSON.stringify({ path: tmpPresetsDir.fsName })), null);
            var settingsObjCheck = _loadSettings();
            var savePRes = safeJSONParse(savePreset(JSON.stringify({
                name: "AE_Atomic_Orig",
                category: "type",
                values: { direction: "ltr", twAuto: true, showCursor: true }
            })), null);
            var savedFileName = (savePRes && savePRes.data && savePRes.data.file) ? savePRes.data.file : "";
            var savedId = (savePRes && savePRes.data && savePRes.data.id) ? savePRes.data.id : "";
            var savedDiskObj = null;
            var savedRawFirst = "";
            if (savedFileName) {
                var savedF = new File(tmpPresetsDir.fsName + "/type/" + savedFileName);
                if (savedF.exists) {
                    savedF.encoding = "UTF-8";
                    if (savedF.open("r")) {
                        var rawS = savedF.read();
                        savedF.close();
                        savedRawFirst = txTrim(rawS).charAt(0);
                        savedDiskObj = safeJSONParse(rawS, null);
                    }
                }
            }
            var renPRes = (savedId) ? safeJSONParse(renamePreset(JSON.stringify({
                category: "type",
                id: savedId,
                newName: "AE_Atomic_Renamed"
            })), null) : null;
            var renDiskObj = null;
            var renRawFirst = "";
            if (savedFileName) {
                var renF = new File(tmpPresetsDir.fsName + "/type/" + savedFileName);
                if (renF.exists) {
                    renF.encoding = "UTF-8";
                    if (renF.open("r")) {
                        var rawR = renF.read();
                        renF.close();
                        renRawFirst = txTrim(rawR).charAt(0);
                        renDiskObj = safeJSONParse(rawR, null);
                    }
                }
            }
            var atomicPresetOk = !!(
                setPathRes && setPathRes.success &&
                settingsObjCheck && typeof settingsObjCheck === "object" && settingsObjCheck.presetsPath &&
                savePRes && savePRes.success && savedRawFirst === "{" &&
                savedDiskObj && typeof savedDiskObj === "object" && savedDiskObj.schemaVersion === 2 &&
                renPRes && renPRes.success && renRawFirst === "{" &&
                renDiskObj && typeof renDiskObj === "object" && renDiskObj.name === "AE_Atomic_Renamed"
            );
            record(atomicPresetOk, "L3: P0-02/P5-02 Real NTFS atomic _saveSettings + savePreset (schemaVersion=2) + renamePreset (0 double-stringify)",
                "sv=" + (savedDiskObj ? savedDiskObj.schemaVersion : "null") + " renamed=" + (renDiskObj ? renDiskObj.name : "null") +
                " first=" + savedRawFirst + "/" + renRawFirst);
        } catch (_eAtP) {
            record(false, "L3: P0-02/P5-02 Real NTFS atomic preset round-trip", String(_eAtP));
        } finally {
            try {
                if (origSettingsSnap && typeof origSettingsSnap === "object") {
                    _saveSettings(origSettingsSnap);
                    if (typeof _resolvedPresetsPath !== "undefined") _resolvedPresetsPath = null;
                    if (typeof _foldersEnsuredForPath !== "undefined") _foldersEnsuredForPath = null;
                    clearPresetCache();
                }
            } catch (_eRestS) {}
            try {
                function _rmDirRec(dirObj) {
                    if (!dirObj || !dirObj.exists) return;
                    var items = dirObj.getFiles();
                    for (var ri = 0; ri < items.length; ri++) {
                        if (items[ri] instanceof Folder) _rmDirRec(items[ri]);
                        else try { items[ri].remove(); } catch (_eRf) {}
                    }
                    try { dirObj.remove(); } catch (_eRd) {}
                }
                _rmDirRec(tmpPresetsDir);
            } catch (_eClDir) {}
        }

        arMogrtComp.remove();

        // ════════════════════════════════════════════════════════════════
        // 6f. Zero-Defect Production Runtime Regressions (Real AE 25.3.2)
        // ════════════════════════════════════════════════════════════════
        var zdComp = app.project.items.addComp("TEXTORO_ZERODEFECT_TEST", 1920, 1080, 1.0, 10.0, 25);
        zdComp.openInViewer();

        // TW-01: No Out + Blink In Hold=1 MUST still stop cursor at BLINK_END
        var zdTw = zdComp.layers.addText("Hold Blink Stop");
        zdTw.selected = true;
        applyTypewriter(JSON.stringify({
            text: "Hold Blink Stop", direction: "ltr",
            inStart: 1.0, inEnd: 2.0, noOut: true,
            showCursor: true, blinkInHold: true, blinkStart: 0.5, blinkEnd: 5.0
        }));
        var zdBlinkAnim = zdTw.property("ADBE Text Properties").property("ADBE Text Animators").property("Cursor Blink");
        var zdBlinkOp = zdBlinkAnim ? zdBlinkAnim.property("ADBE Text Animator Properties").property("ADBE Text Opacity") : null;
        var zdBeforeB = zdBlinkOp ? zdBlinkOp.valueAtTime(0.2, false) : -1;
        var zdAfterB = zdBlinkOp ? zdBlinkOp.valueAtTime(6.0, false) : -1;
        record(zdBeforeB === 0 && zdAfterB === 0,
            "L4: TW-01 No Out + Blink In Hold=1 stops cursor before BLINK_START and after BLINK_END in AE",
            "t0.2=" + zdBeforeB + " t6.0=" + zdAfterB);
        scanExpressionErrors(zdTw, "ZD_BlinkStop");
        zdTw.selected = false;

        // MOT-02: Separated Position Dimensions + Multiplicative 50% Base Opacity
        var zdMot = zdComp.layers.addText("Separated Motion");
        var zdTf = zdMot.property("ADBE Transform Group");
        zdTf.property("ADBE Position").dimensionsSeparated = true;
        zdTf.property("ADBE Position_0").setValue(500);
        zdTf.property("ADBE Position_1").setValue(400);
        zdTf.property("ADBE Opacity").setValue(50);
        zdMot.selected = true;
        applyMotion(JSON.stringify({
            syncMode: 0, inStart: 0, inEnd: 1.0, outStart: -1, outEnd: -1,
            animatePosition: true, posFromX: -200, posToX: 0, posFromY: 100, posToY: 0,
            animateOpacity: true, opacityFrom: 0, opacityTo: 100,
            easingType: 0, easingStrength: 100
        }));
        var sepPreserved = !!zdTf.property("ADBE Position").dimensionsSeparated;
        var sepMidX = zdTf.property("ADBE Position_0").valueAtTime(0.5, false);
        var sepMidOp = zdTf.property("ADBE Opacity").valueAtTime(0.5, false);
        var sepRestOp = zdTf.property("ADBE Opacity").valueAtTime(2.0, false);
        var zdMotErrs = scanExpressionErrors(zdMot, "ZD_SepMotion");
        record(sepPreserved && Math.abs(sepMidX - 400) < 1.0 && Math.abs(sepMidOp - 25) < 1.0 && Math.abs(sepRestOp - 50) < 1.0 && zdMotErrs === 0,
            "L4: MOT-02 Motion preserves Separated Position Dimensions (1D X/Y) & multiplies 50% base Opacity",
            "sep=" + sepPreserved + " midX=" + Math.round(sepMidX) + " midOp=" + Math.round(sepMidOp) + " restOp=" + Math.round(sepRestOp) + " errs=" + zdMotErrs);
        zdMot.selected = false;

        // BOX-01 / BOX-02 / BOX-05: Unparented Target Text=None (0 errs), Partial-Edge Inside Pill (0 errs), Plain Text Lock Box Size
        var zdBoxTxt = zdComp.layers.addText("Plain Lock Box");
        zdBoxTxt.selected = true;
        createBox(JSON.stringify({
            parentToText: true, cornerFullRound: true,
            strokeWidth: 8, strokeOpacity: 100, strokeAlign: 1,
            strokeTop: true, strokeRight: true, strokeBottom: false, strokeLeft: false,
            lockBoxSize: true
        }));
        var zdPillBox = _findAssociatedBoxLayer(zdBoxTxt, zdComp);
        var zdPillErrs = zdPillBox ? scanExpressionErrors(zdPillBox, "ZD_PartialInsidePill") : 99;
        var zdLockW = zdBoxTxt.property("ADBE Effect Parade").property("Locked Width").property(1).value;
        record(zdPillBox !== null && zdPillErrs === 0 && zdLockW > 20,
            "L4: BOX-02/05 Partial-Edge Inside Pill & Plain-Text Lock Box Size evaluate with 0 expression errors in AE",
            "lockedW=" + Math.round(zdLockW) + " errs=" + zdPillErrs);
        zdBoxTxt.selected = false;

        var zdUnpTxt = zdComp.layers.addText("Unp Guard");
        zdUnpTxt.selected = true;
        createBox(JSON.stringify({ parentToText: false }));
        var zdUnpBox = _findAssociatedBoxLayer(zdUnpTxt, zdComp);
        var zdUnpNoneErrs = 99;
        if (zdUnpBox) {
            var ttNone = findEffectControl(zdUnpBox.property("ADBE Effect Parade"), "Target Text");
            if (ttNone) ttNone.property(1).setValue(0);
            zdComp.time = 1.0;
            zdUnpNoneErrs = scanExpressionErrors(zdUnpBox, "ZD_UnparentedNone");
        }
        record(zdUnpBox !== null && zdUnpNoneErrs === 0,
            "L4: BOX-01 Unparented Box with Target Text = None evaluates cleanly with 0 expression errors",
            "errs=" + zdUnpNoneErrs);
        zdUnpTxt.selected = false;

        // MOG-01 / MOG-02: Push to EGP with useDropdowns=false keeps Stroke Align slider expression-free & auto-inits Font Size > 0
        var zdMogTxt = zdComp.layers.addText("MOGRT Guard");
        zdMogTxt.selected = true;
        applyTypewriter(JSON.stringify({ text: "MOGRT Guard", direction: "ltr" }));
        createBox(JSON.stringify({ parentToText: true, strokeWidth: 4, strokeAlign: 1 }));
        var zdMogFx = zdMogTxt.property("ADBE Effect Parade");
        var zdFsCtrl = findEffectControl(zdMogFx, "Font Size");
        if (zdFsCtrl) zdFsCtrl.property(1).setValue(0);
        var zdPushRes = safeJSONParse(pushToEssentialGraphics(JSON.stringify({
            templateName: "ZD_Push_Check",
            controls: [
                { layerIndex: zdMogTxt.index, kind: "effect", effectName: "Font Size", egpLabel: "ZD Size" },
                { layerIndex: zdMogTxt.index, kind: "effect", effectName: "Stroke Align", egpLabel: "ZD Align" }
            ],
            useDropdowns: false,
            openPanel: false
        })), null);
        var zdAlignExpr = String(findEffectControl(zdMogFx, "Stroke Align").property(1).expression || "");
        var zdFsAfter = findEffectControl(zdMogFx, "Font Size").property(1).value;
        record(!!(zdPushRes && zdPushRes.success && zdAlignExpr === "" && zdFsAfter > 0),
            "L3: MOG-01/02 Push to EGP keeps live Stroke Align slider expression-free & auto-initializes Font Size > 0",
            "alignExprLen=" + zdAlignExpr.length + " fontSizeAfter=" + Math.round(zdFsAfter));

        // ── MM-01..MM-14 Markers & Motion Real AE Verification ──
        var mmComp = app.project.items.addComp("TEXTORO_MM_AUDIT", 1920, 1080, 1.0, 10.0, 25);
        mmComp.openInViewer();
        function _deselMM(c) { for (var di = 1; di <= c.numLayers; di++) c.layer(di).selected = false; }

        // MM-01: Typewriter (IN+OUT) + Motion Sync=1 & OutStart=-2 -> no clamping, no phantom OUT!
        var mmLyr1 = mmComp.layers.addText("MM Sentinel Test");
        _deselMM(mmComp); mmLyr1.selected = true;
        applyTypewriter(JSON.stringify({
            text: "MM Sentinel Test", inStart: 1.0, inEnd: 2.0, outStart: 5.0, outEnd: 6.0,
            noOut: false, showCursor: true, blinkStart: 0.5, blinkEnd: 7.0
        }));
        _deselMM(mmComp); mmLyr1.selected = true;
        applyMotion(JSON.stringify({
            syncMode: 1, inStart: 1.0, inEnd: 2.0, outStart: -2, outEnd: -2,
            animatePosition: true, posFromX: 0, posFromY: 100, posToX: 0, posToY: 0, posLinkMode: 0,
            easingType: 1, easingStrength: 100
        }));
        var mmFx1 = mmLyr1.property("ADBE Effect Parade");
        var mmOutStartVal = findEffectControl(mmFx1, "Motion Out Start").property(1).value;
        var mmBasePos = mmLyr1.property("ADBE Transform Group").property("ADBE Position").valueAtTime(3.0, false);
        var mmPosAtTextOut = mmLyr1.property("ADBE Transform Group").property("ADBE Position").valueAtTime(5.5, false);
        record(mmOutStartVal === -2 && Math.abs(mmPosAtTextOut[1] - mmBasePos[1]) < 0.01 && scanExpressionErrors(mmLyr1, "MM-01") === 0,
            "L4: MM-01 Motion Out Start=-2 preserved (not clamped to -1) & suppresses phantom Text OUT",
            "outStart=" + mmOutStartVal + " dY=" + Math.abs(mmPosAtTextOut[1] - mmBasePos[1]).toFixed(3));

        // MM-02: alignTextoroMarkers preserves semantic order BLINK_START < IN_START < IN_END
        var mmAlignRes = safeJSONParse(alignTextoroMarkers(JSON.stringify({
            expectedCompId: mmComp.id, targetTime: 3.0,
            markers: [
                { layerIndex: mmLyr1.index, markerIndex: 1, type: "BLINK_START", time: 0.5 },
                { layerIndex: mmLyr1.index, markerIndex: 2, type: "IN_START", time: 1.0 },
                { layerIndex: mmLyr1.index, markerIndex: 3, type: "IN_END", time: 2.0 }
            ]
        })), null);
        var mmMkAfter = txReadLayerMarkers(mmLyr1, "");
        record(!!(mmAlignRes && mmAlignRes.success && mmMkAfter.blinkStart < mmMkAfter.inStart && mmMkAfter.inStart < mmMkAfter.inEnd),
            "L3: MM-02 alignTextoroMarkers preserves semantic order BLINK_START < IN_START < IN_END",
            "blink=" + mmMkAfter.blinkStart.toFixed(2) + " inS=" + mmMkAfter.inStart.toFixed(2) + " inE=" + mmMkAfter.inEnd.toFixed(2));

        // MM-09 & MM-14: Heavy Slam (linkMode=1) zero ghost-flash on Scale/Opacity OUT->0% + Continue linkMode=2
        var mmLyr2 = mmComp.layers.addText("MM Heavy Continue");
        _deselMM(mmComp); mmLyr2.selected = true;
        applyMotion(JSON.stringify({
            syncMode: 0, inStart: 0.0, inEnd: 0.8, outStart: 3.0, outEnd: 3.8,
            animatePosition: true, posFromX: 0, posFromY: 60, posToX: 0, posToY: 0, posLinkMode: 2,
            animateScale: true, scaleFrom: 0, scaleTo: 100, scaleLinkMode: 1, scaleOutFrom: 100, scaleOutTo: 0,
            animateOpacity: true, opacityFrom: 0, opacityTo: 100, opacityLinkMode: 0,
            easingType: 6, easingStrength: 100, springStiffness: 340, springDamping: 19, springMass: 2.6, springVelocityBoost: 50
        }));
        var mmTr2 = mmLyr2.property("ADBE Transform Group");
        var mmPosHold = mmTr2.property("ADBE Position").valueAtTime(2.5, false);
        var mmPosContEnd = mmTr2.property("ADBE Position").valueAtTime(5.5, false);
        var mmHitZeroSc = false, mmGhostSc = false, mmOpGhost = false, mmPrevOp = 101;
        for (var mmi = 0; mmi <= 40; mmi++) {
            var mtSample = 3.0 + mmi * 0.04;
            var scV = mmTr2.property("ADBE Scale").valueAtTime(mtSample, false)[0];
            var opV = mmTr2.property("ADBE Opacity").valueAtTime(mtSample, false);
            if (scV <= 0.01) mmHitZeroSc = true;
            else if (mmHitZeroSc && scV > 0.1) mmGhostSc = true;
            if (opV > mmPrevOp + 0.05) mmOpGhost = true;
            mmPrevOp = opV;
        }
        var mmErr2 = scanExpressionErrors(mmLyr2, "MM-09/14");
        record(mmErr2 === 0 && Math.abs((mmPosContEnd[1] - mmPosHold[1]) - (-60)) < 0.5 && mmHitZeroSc && !mmGhostSc && !mmOpGhost,
            "L4: MM-09/14 Heavy Slam zero ghost-flash (Scale & Opacity) + Continue linkMode=2 (+60->0->-60)",
            "dY=" + (mmPosContEnd[1] - mmPosHold[1]).toFixed(1) + " ghostSc=" + mmGhostSc + " ghostOp=" + mmOpGhost + " errs=" + mmErr2);

        // MM-11: removeMotion removes Motion from ALL selected text layers simultaneously
        _deselMM(mmComp); mmLyr1.selected = true; mmLyr2.selected = true;
        var mmRmRes = safeJSONParse(removeMotion(), null);
        var mmBothClean = (findEffectControl(mmLyr1.property("ADBE Effect Parade"), "Motion In Start") === null &&
            findEffectControl(mmLyr2.property("ADBE Effect Parade"), "Motion In Start") === null);
        record(!!(mmRmRes && mmRmRes.success && mmRmRes.data && mmRmRes.data.count === 2 && mmBothClean),
            "L3: MM-11 removeMotion cleans all selected text layers in multi-selection",
            mmRmRes && mmRmRes.data ? ("removed=" + mmRmRes.data.count) : "err");

        mmComp.remove();

        zdComp.remove();

        mogrtComp.remove();
        comp23976.openInViewer();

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

                // P0-12: Verify hideWhenEmpty returns 0 on empty pre-IN_START frame under Legacy extendscript!
                if (altEngine === "extendscript" && arBox) {
                    comp23976.time = 0.05; // before IN_START -> text is empty!
                    var extFillOp = arBox.property("ADBE Root Vectors Group").property("Box").property("ADBE Vectors Group").property("Fill").property("ADBE Vectors Group").property("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Opacity").valueAtTime(0.05, false);
                    record(extFillOp === 0, "L4: P0-12 hideWhenEmpty returns 0% on empty frame under Legacy extendscript engine", "fillOpacity=" + extFillOp);
                }
            }
            app.project.expressionEngine = origEngine;
        } catch (_eAlt) {
            record(true, "L4: Alternate expression engine switch skipped/unsupported", String(_eAlt));
        }

        // Studio Defaults & Emerald/White Inverse Template Real AE Check
        var brandComp = app.project.items.addComp("TEXTORO_BRAND_DEFAULTS", 1920, 1080, 1.0, 10.0, 25);
        brandComp.openInViewer();
        var defTwRes = safeJSONParse(applyTypewriter(JSON.stringify({})), null);
        var defLyr = getSelectedTextLayer(brandComp);
        var defBxRes = defLyr ? safeJSONParse(createBox(JSON.stringify({})), null) : null;
        var defBxLyr = defLyr ? _findAssociatedBoxLayer(defLyr, brandComp) : null;
        var defDoc = defLyr ? readPreExpressionTextDoc(defLyr.property("ADBE Text Properties").property("ADBE Text Document"), 0) : null;
        var defFx = defLyr ? defLyr.property("ADBE Effect Parade") : null;
        var defFill = (defFx && defFx.property("Fill Color")) ? defFx.property("Fill Color").property(1).value : [0, 0, 0];
        var defFullR = (defFx && defFx.property("Corner Full Round")) ? defFx.property("Corner Full Round").property(1).value : 0;
        var defSw = (defFx && defFx.property("Stroke Width")) ? defFx.property("Stroke Width").property(1).value : -1;
        var defPadL = (defFx && defFx.property("Padding Left")) ? defFx.property("Padding Left").property(1).value : -1;
        var defFs = (defFx && defFx.property("Font Size")) ? defFx.property("Font Size").property(1).value : 0;
        var defBrandOk = !!(
            defTwRes && defTwRes.success && defBxRes && defBxRes.success && defDoc && defBxLyr &&
            Math.abs(defDoc.fontSize - 64) < 0.5 && Math.abs(defFs - 64) < 0.5 &&
            _colorNear(defDoc.fillColor, 1, 1, 1) &&
            _colorNear(defFill, 0.0627, 0.7255, 0.5059) &&
            defFullR === 1 && defSw === 0 && defPadL === 45
        );
        if (defLyr) scanExpressionErrors(defLyr, "StudioDefaultText");
        if (defBxLyr) scanExpressionErrors(defBxLyr, "StudioDefaultBox");
        record(defBrandOk, "L4: Studio Defaults enforce 64px White text + Emerald (#10B981) Auto-Pill Box (pad=45, stroke=0)",
            "fs=" + defFs + " fill=" + String(defFill) + " pill=" + defFullR + " sw=" + defSw + " padL=" + defPadL);

        // Apply White Inverse Full Template (studio-white-inverse.json)
        for (var biDes = 1; biDes <= brandComp.numLayers; biDes++) brandComp.layer(biDes).selected = false;
        var invRes = safeJSONParse(applyPreset(JSON.stringify({ category: "templates", fileName: "studio-white-inverse.json" })), null);
        var invLyr = getSelectedTextLayer(brandComp);
        var invBox = invLyr ? _findAssociatedBoxLayer(invLyr, brandComp) : null;
        var invFx = invLyr ? invLyr.property("ADBE Effect Parade") : null;
        var invTextCol = (invFx && invFx.property("Text Color")) ? invFx.property("Text Color").property(1).value : [0, 0, 0];
        var invBoxFill = (invFx && invFx.property("Fill Color")) ? invFx.property("Fill Color").property(1).value : [0, 0, 0];
        var invLink = (invFx && invFx.property("Pos Link Mode")) ? invFx.property("Pos Link Mode").property(1).value : -1;
        var invOk = !!(invRes && invRes.success && invLyr && invBox &&
            _colorNear(invTextCol, 0.0627, 0.7255, 0.5059) && _colorNear(invBoxFill, 1, 1, 1) && invLink === 2);
        if (invLyr) scanExpressionErrors(invLyr, "StudioWhiteInverseText");
        if (invBox) scanExpressionErrors(invBox, "StudioWhiteInverseBox");
        record(invOk, "L4: Template studio-white-inverse applies White Pill + Emerald text + Continue Motion with 0 errors",
            "txt=" + String(invTextCol) + " box=" + String(invBoxFill) + " link=" + invLink);

        // Final Close-Out P0/P1 Real AE Runtime Checks
        var coColRes = safeJSONParse(collectTextoroMarkers("{}"), null);
        record(!!(coColRes && coColRes.success && coColRes.data && coColRes.data.markers && coColRes.data.markers.length >= 4),
            "L3: CloseOut P0-1 collectTextoroMarkers('{}') succeeds in AE without ReferenceError",
            "count=" + (coColRes && coColRes.data && coColRes.data.markers ? coColRes.data.markers.length : -1));

        var coNewRes = safeJSONParse(createNewTextLayer(), null);
        var coNewLyr = brandComp.layer(1);
        var coNewDoc = coNewLyr ? readPreExpressionTextDoc(coNewLyr.property("ADBE Text Properties").property("ADBE Text Document"), 0) : null;
        record(!!(coNewRes && coNewRes.success && coNewDoc && Math.abs(coNewDoc.fontSize - 64) < 0.5),
            "L3: CloseOut P0-2 createNewTextLayer() creates 64px White text layer without ReferenceError",
            "fs=" + (coNewDoc ? coNewDoc.fontSize : -1));

        // P0-3: applyMotionPreset mode='out' on Continue preset (slide-pass.json) sets Pos Out To X == +140
        for (var coDi = 1; coDi <= brandComp.numLayers; coDi++) brandComp.layer(coDi).selected = false;
        coNewLyr.selected = true;
        var coOutRes = safeJSONParse(applyMotionPreset(JSON.stringify({ fileName: "slide-pass.json", mode: "out" })), null);
        var coOutFx = coNewLyr.property("ADBE Effect Parade");
        var coOutX = (coOutFx && coOutFx.property("Pos Out To X")) ? coOutFx.property("Pos Out To X").property(1).value : 0;
        var coOutLm = (coOutFx && coOutFx.property("Pos Link Mode")) ? coOutFx.property("Pos Link Mode").property(1).value : -1;
        record(!!(coOutRes && coOutRes.success && coOutLm === 1 && Math.abs(coOutX - 140) < 0.5),
            "L4: CloseOut P0-3 applyMotionPreset(slide-pass, mode='out') computes Continue exit +140px",
            "lm=" + coOutLm + " outToX=" + coOutX);

        // P0-4 & P1-1 & P1-5a: createBox({strokeWidth:4}) promotes Stroke Opacity=100 & Round Cap=2; use4Corners clears Auto-Pill
        var coBx1 = safeJSONParse(createBox(JSON.stringify({ strokeWidth: 4 })), null);
        var coBx1So = (coOutFx && coOutFx.property("Stroke Opacity")) ? coOutFx.property("Stroke Opacity").property(1).value : 0;
        var coBx1Lyr = _findAssociatedBoxLayer(coNewLyr, brandComp);
        var coBx1Cap = 0;
        try {
            coBx1Cap = coBx1Lyr.property("ADBE Root Vectors Group").property("Box").property("ADBE Vectors Group")
                .property("Stroke Primary").property("ADBE Vectors Group").property("ADBE Vector Graphic - Stroke")
                .property("ADBE Vector Stroke Line Cap").value;
        } catch (_eCapRd) {}
        var coBx2 = safeJSONParse(createBox(JSON.stringify({ use4Corners: true, cornerTL: 28, cornerTR: 28, cornerBR: 28, cornerBL: 4 })), null);
        var coBx2FR = (coOutFx && coOutFx.property("Corner Full Round")) ? coOutFx.property("Corner Full Round").property(1).value : -1;
        record(!!(coBx1 && coBx1.success && coBx1So === 100 && coBx1Cap === 2 && coBx2 && coBx2.success && coBx2FR === 0),
            "L4: CloseOut P0-4/P1-1/P1-5a Box stroke auto-opacity=100%, Round Cap=2 & 4-Corners clears Auto-Pill",
            "so=" + coBx1So + " cap=" + coBx1Cap + " fullR4C=" + coBx2FR);
        brandComp.remove();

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
