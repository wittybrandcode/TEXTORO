/**
 * TEXTORO - Host Bridge Module
 * Bridge between CEP panel and ExtendScript host.
 * @version 1.0.0
 */

TEXTORO.HostBridge = (function() {
    'use strict';

    /** @type {CSInterface} */
    var cs = null;
    var bridgeBuild = '1.1.0';
    var bootstrapReady = false;
    var inFlightReads = {};

    // Read-only idempotent queries eligible for concurrent in-flight deduplication
    var DEDUPE_READ_FUNCS = {
        'loadPresets': 1,
        'getAllPresets': 1,
        'getPresetsPathSetting': 1,
        'getAvailableVersionsJS': 1,
        'getCompInfo': 1,
        'getWorkspaceSnapshot': 1,
        'inspectCompForMogrt': 1
    };

    // All read-only host queries (never invalidate inFlightReads deduplication map)
    var READ_ONLY_FUNCS = {
        'loadPresets': 1, 'getAllPresets': 1, 'getPreset': 1,
        'getPresetsPathSetting': 1, 'getAvailableVersionsJS': 1,
        'getCompInfo': 1, 'getWorkspaceSnapshot': 1, 'getSelectionInfo': 1, 'getMultiSelectionInfo': 1,
        'getMotionSelectionCount': 1, 'getLayerEffectValues': 1, 'getLayerText': 1,
        'hasBox': 1, 'hasTypewriter': 1, 'getAllTextoroLayers': 1,
        'collectTextoroMarkers': 1, 'inspectCompForMogrt': 1,
        'getMotionValuesForPreset': 1, 'getToroValuesForPreset': 1,
        'getLayerValuesForPreset': 1, 'inspectLayerForPreset': 1
    };

    // Host calls that open OS file dialogs or perform full MOGRT/bundle export need longer timeout
    var LONG_RUNNING_FUNCS = {
        'exportCleanMogrt': 1, 'browseForPresetsFolder': 1,
        'importPresets': 1, 'exportAllPresets': 1,
        'exportPreset': 1, 'exportPresetByFileName': 1, 'importPresetFromPath': 1
    };

    /** request counter for debug traces */
    var requestCount = 0;

    var TAG_OK = '__TX_OK__';
    var TAG_ERR = '__TX_ERR__';
    var TAG_BOOT_OK = '__TX_BOOT_OK__';
    var TAG_BOOT_ERR = '__TX_BOOT_ERR__';

    // P0-2: Allowlist - prevents arbitrary HostBridge code execution
    var ALLOWED_HOST_FUNCS = {
        'loadPresets':1, 'getAllPresets':1, 'getPreset':1, 'savePreset':1, 'deletePreset':1, 'renamePreset':1,
        'applyPreset':1, 'applyMotionPreset':1, 'applyMotion':1, 'applyMotionMulti':1, 'removeMotion':1,
        'createBox':1, 'removeBox':1, 'hasBox':1, 'getAllTextoroLayers':1,
        'applyTypewriter':1, 'removeTypewriter':1, 'getLayerText':1, 'updateLayerText':1, 'hasTypewriter':1,
        'getLayerEffectValues':1, 'setLayerEffectValues':1, 'setLayerEffectValuesMulti':1,
        'getMultiSelectionInfo':1, 'getSelectionInfo':1, 'getCompInfo':1, 'getWorkspaceSnapshot':1,
        'collectTextoroMarkers':1, 'offsetTextoroMarkers':1, 'staggerTextoroMarkers':1, 'alignTextoroMarkers':1, 'deleteTextoroMarkers':1,
        'jumpToMarkerTime':1, 'setTextoroMarkerTime':1, 'repairTextoroMarkers':1,
        'offsetSelectedLayers':1, 'staggerSelectedLayers':1, 'alignSelectedLayers':1,
        'splitTextToLayers':1, 'splitAndApply':1, 'applyTypewriterMulti':1, 'createBoxMulti':1,
        'getMotionSelectionCount':1, 'getMotionValuesForPreset':1, 'getToroValuesForPreset':1, 'getLayerValuesForPreset':1, 'inspectLayerForPreset':1,
        'getAvailableVersionsJS':1, 'setActiveVersionJS':1, 'clearExpressionCache':1,
        'getPresetsPathSetting':1, 'setPresetsPathSetting':1, 'browseForPresetsFolder':1, 'openPresetsFolder':1,
        'exportPreset':1, 'exportAllPresets':1, 'importPresets':1, 'importPresetFromPath':1, 'exportPresetByFileName':1,
        'createNewTextLayer':1, 'repairPresetIndex':1,
        'inspectCompForMogrt':1, 'autoFixMogrtReadiness':1, 'applyMogrtProtectedRegions':1,
        'pushToEssentialGraphics':1, 'exportCleanMogrt':1, 'openEssentialGraphics':1
    };
    var FUNC_NAME_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

    function esc(str) {
        return String(str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
            .replace(/\u2028/g, '\\u2028')
            .replace(/\u2029/g, '\\u2029');
    }

    function parseInvokeResult(raw) {
        if (raw === null || raw === undefined || raw === '' || raw === 'undefined' || raw === 'null') {
            return {
                success: false,
                error: 'Empty response from host (host JSX unavailable or AE scripting access disabled)'
            };
        }

        var text = String(raw);

        if (text.indexOf(TAG_OK) === 0) {
            var payload = text.substring(TAG_OK.length);
            try {
                return JSON.parse(payload);
            } catch (e) {
                return {
                    success: false,
                    error: 'Parse error: ' + e.message,
                    rawResult: payload
                };
            }
        }

        if (text.indexOf(TAG_ERR) === 0) {
            return {
                success: false,
                error: text.substring(TAG_ERR.length)
            };
        }

        // Backward compatibility if host returned plain JSON directly.
        try {
            return JSON.parse(text);
        } catch (e2) {
            return {
                success: false,
                error: 'Parse error: ' + e2.message,
                rawResult: text
            };
        }
    }

    function parseBootstrapResult(raw) {
        if (raw === null || raw === undefined || raw === '' || raw === 'undefined' || raw === 'null') {
            return {
                success: false,
                error: 'Empty response from host (host JSX unavailable or AE scripting access disabled)'
            };
        }

        var text = String(raw);

        if (text.indexOf(TAG_BOOT_OK) === 0) {
            return { success: true, message: text.substring(TAG_BOOT_OK.length) };
        }

        if (text.indexOf(TAG_BOOT_ERR) === 0) {
            return { success: false, error: text.substring(TAG_BOOT_ERR.length) };
        }

        // Backward compatibility if bootstrap returned JSON directly.
        try {
            var parsed = JSON.parse(text);
            if (parsed && typeof parsed.success === 'boolean') {
                return parsed;
            }
        } catch (e) {}

        return {
            success: false,
            error: 'Unexpected bootstrap response',
            rawResult: text
        };
    }

    function buildInvokeScript(funcName, argsStr) {
        if (!FUNC_NAME_RE.test(funcName) || !ALLOWED_HOST_FUNCS[funcName]) {
            var safeFn = esc(funcName);
            return "(function(){return '" + TAG_ERR + "' + 'Host function not allowed: ' + '" + safeFn + "';})()";
        }
        var fn = esc(funcName);
        var payload = esc(argsStr);

        return "(function(){try{" +
            "var __fn='" + fn + "';" +
            "var __payload='" + payload + "';" +
            "var __res;" +
            "if(typeof $!=='undefined'&&$.global&&typeof $.global[__fn]==='function'){" +
            "__res=$.global[__fn](__payload);" +
            "}else if(typeof this[__fn]==='function'){" +
            "__res=this[__fn](__payload);" +
            "}else{" +
            "return '" + TAG_ERR + "' + 'Host function not found: ' + __fn;" +
            "}" +
            "if(__res===undefined||__res===null||__res===''){" +
            "return '" + TAG_ERR + "' + 'Host returned empty: ' + __fn;" +
            "}" +
            "return '" + TAG_OK + "' + String(__res);" +
            "}catch(e){" +
            "return '" + TAG_ERR + "' + 'Host exception: ' + e.toString();" +
            "}}())";
    }

    function buildBootstrapScript() {
        var extPath = '';
        try {
            extPath = cs.getSystemPath(SystemPath.EXTENSION) || '';
        } catch (e) {
            extPath = '';
        }

        var normalized = String(extPath).replace(/\\/g, '/').replace(/\/+$/, '');
        if (!normalized) {
            return "'" + TAG_BOOT_ERR + "Host bootstrap path unavailable'";
        }

        var hostIndexPath = normalized + '/host/index.jsx';
        var hostIndexEsc = esc(hostIndexPath);

        return "(function(){try{" +
            "var __f=new File('" + hostIndexEsc + "');" +
            "if(!__f.exists){" +
            "return '" + TAG_BOOT_ERR + "Host bootstrap file missing: " + hostIndexEsc + "';" +
            "}" +
            "$.evalFile(__f);" +
            "return '" + TAG_BOOT_OK + "Host bootstrap loaded';" +
            "}catch(e){" +
            "return '" + TAG_BOOT_ERR + "' + 'Host bootstrap error: ' + e.toString();" +
            "}}())";
    }

    function shouldBootstrap(res) {
        if (!res || res.success) return false;

        var msg = String(res.error || '');
        if (msg.indexOf('Empty response from host') === 0) return true;
        if (msg.indexOf('Host function not found:') === 0) return true;
        if (msg.indexOf('Host returned empty:') === 0) return true;

        if (msg.indexOf('Parse error:') === 0 && res.rawResult) {
            return String(res.rawResult).indexOf('EvalScript error') !== -1;
        }

        return false;
    }

    // F-08: حماية evalScript من الاستثناءات المتزامنة (مثلاً فتح اللوحة خارج AE).
    // يغذي الخطأ بنفس صيغة sentinels ليُفسَّر كفشل طبيعي في parseInvokeResult.
    function safeRun(script, onRaw) {
        try {
            cs.evalScript(script, onRaw);
        } catch (e) {
            var msg = TAG_ERR + String((e && e.message) || e);
            onRaw(msg);
        }
    }

    // F-08: طابور bootstrap - كل النداءات المتزامنة تنتظر عملية تحميل واحدة (مع timeout لمنع الجمود الدائم)
    var bootQueue = [];
    var bootInFlight = false;
    var HOST_CALL_TIMEOUT_MS = 15000;

    function bootstrapHost(callback) {
        if (!cs) init();
        if (!cs) {
            if (callback) callback({ success: false, error: 'CSInterface not available' });
            return;
        }

        // دمج النداءات المتزامنة على عملية bootstrap واحدة بدل إطلاقها بالتوازي
        if (bootInFlight) {
            if (callback) bootQueue.push(callback);
            return;
        }
        bootInFlight = true;

        var settled = false;
        var bootTimer = setTimeout(function() {
            if (settled) return;
            settled = true;
            var queue = bootQueue.splice(0, bootQueue.length);
            bootInFlight = false;
            var timeoutRes = { success: false, error: 'Host bootstrap timed out' };
            if (callback) { try { callback(timeoutRes); } catch (_eT1) {} }
            for (var ti = 0; ti < queue.length; ti++) {
                try { queue[ti](timeoutRes); } catch (_eT2) {}
            }
        }, HOST_CALL_TIMEOUT_MS);

        var bootScript = buildBootstrapScript();
        safeRun(bootScript, function(bootRaw) {
            if (settled) return;
            settled = true;
            clearTimeout(bootTimer);
            var bootRes = parseBootstrapResult(bootRaw);
            if (bootRes.success) {
                bootstrapReady = true;
            }

            // تنفيذ المنتظرين بنفس النتيجة ثم السماح بإعادة المحاولة لاحقًا عند الفشل
            var queue = bootQueue.splice(0, bootQueue.length);
            bootInFlight = false;
            if (callback) {
                try { callback(bootRes); } catch (_e) {}
            }
            for (var i = 0; i < queue.length; i++) {
                try { queue[i](bootRes); } catch (_e) {}
            }
        });
    }

    function init() {
        if (!cs) {
            try {
                cs = new CSInterface();
                TEXTORO.log('HostBridge initialized');
                if (TEXTORO.Config.DEBUG) {
                    TEXTORO.log('HostBridge build: ' + bridgeBuild);
                }
            } catch (e) {
                TEXTORO.error('Failed to initialize CSInterface: ' + e.message);
            }
        }
        return cs;
    }

    function run(funcName, args, callback) {
        if (!cs) init();
        if (!cs) {
            if (callback) callback({ success: false, error: 'CSInterface not available' });
            return;
        }

        requestCount++;
        var requestId = requestCount;

        var argsStr = 'null';
        try {
            argsStr = (args !== undefined && args !== null) ? JSON.stringify(args) : 'null';
        } catch (e) {
            if (callback) callback({ success: false, error: 'Args JSON stringify failed: ' + e.message });
            return;
        }

        var dedupeKey = null;
        var myWaiters = null;
        if (DEDUPE_READ_FUNCS[funcName] && !(args && args.forceReload)) {
            dedupeKey = funcName + ':' + argsStr;
            if (inFlightReads[dedupeKey]) {
                if (callback) inFlightReads[dedupeKey].push(callback);
                return;
            }
            myWaiters = callback ? [callback] : [];
            inFlightReads[dedupeKey] = myWaiters;
        } else if (!READ_ONLY_FUNCS[funcName]) {
            // Invalidate in-flight read deduplication ONLY on mutating host calls (reads never wipe concurrent reads)
            inFlightReads = {};
        }

        if (TEXTORO.Config.DEBUG) {
            TEXTORO.log('HostBridge[' + requestId + '] -> ' + funcName);
        }

        function cloneResForWaiter(obj) {
            if (!obj || typeof obj !== 'object') return obj;
            try { return JSON.parse(JSON.stringify(obj)); } catch (_eCl) { return obj; }
        }

        var finished = false;
        var callTimeoutMs = LONG_RUNNING_FUNCS[funcName] ? 60000 : HOST_CALL_TIMEOUT_MS;
        var callTimer = setTimeout(function() {
            if (finished) return;
            finish({ success: false, error: 'Host call timed out: ' + funcName });
        }, callTimeoutMs);

        function finish(res) {
            if (finished) return;
            finished = true;
            if (callTimer) { clearTimeout(callTimer); callTimer = null; }
            var safeRes = res || { success: false, error: 'Empty response from host' };
            if (safeRes.success) bootstrapReady = true;
            if (TEXTORO.Config.DEBUG) {
                var status = safeRes.success ? 'OK' : 'ERR';
                TEXTORO.log('HostBridge[' + requestId + '] ' + status + ' ' + funcName);
            }

            if (dedupeKey && myWaiters) {
                if (inFlightReads[dedupeKey] === myWaiters) {
                    delete inFlightReads[dedupeKey];
                }
                for (var wi = 0; wi < myWaiters.length; wi++) {
                    try {
                        myWaiters[wi](wi === 0 ? safeRes : cloneResForWaiter(safeRes));
                    } catch (eW) {
                        TEXTORO.error('Callback error in ' + funcName + ': ' + eW.message);
                    }
                }
                return;
            }

            if (callback) {
                try {
                    callback(safeRes);
                } catch (e) {
                    TEXTORO.error('Callback error in ' + funcName + ': ' + e.message);
                }
            }
        }

        function invoke(allowBootstrap, preBootstrap) {
            var script = buildInvokeScript(funcName, argsStr);
            safeRun(script, function(rawResult) {
                var res = parseInvokeResult(rawResult);

                if (!res.success && preBootstrap && !preBootstrap.success) {
                    res.bootstrapError = preBootstrap.error || 'Host bootstrap failed';
                    if (preBootstrap.rawResult) res.bootstrapRaw = preBootstrap.rawResult;
                }

                if (!res.success && allowBootstrap && shouldBootstrap(res)) {
                    bootstrapHost(function(bootRes) {
                        if (!bootRes || !bootRes.success) {
                            res.bootstrapError = (bootRes && bootRes.error) || 'Host bootstrap failed';
                            if (bootRes && bootRes.rawResult) res.bootstrapRaw = bootRes.rawResult;
                            finish(res);
                            return;
                        }

                        // Retry once after bootstrap.
                        invoke(false, bootRes);
                    });
                    return;
                }

                finish(res);
            });
        }

        // Lazy bootstrap: manifest <ScriptPath> preloads host/index.jsx on startup.
        // Only run bootstrapHost() on demand if direct invoke triggers shouldBootstrap(res).
        invoke(true, null);
    }

    function call(funcName, args) {
        return new Promise(function(resolve) {
            run(funcName, args, resolve);
        });
    }

    function openExternalUrl(url) {
        if (!url) return false;
        try {
            var csInst = getCS();
            if (csInst && typeof csInst.openURLInDefaultBrowser === 'function') {
                csInst.openURLInDefaultBrowser(url);
                return true;
            }
        } catch (_eCepUrl) {}
        try {
            if (window.cep && window.cep.util && typeof window.cep.util.openURLInDefaultBrowser === 'function') {
                window.cep.util.openURLInDefaultBrowser(url);
                return true;
            }
        } catch (_eRawUrl) {}
        try {
            window.open(url, '_blank', 'noopener');
            return true;
        } catch (_eWinUrl) {}
        return false;
    }

    function getCS() {
        if (!cs) init();
        return cs;
    }

    function getSystemInfo() {
        if (!cs) init();
        if (!cs) return null;

        var env = null;
        try {
            env = cs.getHostEnvironment ? cs.getHostEnvironment() : cs.hostEnvironment;
        } catch (e) {
            env = cs.hostEnvironment;
        }

        if (!env) return null;

        return {
            appName: env.appName,
            appVersion: env.appVersion,
            appLocale: env.appLocale,
            osVersion: cs.getOSInformation()
        };
    }

    return {
        init: init,
        run: run,
        call: call,
        getCS: getCS,
        getSystemInfo: getSystemInfo,
        openExternalUrl: openExternalUrl
    };
})();

// Legacy aliases moved to js/legacy/aliases.js
