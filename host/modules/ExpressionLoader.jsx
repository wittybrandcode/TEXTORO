/**
 * TEXTORO - Expression Loader Module
 * نظام تحميل الـ Expressions من الملفات
 * v1.1.0 - Updated with complete embedded expressions
 * 
 * Dependencies: Config.jsx, Utilities.jsx
 */

// Module load flag for verification
var EXPRESSIONLOADER_MODULE_LOADED = true;

_debugLog("[TEXTORO] Loading ExpressionLoader module...");

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});


// ═══════════════════════════════════════════════════════════════════
// EXPRESSION CACHE & CONFIG
// ═══════════════════════════════════════════════════════════════════

var _exprCache = {};
var _exprCacheKeys = [];
var _exprConfig = null;
var EXPR_CACHE_LIMIT = 50;

// ═══════════════════════════════════════════════════════════════════
// PATH HELPERS
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على مسار مجلد الـ Expressions
 * يستخدم getExtensionPath() من Utilities.jsx للكشف الديناميكي
 * @returns {string} - المسار الكامل
 */
var _exprPathCache = null;

function getExpressionsPath() {
    if (_exprPathCache) return _exprPathCache;
    // Method 1: Use dynamic path detection from Utilities
    var basePath = getExtensionPath();
    if (basePath) {
        var testPath = basePath + "host/expressions/";
        var testFolder = new Folder(testPath);
        if (testFolder.exists) {
            _exprPathCache = testPath;
            return testPath;
        }
    }
    
    // Method 2: Try from script file location
    try {
        var scriptFile = new File($.fileName);
        if (scriptFile.exists && scriptFile.parent) {
            // F-06: $.fileName قد يشير لـ index.jsx أو modules/*.jsx - نصعد حتى host
            var holderFolder = scriptFile.parent;
            if (holderFolder.name === "modules") holderFolder = holderFolder.parent;
            var testPath2 = holderFolder.fsName.replace(/\\/g, "/") + "/expressions/";
            var testFolder2 = new Folder(testPath2);
            if (testFolder2.exists) {
                _exprPathCache = testPath2;
                return testPath2;
            }
        }
    } catch(e) {
        _debugLog("[TEXTORO] getExpressionsPath error: " + e.toString());
    }
    
    // Method 3: Platform-specific fallbacks
    var platform = $.os.indexOf("Windows") !== -1 ? "win" : "mac";
    
    if (platform === "win") {
        var winPaths = [
            "C:/Program Files (x86)/Common Files/Adobe/CEP/extensions/TEXTORO/host/expressions/",
            "C:/Program Files/Common Files/Adobe/CEP/extensions/TEXTORO/host/expressions/"
        ];
        for (var i = 0; i < winPaths.length; i++) {
            var folder = new Folder(winPaths[i]);
            if (folder.exists) { _exprPathCache = winPaths[i]; return winPaths[i]; }
        }
        return winPaths[0];
    } else {
        var macPaths = [
            "~/Library/Application Support/Adobe/CEP/extensions/TEXTORO/host/expressions/",
            "/Library/Application Support/Adobe/CEP/extensions/TEXTORO/host/expressions/"
        ];
        for (var j = 0; j < macPaths.length; j++) {
            var folder = new Folder(macPaths[j]);
            if (folder.exists) { _exprPathCache = macPaths[j]; return macPaths[j]; }
        }
        return macPaths[0];
    }
}

// ═══════════════════════════════════════════════════════════════════
// CONFIG LOADING
// ═══════════════════════════════════════════════════════════════════

/**
 * تحميل ملف الإعدادات _config.json
 * @param {boolean} forceReload - إعادة التحميل حتى لو موجود في الـ cache
 * @returns {Object|null} - كائن الإعدادات أو null
 */
function loadExprConfig(forceReload) {
    if (_exprConfig && !forceReload) return _exprConfig;
    
    try {
        var configPath = getExpressionsPath() + "_config.json";
        var configFile = new File(configPath);

        if (!configFile.exists) return null;

        configFile.encoding = "UTF-8"; // F-04: الترميز قبل الفتح
        configFile.open("r");
        var content = configFile.read();
        configFile.close();

        _exprConfig = safeJSONParse(content, null);
        if (!_exprConfig) {
            _exprConfig = { versions: {}, fallback: "v1.0" };
        }

        // F-06: دمج طبقة المستخدم من userData (قابلة للكتابة بدون صلاحيات admin)
        try {
            var userDirCfg = new Folder(Folder.userData.fsName + "/TEXTORO");
            var userCfgFile = new File(userDirCfg.fsName + "/expressions_config.json");
            if (userCfgFile.exists) {
                userCfgFile.encoding = "UTF-8";
                userCfgFile.open("r");
                var userContent = userCfgFile.read();
                userCfgFile.close();
                var userCfg = safeJSONParse(userContent, null);
                if (!_exprConfig.versions) _exprConfig.versions = {};
                if (userCfg && userCfg.versions) {
                    for (var uk in userCfg.versions) {
                        if (userCfg.versions.hasOwnProperty(uk)) _exprConfig.versions[uk] = userCfg.versions[uk];
                    }
                }
            }
        } catch(_eInner) {
            _debugLog("[TEXTORO] loadExprConfig user overlay skipped: " + _eInner.toString());
        }

        return _exprConfig;

    } catch(e) {
        return null;
    }
}

// ═══════════════════════════════════════════════════════════════════
// EXPRESSION LOADING
// ═══════════════════════════════════════════════════════════════════

/**
 * تحميل Expression من ملف
 * @param {string} category - الفئة (typewriter, cursor, box)
 * @param {string} name - اسم الـ Expression
 * @param {string} version - النسخة (اختياري)
 * @returns {string} - كود الـ Expression
 */
var _ALLOWED_EXPR_CATS = {typewriter:1, cursor:1, box:1};
var _ALLOWED_EXPR_NAMES = {sourceText:1, range:1, rangeEnd:1, blink:1, path4corners:1, size:1, position:1, strokePath:1, hideWhenEmpty:1, blurRangeStart:1, blurRangeEnd:1, blurAmount:1};

function _isAllowedExprTarget(category, name) {
    if (!category || !name) return false;
    return _ALLOWED_EXPR_CATS.hasOwnProperty(String(category)) && _ALLOWED_EXPR_NAMES.hasOwnProperty(String(name));
}

function loadExpression(category, name, version) {
    _debugLog("[TEXTORO] loadExpression called: " + category + "/" + name);
    if (!_isAllowedExprTarget(category, name)) {
        _debugLog("[TEXTORO] loadExpression - unsupported category/name: " + category + "/" + name);
        return "";
    }
    if (version && !/^v\d+\.\d+$/.test(version)) {
        _debugLog("[TEXTORO] loadExpression - invalid version: " + version);
        return "";
    }
    
    var config = loadExprConfig();
    var key = category + "/" + name;
    
    // تحديد النسخة ثم التحقق منها (لمنع أي تلاعب عبر config.versions)
    if (!version) {
        if (config && config.versions && config.versions[key]) {
            version = config.versions[key];
        } else if (config && config.fallback) {
            version = config.fallback;
        } else {
            version = "v1.0";
        }
    }
    if (!/^v\d+\.\d+$/.test(String(version))) {
        _debugLog("[TEXTORO] loadExpression - invalid resolved version: " + version + ", using v1.0");
        version = "v1.0";
    }

    // التحقق من الـ cache
    var cacheKey = key + "/" + version;
    if (_exprCache[cacheKey]) {
        _manageCacheSize(cacheKey); // تحديث ترتيب LRU
        return _exprCache[cacheKey];
    }
    
    // تحميل من الملف
    try {
        var filePath = getExpressionsPath() + category + "/" + version + "/" + name + ".js";
        var exprFile = new File(filePath);
        var loadedVersion = version; // F-06: تتبع النسخة الفعلية

        if (!exprFile.exists) {
            loadedVersion = "v1.0";
            _debugLog("[TEXTORO] WARNING: version " + version + " missing for " + key + ", downgraded to v1.0");
            filePath = getExpressionsPath() + category + "/v1.0/" + name + ".js";
            exprFile = new File(filePath);
        }

        if (exprFile.exists) {
            _debugLog("[TEXTORO] Loading from file: " + filePath);
            exprFile.encoding = "UTF-8"; // F-04: الترميز قبل الفتح
            if (exprFile.open("r")) {
                var content = exprFile.read();
                exprFile.close();
                if (typeof _minifyExpression === "function") {
                    content = _minifyExpression(content);
                }

                _debugLog("[TEXTORO] File loaded, length: " + content.length);

                var actualKey = key + "/" + loadedVersion;
                _manageCacheSize(actualKey);
                _exprCache[actualKey] = content;
                if (actualKey !== cacheKey) {
                    _manageCacheSize(cacheKey);
                    _exprCache[cacheKey] = content;
                }

                return content;
            }
        } else {
            _debugLog("[TEXTORO] File not found: " + filePath);
        }

    } catch(e) {
        _debugLog("[TEXTORO] Error loading expression: " + e.toString());
    }
    
    // Fallback to embedded
    _debugLog("[TEXTORO] Using embedded expression for: " + key);
    var embedded = _getEmbeddedExpression(category, name);
    
    // Cache embedded too
    _manageCacheSize(cacheKey);
    _exprCache[cacheKey] = embedded;
    
    return embedded;
}

/**
 * مسح الـ cache
 */
function clearExpressionCache() {
    _exprCache = {};
    _exprCacheKeys = [];
    _exprConfig = null;
    _debugLog("[TEXTORO] Expression cache cleared");
    return success("Expression cache cleared");
}

/**
 * إدارة حجم الـ Cache (LRU-style)
 */
function _manageCacheSize(newKey) {
    // إذا الـ key موجود، نقله للنهاية
    var existingIndex = -1;
    for (var i = 0; i < _exprCacheKeys.length; i++) {
        if (_exprCacheKeys[i] === newKey) {
            existingIndex = i;
            break;
        }
    }
    
    if (existingIndex !== -1) {
        _exprCacheKeys.splice(existingIndex, 1);
    }
    
    // إذا وصلنا للحد الأقصى، حذف الأقدم
    if (_exprCacheKeys.length >= EXPR_CACHE_LIMIT) {
        var oldestKey = _exprCacheKeys.shift();
        delete _exprCache[oldestKey];
        _debugLog("[TEXTORO] Cache cleanup: removed " + oldestKey);
    }
    
    _exprCacheKeys.push(newKey);
}

// ═══════════════════════════════════════════════════════════════════
// EXPRESSION BUILDERS - Public API
// ═══════════════════════════════════════════════════════════════════

function buildSourceTextExpr() {
    return loadExpression("typewriter", "sourceText");
}

function buildCursorRangeExpr() {
    return loadExpression("cursor", "range");
}

function buildCursorRangeEndExpr() {
    return loadExpression("cursor", "rangeEnd");
}

function buildBlurRangeExpr() {
    return loadExpression("typewriter", "blurRangeStart");
}

function buildBlurRangeEndExpr() {
    return loadExpression("typewriter", "blurRangeEnd");
}

function buildBlurAmountExpr() {
    return loadExpression("typewriter", "blurAmount");
}

function buildBlurRangeAmountExpr() {
    return 'var b = 0; try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; } ' +
        'if (b <= 0) { 0; } else { ' +
        'var cb = -1; try { var _ab = text.animator("Type Blur").property.blur; if (_ab && _ab.length >= 1) cb = _ab[0]; } catch(_eC) { cb = -1; } ' +
        'if (cb >= 0) { cb > 0 ? 100 : 0; } else { ' +
        'var auto = 1; try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; } ' +
        'var blurOut = 1; try { blurOut = effect("Blur Out")(1).value; } catch(e) { blurOut = 1; } ' +
        'if (auto == 1) { ' +
        'var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0; var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false; var m = thisLayer.marker; ' +
        'if (m && m.numKeys > 0) { for (var i = 1; i <= m.numKeys; i++) { var c = m.key(i).comment; var mt = m.key(i).time - inPoint; if (c == "IN_START") { inStart = mt; hasInStart = true; } else if (c == "IN_END") { inEnd = mt; hasInEnd = true; } else if (c == "OUT_START") { outStart = mt; hasOutStart = true; } else if (c == "OUT_END") { outEnd = mt; hasOutEnd = true; } } } ' +
        'if (!hasInStart && hasInEnd && inEnd > 0) { inStart = 0; hasInStart = true; } var curT = time - inPoint; ' +
        'var effInS = hasInStart ? inStart : 0; var effInE = (hasInEnd && inEnd > effInS) ? inEnd : (effInS + 2); ' +
        'var effOutE = (hasOutStart && hasOutEnd && outEnd > outStart) ? outEnd : (hasOutStart ? (outStart + 2) : -1); ' +
        'var inActive = (curT >= effInS && curT < effInE); ' +
        'var outActive = (blurOut == 1 && hasOutStart && effOutE > outStart && curT >= outStart && curT < effOutE); ' +
        '(inActive || outActive) ? 100 : 0; ' +
        '} else { var p = 0; try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; } (p > 0 && p < 100) ? 100 : 0; } ' +
        '} }';
}

function buildCursorBlinkExpr() {
    return loadExpression("cursor", "blink");
}

function buildBoxPathExpr() {
    return loadExpression("box", "path4corners");
}

function buildBoxSizeExpr() {
    return loadExpression("box", "size");
}

function buildBoxPositionExpr() {
    return loadExpression("box", "position");
}

// ═══════════════════════════════════════════════════════════════════
// INTERNAL EXPRESSION BUILDERS - Used by BoxManager
// ═══════════════════════════════════════════════════════════════════

/**
 * بناء Expression لحجم الصندوق
 */
function _buildRectSizeExpr() {
    return loadExpression("box", "size");
}

/**
 * بناء Expression لموقع الصندوق
 */
function _buildRectPositionExpr() {
    return loadExpression("box", "position");
}

/**
 * بناء Expression لمسار الصندوق (4 زوايا)
 */
function _build4CornersPathExpr() {
    var expr = loadExpression("box", "path4corners");
    _debugLog("[TEXTORO] _build4CornersPathExpr loaded, length: " + expr.length);
    _debugLog("[TEXTORO] Expression preview: " + expr.substring(0, 100));
    return expr;
}

/**
 * بناء Expression لمسار حدود الصندوق مع دعم تفعيل/تعطيل كل ضلع
 * @param {number} runIndex - 1 للمسار الرئيسي، 2 للمسار المقابل الثاني
 */
function _buildStrokePathExpr(runIndex) {
    var expr = loadExpression("box", "strokePath");
    var r = (runIndex === 2) ? 2 : 1;
    return expr.replace("var runIdx = 1;", "var runIdx = " + r + ";");
}

/**
 * بناء Expression لإخفاء الصندوق عند فراغ النص
 * @param {string} opacityControl - اسم التحكم بالشفافية
 * @param {number} [strokeRun] - 1 أو 2 لربط شفافية كل مسار حدود بتفعيل الأضلاع
 */
function _buildHideWhenEmptyExpr(opacityControl, strokeRun) {
    var expr = loadExpression("box", "hideWhenEmpty");
    expr = expr.replace("{{OPACITY_CONTROL}}", opacityControl);
    var _srPrefix =
        'var _srcS=(typeof hasParent!=="undefined")?(hasParent?parent:null):((typeof parent!=="undefined")?parent:null);' +
        'if(!_srcS){try{var _ttS=effect("Target Text")(1);if(_ttS&&!_ttS.name&&_ttS.value)_ttS=_ttS.value;if(_ttS!=null&&_ttS.name!="")_srcS=_ttS;}catch(_eT){}}' +
        'var _sT=1,_sR=1,_sB=1,_sL=1;' +
        'if(_srcS){' +
        'try{_sT=_srcS.effect("Stroke Top")(1).value?1:0;}catch(_e){}' +
        'try{_sR=_srcS.effect("Stroke Right")(1).value?1:0;}catch(_e){}' +
        'try{_sB=_srcS.effect("Stroke Bottom")(1).value?1:0;}catch(_e){}' +
        'try{_sL=_srcS.effect("Stroke Left")(1).value?1:0;}catch(_e){}' +
        '}';
    if (strokeRun === 1) {
        return _srPrefix +
            'if(!(_sT||_sR||_sB||_sL)){0;}else{\n' + expr + '\n}';
    }
    if (strokeRun === 2) {
        return _srPrefix +
            'if(!((_sT&&_sB&&!_sR&&!_sL)||(_sR&&_sL&&!_sT&&!_sB))){0;}else{\n' + expr + '\n}';
    }
    return expr;
}

// ═══════════════════════════════════════════════════════════════════
// VERSION MANAGEMENT
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على النسخ المتاحة
 */
function getAvailableVersions(category, name) {
    var versions = [];
    try {
        if (!_isAllowedExprTarget(category, name)) return ["v1.0"];
        var categoryPath = getExpressionsPath() + category + "/";
        var categoryFolder = new Folder(categoryPath);
        
        if (!categoryFolder.exists) return ["v1.0"];
        
        var subFolders = categoryFolder.getFiles(function(f) {
            return f instanceof Folder && f.name.indexOf("v") === 0;
        });
        
        for (var i = 0; i < subFolders.length; i++) {
            var exprFile = new File(subFolders[i].fsName + "/" + name + ".js");
            if (exprFile.exists) {
                versions.push(subFolders[i].name);
            }
        }
        
        // فرز رقمي صحيح (major.minor) حتى يأتي v2.0 بعد v1.10
        versions.sort(function(a, b) {
            var pa = String(a).replace(/^v/i, "").split(".");
            var pb = String(b).replace(/^v/i, "").split(".");
            var majA = parseInt(pa[0], 10) || 0, minA = parseInt(pa[1], 10) || 0;
            var majB = parseInt(pb[0], 10) || 0, minB = parseInt(pb[1], 10) || 0;
            if (majA !== majB) return majA - majB;
            return minA - minB;
        });
        
    } catch(e) { _debugLog("[TEXTORO] Warning: Could not get available versions: " + e.toString()); }
    
    return versions.length > 0 ? versions : ["v1.0"];
}

/**
 * تغيير النسخة النشطة
 */
function setActiveVersion(category, name, version) {
    try {
        if (!_isAllowedExprTarget(category, name) || !/^v\d+\.\d+$/.test(String(version))) {
            return false;
        }
        var config = loadExprConfig(true);
        if (!config) {
            config = { versions: {}, fallback: "v1.0" };
        }
        
        var key = category + "/" + name;
        config.versions[key] = String(version);

        // F-06: الكتابة في userData (قابلة للكتابة دائماً) وليس Program Files
        var userDir = new Folder(Folder.userData.fsName + "/TEXTORO");
        if (!userDir.exists) userDir.create();
        var configFile = new File(userDir.fsName + "/expressions_config.json");
        configFile.encoding = "UTF-8";
        if (!configFile.open("w")) return false;
        configFile.write(JSON.stringify({ versions: config.versions }, null, 2));
        configFile.close();

        clearExpressionCache();
        return true;
        
    } catch(e) {
        return false;
    }
}

// ═══════════════════════════════════════════════════════════════════
// JS WRAPPERS - للاستدعاء من JavaScript
// ═══════════════════════════════════════════════════════════════════

function getAvailableVersionsJS(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        if (typeof opts === "string") {
            opts = { category: opts, name: "sourceText" };
        }
        if (!opts.name) {
            if (opts.category === "cursor") opts.name = "blink";
            else if (opts.category === "box") opts.name = "path4corners";
            else opts.name = "sourceText";
        }
        var versions = getAvailableVersions(opts.category, opts.name);
        
        var config = loadExprConfig();
        var key = opts.category + "/" + opts.name;
        var current = "v1.0";
        
        if (config && config.versions && config.versions[key]) {
            current = config.versions[key];
        } else if (config && config.fallback) {
            current = config.fallback;
        }
        
        return success("", { versions: versions, current: current });
        
    } catch(e) {
        return error(e.toString());
    }
}

function setActiveVersionJS(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        if (opts instanceof Array) {
            opts = {
                category: opts[0],
                name: opts[1],
                version: opts[2]
            };
        }
        var result = setActiveVersion(opts.category, opts.name, opts.version);
        
        if (result) {
            return success("Version changed to " + opts.version);
        } else {
            return error("Failed to change version");
        }
        
    } catch(e) {
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// EMBEDDED EXPRESSIONS (FALLBACK) - النسخ الكاملة
// ═══════════════════════════════════════════════════════════════════

function _getEmbeddedExpression(category, name) {
    // ─────────────────────────────────────────────────────────────────
    // Typewriter sourceText - النسخة الكاملة مع كل الميزات
    // ─────────────────────────────────────────────────────────────────
    if (category === "typewriter" && name === "sourceText") {
        return '// TEXTORO Typewriter v1.4 (Embedded Fallback)\n' +
'var X = "";\n' +
'var customCursor = "";\n' +
'var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'var m = thisLayer.marker;\n' +
'if (m && m.numKeys > 0) {\n' +
'    for (var i = 1; i <= m.numKeys; i++) {\n' +
'        var c = m.key(i).comment; var t = m.key(i).time - inPoint;\n' +
'        if (c.indexOf("TW_TEXT:") == 0) X = c.substring(8);\n' +
'        else if (c.indexOf("CURSOR_CHAR:") == 0) customCursor = c.substring(12);\n' +
'        else if (c == "IN_START") { inStart = t; hasInStart = true; }\n' +
'        else if (c == "IN_END") { inEnd = t; hasInEnd = true; }\n' +
'        else if (c == "OUT_START") { outStart = t; hasOutStart = true; }\n' +
'        else if (c == "OUT_END") { outEnd = t; hasOutEnd = true; }\n' +
'    }\n' +
'}\n' +
'var liveMode = 0;\n' +
'try { liveMode = effect("Live Text")(1); } catch (e) { liveMode = 0; }\n' +
'if (liveMode == 1) {\n' +
'    try {\n' +
'        var __doc = value;\n' +
'        if (typeof __doc === "string") X = __doc;\n' +
'        else if (__doc && typeof __doc.text === "string") X = __doc.text;\n' +
'        else if (__doc !== null && __doc !== undefined) {\n' +
'            var __str = String(__doc);\n' +
'            if (__str !== "undefined" && __str !== "[object Object]") X = __str;\n' +
'        }\n' +
'    } catch (e) {}\n' +
'}\n' +
'var L = X.length;\n' +
'var progress = effect("TW Progress")(1);\n' +
'var auto = effect("TW Auto")(1);\n' +
'var reverse = effect("TW Reverse")(1);\n' +
'var randomSpeed = effect("Random Speed")(1) / 100;\n' +
'var showCursor = effect("Show Cursor")(1);\n' +
'var typeBlurVal = 0; try { typeBlurVal = effect("Type Blur")(1).value; } catch(e) { typeBlurVal = 0; }\n' +
'if (typeBlurVal > 0) showCursor = 0;\n' +
'var beforeText = effect("Cursor Before Text")(1);\n' +
'var cursorType = Math.round(effect("Cursor Type")(1));\n' +
'var cursorChars = ["|", "_", "\\u2588", "\\u258C", "\\u258E", "\\u25CF", "\\u25C6"];\n' +
'var spacing = Math.round(Math.max(0, effect("Cursor Spacing")(1)));\n' +
'var wordMode = effect("Word Mode")(1);\n' +
'var easingType = 1; var easingStrength = 1;\n' +
'try { easingType = Math.round(effect("Easing Type")(1)); } catch(e) {}\n' +
'try { easingStrength = effect("Easing Strength")(1) / 100; } catch(e) {}\n' +
'function applyEasing(t, type) { t = clamp(t, 0, 1); if (type == 0) return t; if (type == 1) return 1 - (1 - t) * (1 - t); if (type == 2) return t * t; return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }\n' +
'var effInStart = hasInStart ? inStart : 0;\n' +
'var inDuration = (hasInEnd && inEnd > effInStart) ? (inEnd - effInStart) : 2;\n' +
'var effInEnd = (hasInEnd && inEnd > effInStart) ? inEnd : (effInStart + inDuration);\n' +
'var outDuration = (hasOutStart && hasOutEnd && outEnd > outStart) ? (outEnd - outStart) : 2;\n' +
'var effOutEnd = hasOutStart ? ((hasOutEnd && outEnd > outStart) ? outEnd : (outStart + outDuration)) : -1;\n' +
'var p = 0; var currentTime = time - inPoint;\n' +
'if (auto == 1) {\n' +
'    if (currentTime < effInStart) p = 0;\n' +
'    else if (currentTime < effInEnd) {\n' +
'        var elapsed = currentTime - effInStart;\n' +
'        var linearP = clamp(elapsed / Math.max(0.001, inDuration), 0, 1);\n' +
'        var easedP = applyEasing(linearP, easingType);\n' +
'        var finalP = linearP + (easedP - linearP) * easingStrength;\n' +
'        if (randomSpeed > 0 && finalP > 0 && finalP < 1) { var phase = (index % 7) * 0.9; var kWave = 6 * Math.PI; var amp = Math.min(0.85, randomSpeed * 0.75); finalP = finalP + (amp / kWave) * (Math.sin(finalP * kWave + phase) - Math.sin(phase)); }\n' +
'        p = clamp(finalP * 100, 0, 100);\n' +
'    } else if (!hasOutStart || currentTime < outStart) p = 100;\n' +
'    else if (currentTime < effOutEnd) {\n' +
'        var elapsedOut = currentTime - outStart;\n' +
'        var linearP = clamp(elapsedOut / Math.max(0.001, outDuration), 0, 1);\n' +
'        var easedP = applyEasing(linearP, easingType);\n' +
'        p = 100 - (linearP + (easedP - linearP) * easingStrength) * 100;\n' +
'    } else p = 0;\n' +
'} else p = progress;\n' +
'p = clamp(p, 0, 100);\n' +
'var visibleText = "";\n' +
'if (wordMode == 1) {\n' +
'    var wordEnds = []; var inWord = false;\n' +
'    for (var wi = 0; wi < L; wi++) { var ch = X.charAt(wi); var isWs = (ch == " " || ch == "\\r" || ch == "\\n" || ch == "\\t"); if (!isWs && !inWord) inWord = true; else if (isWs && inWord) { wordEnds.push(wi); inWord = false; } }\n' +
'    if (inWord) wordEnds.push(L);\n' +
'    var W = wordEnds.length; var visibleCount = Math.floor(W * p / 100); if (reverse == 1) visibleCount = W - visibleCount;\n' +
'    if (visibleCount <= 0 || W == 0) visibleText = ""; else if (visibleCount >= W) visibleText = X; else visibleText = X.substring(0, wordEnds[visibleCount - 1]);\n' +
'} else {\n' +
'    var T = reverse == 1 ? Math.floor(L * (100 - p) / 100) : Math.floor(L * p / 100);\n' +
'    visibleText = X.substring(0, T);\n' +
'}\n' +
'var cursor = ""; var spaces = "";\n' +
'if (showCursor == 1) { cursor = (cursorType == -1 && customCursor != "") ? customCursor : cursorChars[clamp(cursorType, 0, 6)]; if (cursor.length > 0) { for (var i = 0; i < spacing; i++) spaces += " "; } }\n' +
'beforeText == 1 ? (cursor + spaces + visibleText) : (visibleText + spaces + cursor);';
    }

    // ─────────────────────────────────────────────────────────────────
    // Cursor range
    // ─────────────────────────────────────────────────────────────────
    if (category === "cursor" && name === "range") {
        return '// TEXTORO Cursor Range Selector (Percent Start)\n' +
'var _aeCharCount = function(s) { var n = 0; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); if (c == 13 || c == 10 || c == 3) continue; if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) { var c2 = s.charCodeAt(i + 1); if (c2 >= 0xDC00 && c2 <= 0xDFFF) i++; } n++; } return n; };\n' +
'var show = 0; try { show = effect("Show Cursor")(1).value; } catch(e) { show = 0; }\n' +
'var tb = 0; try { tb = effect("Type Blur")(1).value; } catch(e) { tb = 0; }\n' +
'if (tb > 0) show = 0;\n' +
'if (show == 0) {\n' +
'    0;\n' +
'} else {\n' +
'    var before = 0; try { before = effect("Cursor Before Text")(1).value; } catch(e) { before = 0; }\n' +
'    var _stP = text.sourceText; var rawTxt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);\n' +
'    var len = _aeCharCount(rawTxt);\n' +
'    if (len <= 0) 0;\n' +
'    else if (before == 1) 0;\n' +
'    else {\n' +
'        var curLen = 1; var ct = 0; try { ct = Math.round(effect("Cursor Type")(1).value); } catch(eCt) { ct = 0; }\n' +
'        if (ct == -1) { try { var pm = thisLayer.marker; if (pm && pm.numKeys > 0) { for (var mi = 1; mi <= pm.numKeys; mi++) { var mc = pm.key(mi).comment; if (mc && mc.indexOf("CURSOR_CHAR:") == 0 && mc.length > 12) { curLen = Math.max(1, _aeCharCount(mc.substring(12))); break; } } } } catch(eC) {} }\n' +
'        Math.max(0, (len - curLen) / len) * 100;\n' +
'    }\n' +
'}';
    }

    if (category === "cursor" && name === "rangeEnd") {
        return '// TEXTORO Cursor Range End Selector (Percent End)\n' +
'var _aeCharCount = function(s) { var n = 0; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); if (c == 13 || c == 10 || c == 3) continue; if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) { var c2 = s.charCodeAt(i + 1); if (c2 >= 0xDC00 && c2 <= 0xDFFF) i++; } n++; } return n; };\n' +
'var show = 0; try { show = effect("Show Cursor")(1).value; } catch(e) { show = 0; }\n' +
'var tb = 0; try { tb = effect("Type Blur")(1).value; } catch(e) { tb = 0; }\n' +
'if (tb > 0) show = 0;\n' +
'if (show == 0) {\n' +
'    0;\n' +
'} else {\n' +
'    var before = 0; try { before = effect("Cursor Before Text")(1).value; } catch(e) { before = 0; }\n' +
'    var _stP = text.sourceText; var rawTxt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);\n' +
'    var len = _aeCharCount(rawTxt);\n' +
'    if (len <= 0) 0;\n' +
'    else if (before == 1) {\n' +
'        var curLen = 1; var ct = 0; try { ct = Math.round(effect("Cursor Type")(1).value); } catch(eCt) { ct = 0; }\n' +
'        if (ct == -1) { try { var pm = thisLayer.marker; if (pm && pm.numKeys > 0) { for (var mi = 1; mi <= pm.numKeys; mi++) { var mc = pm.key(mi).comment; if (mc && mc.indexOf("CURSOR_CHAR:") == 0 && mc.length > 12) { curLen = Math.max(1, _aeCharCount(mc.substring(12))); break; } } } } catch(eC) {} }\n' +
'        Math.min(100, (curLen / len) * 100);\n' +
'    } else 100;\n' +
'}';
    }
    
    // ─────────────────────────────────────────────────────────────────
    // Cursor blink - النسخة الكاملة مع blinkInHold
    // ─────────────────────────────────────────────────────────────────
    if (category === "cursor" && name === "blink") {
        return '// TEXTORO Cursor Blink\n' +
'var showCursor = 1; try { showCursor = effect("Show Cursor")(1).value; } catch(e) { showCursor = 1; }\n' +
'var typeBlurVal = 0; try { typeBlurVal = effect("Type Blur")(1).value; } catch(e) { typeBlurVal = 0; }\n' +
'if (typeBlurVal > 0) showCursor = 0;\n' +
'var blinkSpeed = 2; try { blinkSpeed = Math.max(0.1, effect("Blink Speed")(1).value); } catch(e) { blinkSpeed = 2; }\n' +
'var blinkInHold = 1; try { blinkInHold = effect("Blink In Hold")(1).value; } catch(e) { blinkInHold = 1; }\n' +
'var auto = 1; try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }\n' +
'var twProg = 0; try { twProg = effect("TW Progress")(1).value; } catch(e) { twProg = 0; }\n' +
'var isRev = 0; try { isRev = effect("TW Reverse")(1).value; } catch(e) { isRev = 0; }\n' +
'var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0, blinkStart = 0, blinkEnd = 0;\n' +
'var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false, hasBlinkStart = false, hasBlinkEnd = false;\n' +
'var m = thisLayer.marker;\n' +
'if (m && m.numKeys > 0) {\n' +
'    for (var i = 1; i <= m.numKeys; i++) {\n' +
'        var c = m.key(i).comment; var t = m.key(i).time - inPoint;\n' +
'        if (c == "IN_START") { inStart = t; hasInStart = true; }\n' +
'        else if (c == "IN_END") { inEnd = t; hasInEnd = true; }\n' +
'        else if (c == "OUT_START") { outStart = t; hasOutStart = true; }\n' +
'        else if (c == "OUT_END") { outEnd = t; hasOutEnd = true; }\n' +
'        else if (c == "BLINK_START") { blinkStart = t; hasBlinkStart = true; }\n' +
'        else if (c == "BLINK_END") { blinkEnd = t; hasBlinkEnd = true; }\n' +
'    }\n' +
'}\n' +
'if (showCursor == 0) 100;\n' +
'else {\n' +
'    var currentTime = time - inPoint;\n' +
'    var effInStart = hasInStart ? inStart : 0;\n' +
'    var shouldBlink = false;\n' +
'    if (auto == 0) { if ((twProg > 0 && twProg < 100) || (blinkInHold == 1 && ((isRev == 0 && twProg >= 100) || (isRev == 1 && twProg <= 0)))) shouldBlink = true; }\n' +
'    else {\n' +
'        var effInEnd = (hasInEnd && inEnd > effInStart) ? inEnd : (effInStart + 2);\n' +
'        var effOutEnd = hasOutStart ? ((hasOutEnd && outEnd > outStart) ? outEnd : (outStart + 2)) : -1;\n' +
'        var inHoldPhase = (isRev == 0) ? (currentTime >= effInEnd && (!hasOutStart || currentTime < outStart)) : (currentTime < effInStart || (hasOutStart && currentTime >= effOutEnd));\n' +
'        var inEmptyPhase = (isRev == 1) && (currentTime >= effInEnd && (!hasOutStart || currentTime < outStart));\n' +
'        if (currentTime >= effInStart && currentTime < effInEnd) shouldBlink = true;\n' +
'        if (hasOutStart && currentTime >= outStart && currentTime < effOutEnd) shouldBlink = true;\n' +
'        var hasAnyBlinkMk = (hasBlinkStart || hasBlinkEnd);\n' +
'        var withinBlinkBounds = (!hasBlinkStart || currentTime >= blinkStart) && (!hasBlinkEnd || currentTime < blinkEnd);\n' +
'        if (hasAnyBlinkMk) {\n' +
'            if (withinBlinkBounds) {\n' +
'                if (inEmptyPhase) shouldBlink = false;\n' +
'                else if (inHoldPhase) { if (blinkInHold == 1) shouldBlink = true; }\n' +
'                else if (isRev == 0 && ((currentTime < effInStart && hasBlinkStart && currentTime >= blinkStart) || (hasOutStart && currentTime >= effOutEnd && hasBlinkEnd && currentTime < blinkEnd))) shouldBlink = true;\n' +
'            }\n' +
'        } else if (blinkInHold == 1 && inHoldPhase) shouldBlink = true;\n' +
'    }\n' +
'    if (!shouldBlink) 0;\n' +
'    else { var halfPeriod = 0.5 / blinkSpeed; var phaseIdx = Math.floor(currentTime / halfPeriod); (((phaseIdx % 2) + 2) % 2 == 0) ? 100 : 0; }\n' +
'}';
    }

    // ─────────────────────────────────────────────────────────────────
    // Box path4corners - احتياطي آمن ومحصّن ضد hasParent والانقلاب
    // ─────────────────────────────────────────────────────────────────
    var _boxRectPrelude =
'    var pL = 40, pR = 40, pT = 20, pB = 20;\n' +
'    try { pL = Math.max(0, parent.effect("Padding Left")(1).value); } catch(e) {}\n' +
'    try { pR = Math.max(0, parent.effect("Padding Right")(1).value); } catch(e) {}\n' +
'    try { pT = Math.max(0, parent.effect("Padding Top")(1).value); } catch(e) {}\n' +
'    try { pB = Math.max(0, parent.effect("Padding Bottom")(1).value); } catch(e) {}\n' +
'    var isLocked = 0; try { isLocked = parent.effect("Lock Box Size")(1).value; } catch(eL) {}\n' +
'    var inStart = 0, inEnd = 0, hasInS = false, hasInE = false;\n' +
'    try { var mk = parent.marker; if (mk && mk.numKeys > 0) { for (var mi = 1; mi <= mk.numKeys; mi++) { var mc = mk.key(mi).comment; if (mc == "IN_START") { inStart = mk.key(mi).time; hasInS = true; } else if (mc == "IN_END") { inEnd = mk.key(mi).time; hasInE = true; } } } } catch(eM) {}\n' +
'    var auto = 1, twProg = 100, isRev = 0; try { auto = parent.effect("TW Auto")(1).value; twProg = parent.effect("TW Progress")(1).value; } catch(eT) {} try { isRev = parent.effect("TW Reverse")(1).value; } catch(eR) {}\n' +
'    var hasFull = (isRev == 1) ? hasInS : hasInE; var fullT = (isRev == 1) ? inStart : inEnd;\n' +
'    var lkRect = null; if (auto == 0 || !hasFull) { try { var lw = parent.effect("Locked Width")(1).value, lh = parent.effect("Locked Height")(1).value; if (lw > 0 && lh > 5) lkRect = { left: parent.effect("Locked Left")(1).value, top: parent.effect("Locked Top")(1).value, width: lw, height: lh }; } catch(eLk) {} }\n' +
'    var rect = parent.sourceRectAtTime(time, false);\n' +
'    var fullRect = (auto == 1 && hasFull) ? parent.sourceRectAtTime(fullT, false) : (lkRect ? lkRect : rect);\n' +
'    if (isLocked == 1 && fullRect.width > 0) rect = fullRect;\n';

    if (category === "box" && name === "path4corners") {
        return 'var hasParent = false; try { hasParent = (parent != null && parent.name != ""); } catch(e) {}\n' +
'if (!hasParent) { value; } else {\n' + _boxRectPrelude +
'    var w = (isLocked == 1 && fullRect.width > 0) ? fullRect.width : rect.width;\n' +
'    var h = (fullRect.height > 5) ? fullRect.height : rect.height;\n' +
'    var left0 = (isLocked == 1 && fullRect.width > 0) ? fullRect.left : rect.left;\n' +
'    var top0 = (fullRect.height > 5) ? fullRect.top : rect.top;\n' +
'    var totalW = w + pL + pR, totalH = h + pT + pB;\n' +
'    var cx = left0 - pL + totalW/2, cy = top0 + h/2 + (pB - pT)/2;\n' +
'    var maxR = Math.max(0, Math.min(totalW, totalH) / 2);\n' +
'    var rTL = 0, rTR = 0, rBR = 0, rBL = 0;\n' +
'    try { rTL = Math.min(maxR, Math.max(0, parent.effect("Corner TL")(1).value)); } catch(e) {}\n' +
'    try { rTR = Math.min(maxR, Math.max(0, parent.effect("Corner TR")(1).value)); } catch(e) {}\n' +
'    try { rBR = Math.min(maxR, Math.max(0, parent.effect("Corner BR")(1).value)); } catch(e) {}\n' +
'    try { rBL = Math.min(maxR, Math.max(0, parent.effect("Corner BL")(1).value)); } catch(e) {}\n' +
'    var left = cx - totalW/2, right = cx + totalW/2, top = cy - totalH/2, bottom = cy + totalH/2, k = 0.5523;\n' +
'    var pts = [[left + rTL, top], [right - rTR, top], [right, top + rTR], [right, bottom - rBR], [right - rBR, bottom], [left + rBL, bottom], [left, bottom - rBL], [left, top + rTL]];\n' +
'    var inT = [[-rTL*k, 0], [0, 0], [0, -rTR*k], [0, 0], [rBR*k, 0], [0, 0], [0, rBL*k], [0, 0]];\n' +
'    var outT = [[0, 0], [rTR*k, 0], [0, 0], [0, rBR*k], [0, 0], [-rBL*k, 0], [0, 0], [0, -rTL*k]];\n' +
'    createPath(pts, inT, outT, true);\n' +
'}';
    }

    // ─────────────────────────────────────────────────────────────────
    // Box size - احتياطي آمن مع hasParent وLock Box Size
    // ─────────────────────────────────────────────────────────────────
    if (category === "box" && name === "size") {
        return 'var hasParent = false; try { hasParent = (parent != null && parent.name != ""); } catch(e) {}\n' +
'if (!hasParent) { value; } else {\n' + _boxRectPrelude +
'    var w = (isLocked == 1 && fullRect.width > 0) ? fullRect.width : rect.width;\n' +
'    var h = (fullRect.height > 5) ? fullRect.height : rect.height;\n' +
'    [w + pL + pR, h + pT + pB];\n' +
'}';
    }
    
    // ─────────────────────────────────────────────────────────────────
    // Box position - احتياطي آمن مع hasParent وLock Box Size
    // ─────────────────────────────────────────────────────────────────
    if (category === "box" && name === "position") {
        return 'var hasParent = false; try { hasParent = (parent != null && parent.name != ""); } catch(e) {}\n' +
'if (!hasParent) { value; } else {\n' + _boxRectPrelude +
'    var w = (isLocked == 1 && fullRect.width > 0) ? fullRect.width : rect.width;\n' +
'    var h = (fullRect.height > 5) ? fullRect.height : rect.height;\n' +
'    var left0 = (isLocked == 1 && fullRect.width > 0) ? fullRect.left : rect.left;\n' +
'    var top0 = (fullRect.height > 5) ? fullRect.top : rect.top;\n' +
'    var totalW = w + pL + pR;\n' +
'    var cx = left0 - pL + totalW/2;\n' +
'    [cx, top0 + h/2 + (pB - pT)/2];\n' +
'}';
    }
    
    if (category === "box" && name === "strokePath") {
        return 'var runIdx = 1;\n' +
'var hasParent = false; try { hasParent = (parent != null && parent.name != ""); } catch(e) {}\n' +
'if (!hasParent) { createPath([[0, 0], [1, 0]], [[0, 0], [0, 0]], [[0, 0], [0, 0]], false); } else {\n' +
'    var sT = 1, sR = 1, sB = 1, sL = 1;\n' +
'    try { sT = parent.effect("Stroke Top")(1).value ? 1 : 0; } catch(e0) {}\n' +
'    try { sR = parent.effect("Stroke Right")(1).value ? 1 : 0; } catch(e1) {}\n' +
'    try { sB = parent.effect("Stroke Bottom")(1).value ? 1 : 0; } catch(e2) {}\n' +
'    try { sL = parent.effect("Stroke Left")(1).value ? 1 : 0; } catch(e3) {}\n' +
'    var twoOppTB = (sT == 1 && sB == 1 && sR == 0 && sL == 0), twoOppRL = (sR == 1 && sL == 1 && sT == 0 && sB == 0);\n' +
'    if ((sT == 0 && sR == 0 && sB == 0 && sL == 0) || (runIdx == 2 && !twoOppTB && !twoOppRL)) {\n' +
'        createPath([[0, 0], [1, 0]], [[0, 0], [0, 0]], [[0, 0], [0, 0]], false);\n' +
'    } else {\n' + _boxRectPrelude +
'        var sw = 2; try { sw = Math.max(0, parent.effect("Stroke Width")(1).value); } catch(esw) {}\n' +
'        var sAl = 0; try { sAl = Math.round(parent.effect("Stroke Align")(1).value); } catch(esa) {}\n' +
'        var pOff = 0; try { pOff = parent.effect("Path Offset")(1).value; } catch(epo) {}\n' +
'        var eOff = pOff + ((sAl == 1) ? (-sw / 2) : ((sAl == 2) ? (sw / 2) : 0));\n' +
'        var w = (isLocked == 1 && fullRect.width > 0) ? fullRect.width : rect.width, h = (fullRect.height > 5) ? fullRect.height : rect.height;\n' +
'        var left0 = (isLocked == 1 && fullRect.width > 0) ? fullRect.left : rect.left, top0 = (fullRect.height > 5) ? fullRect.top : rect.top;\n' +
'        var totalW = w + pL + pR, totalH = h + pT + pB;\n' +
'        var cx = left0 - pL + totalW/2, cy = top0 + h/2 + (pB - pT)/2;\n' +
'        var left = cx - totalW/2 - eOff, right = cx + totalW/2 + eOff, top = cy - totalH/2 - eOff, bottom = cy + totalH/2 + eOff;\n' +
'        if (right < left) { var mx = (left+right)/2; left = mx; right = mx; } if (bottom < top) { var my = (top+bottom)/2; top = my; bottom = my; }\n' +
'        totalW = Math.max(0, right - left); totalH = Math.max(0, bottom - top);\n' +
'        var rTL = 0, rTR = 0, rBR = 0, rBL = 0, has4C = false;\n' +
'        try { rTL = Math.max(0, parent.effect("Corner TL")(1).value); has4C = true; } catch(ec) {}\n' +
'        if (has4C) { try { rTR = Math.max(0, parent.effect("Corner TR")(1).value); } catch(ec) {} try { rBR = Math.max(0, parent.effect("Corner BR")(1).value); } catch(ec) {} try { rBL = Math.max(0, parent.effect("Corner BL")(1).value); } catch(ec) {} }\n' +
'        else { var uR = 0; try { uR = Math.max(0, parent.effect("Corner Radius")(1).value); } catch(ec) {} rTL = rTR = rBR = rBL = uR; }\n' +
'        if (eOff != 0) { var sh = eOff - pOff; var b0 = (pOff>0)?(rTL+pOff):((rTL>0)?Math.max(0,rTL+pOff):0); var b1 = (pOff>0)?(rTR+pOff):((rTR>0)?Math.max(0,rTR+pOff):0); var b2 = (pOff>0)?(rBR+pOff):((rBR>0)?Math.max(0,rBR+pOff):0); var b3 = (pOff>0)?(rBL+pOff):((rBL>0)?Math.max(0,rBL+pOff):0); rTL = b0>0?Math.max(0,b0+sh):0; rTR = b1>0?Math.max(0,b1+sh):0; rBR = b2>0?Math.max(0,b2+sh):0; rBL = b3>0?Math.max(0,b3+sh):0; }\n' +
'        var maxR = Math.max(0, Math.min(totalW, totalH) / 2); rTL = Math.min(rTL, maxR); rTR = Math.min(rTR, maxR); rBR = Math.min(rBR, maxR); rBL = Math.min(rBL, maxR);\n' +
'        var k = 0.5523;\n' +
'        if (sT && sR && sB && sL) {\n' +
'            createPath([[left+rTL,top],[right-rTR,top],[right,top+rTR],[right,bottom-rBR],[right-rBR,bottom],[left+rBL,bottom],[left,bottom-rBL],[left,top+rTL]],\n' +
'                       [[-rTL*k,0],[0,0],[0,-rTR*k],[0,0],[rBR*k,0],[0,0],[0,rBL*k],[0,0]],\n' +
'                       [[0,0],[rTR*k,0],[0,0],[0,rBR*k],[0,0],[-rBL*k,0],[0,0],[0,-rTL*k]], true);\n' +
'        } else {\n' +
'            var ei = [{s:[left+rTL,top],e:[right-rTR,top],r:rTR,o:[rTR*k,0],i:[0,-rTR*k]},{s:[right,top+rTR],e:[right,bottom-rBR],r:rBR,o:[0,rBR*k],i:[rBR*k,0]},{s:[right-rBR,bottom],e:[left+rBL,bottom],r:rBL,o:[-rBL*k,0],i:[0,rBL*k]},{s:[left,bottom-rBL],e:[left,top+rTL],r:rTL,o:[0,-rTL*k],i:[-rTL*k,0]}];\n' +
'            var re = twoOppTB ? (runIdx==2?[2]:[0]) : (twoOppRL ? (runIdx==2?[3]:[1]) : (function(){var fl=[sT,sR,sB,sL],op=-1,out=[];for(var a=0;a<4;a++)if(!fl[a]){op=a;break;}for(var b=1;b<=4;b++){var x=(op+b)%4;if(fl[x])out.push(x);else if(out.length)break;}return out;})());\n' +
'            var pts=[ei[re[0]].s], inT=[[0,0]], outT=[[0,0]];\n' +
'            for(var q=0;q<re.length;q++){var ci=ei[re[q]]; if(q==re.length-1){pts.push(ci.e);inT.push([0,0]);outT.push([0,0]);} else if(ci.r>0.01){var ni=ei[re[q+1]];pts.push(ci.e);inT.push([0,0]);outT.push(ci.o);pts.push(ni.s);inT.push(ci.i);outT.push([0,0]);} else {pts.push(ci.e);inT.push([0,0]);outT.push([0,0]);}}\n' +
'            createPath(pts, inT, outT, false);\n' +
'        }\n' +
'    }\n' +
'}';
    }

    // ─────────────────────────────────────────────────────────────────
    // Box hideWhenEmpty - إخفاء الصندوق عند فراغ النص
    // ─────────────────────────────────────────────────────────────────
    if (category === "box" && name === "hideWhenEmpty") {
        return 'var srcL = null;\n' +
'try { if (parent != null && parent.name != "") srcL = parent; } catch(e) {}\n' +
'if (!srcL) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") srcL = _tt; } catch(eT) {} }\n' +
'if (!srcL) { value; }\n' +
'else {\n' +
'    var parentVisible = true;\n' +
'    try { parentVisible = (time >= srcL.inPoint && time < srcL.outPoint); } catch(eVis) { parentVisible = true; }\n' +
'    if (!parentVisible) { 0; } else {\n' +
'        var src = "";\n' +
'        try { var _stP = srcL.text.sourceText; src = String((_stP && _stP.value !== undefined) ? _stP.value : _stP); } catch(e) { src = ""; }\n' +
'        var hasTw = false, showCur = 0, beforeTxt = 0, curType = 0, tb = 0;\n' +
'        try { showCur = srcL.effect("Show Cursor")(1).value; hasTw = true; } catch(eS) {}\n' +
'        try { tb = srcL.effect("Type Blur")(1).value; } catch(eB) {}\n' +
'        if (tb > 0) showCur = 0;\n' +
'        var txt = src;\n' +
'        if (hasTw && showCur == 1) {\n' +
'            try { beforeTxt = srcL.effect("Cursor Before Text")(1).value; } catch(eBf) {}\n' +
'            try { curType = Math.round(srcL.effect("Cursor Type")(1).value); } catch(eCt) {}\n' +
'            var curStr = "";\n' +
'            if (curType == -1) {\n' +
'                try { var pm = srcL.marker; if (pm && pm.numKeys > 0) { for (var mi = 1; mi <= pm.numKeys; mi++) { var mc = pm.key(mi).comment; if (mc && mc.indexOf("CURSOR_CHAR:") == 0) { curStr = mc.substring(12); break; } } } } catch(eC) {}\n' +
'                if (!curStr) curStr = "|";\n' +
'            } else { var cArr = ["|", "_", "\\u2588", "\\u258C", "\\u258E", "\\u25CF", "\\u25C6"]; curStr = cArr[Math.max(0, Math.min(6, curType))]; }\n' +
'            if (curStr && txt.length >= curStr.length) {\n' +
'                if (beforeTxt == 1 && txt.indexOf(curStr) == 0) txt = txt.substring(curStr.length);\n' +
'                else if (beforeTxt == 0 && txt.lastIndexOf(curStr) == txt.length - curStr.length) txt = txt.substring(0, txt.length - curStr.length);\n' +
'            }\n' +
'        }\n' +
'        txt = txt.replace(/[\\s\\u200D]/g, "");\n' +
'        var ctrlVal = 100; try { ctrlVal = srcL.effect("{{OPACITY_CONTROL}}")(1).value; } catch(e) {}\n' +
'        txt.length > 0 ? clamp(ctrlVal, 0, 100) : 0;\n' +
'    }\n' +
'}';
    }
    
    // ─────────────────────────────────────────────────────────────
    // Typewriter Type Blur expressions
    // ─────────────────────────────────────────────────────────────
    if (category === "typewriter" && name === "blurAmount") {
        return '// TEXTORO Typewriter Blur Amount (Embedded Fallback)\n' +
'var b = 0; try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }\n' +
'if (b <= 0) { [0, 0]; } else {\n' +
'    var auto = 1; try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }\n' +
'    var blurOut = 1; try { blurOut = effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'    var isRev = 0; try { isRev = effect("TW Reverse")(1).value; } catch(e) { isRev = 0; }\n' +
'    if (auto == 1) {\n' +
'        var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'        var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'        var m = thisLayer.marker;\n' +
'        if (m && m.numKeys > 0) {\n' +
'            for (var i = 1; i <= m.numKeys; i++) {\n' +
'                var c = m.key(i).comment; var mt = m.key(i).time - inPoint;\n' +
'                if (c == "IN_START") { inStart = mt; hasInStart = true; }\n' +
'                else if (c == "IN_END") { inEnd = mt; hasInEnd = true; }\n' +
'                else if (c == "OUT_START") { outStart = mt; hasOutStart = true; }\n' +
'                else if (c == "OUT_END") { outEnd = mt; hasOutEnd = true; }\n' +
'            }\n' +
'        }\n' +
'        if (!hasInStart && hasInEnd && inEnd > 0) { inStart = 0; hasInStart = true; }\n' +
'        var curT = time - inPoint; var settleTime = 0.15;\n' +
'        if (hasInStart && hasInEnd && inEnd > inStart && curT >= inStart && curT < inEnd) {\n' +
'            if (isRev == 1) { var rInS = Math.min(settleTime, (inEnd - inStart) * 0.5); var rInE = curT - inStart; var rInF = (rInS > 0 && rInE < rInS) ? (rInE / rInS) : 1; var cBR = b * rInF; [cBR, cBR]; }\n' +
'            else { var timeLeft = inEnd - curT; var factor = (timeLeft < settleTime && timeLeft >= 0) ? (timeLeft / settleTime) : 1; var curB = b * factor; [curB, curB]; }\n' +
'        } else if (blurOut == 1 && hasOutStart && hasOutEnd && outEnd > outStart && curT >= outStart && curT < outEnd) {\n' +
'            if (isRev == 1) { var rOL = outEnd - curT; var rOF = (rOL < settleTime && rOL >= 0) ? (rOL / settleTime) : 1; var cBOR = b * rOF; [cBOR, cBOR]; }\n' +
'            else { var outSettle = Math.min(settleTime, (outEnd - outStart) * 0.5); var outElapsed = curT - outStart; var outFactor = (outSettle > 0 && outElapsed < outSettle) ? (outElapsed / outSettle) : 1; var curBOut = b * outFactor; [curBOut, curBOut]; }\n' +
'        } else if (!hasInEnd && !hasOutEnd) {\n' +
'            var p = 0; try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }\n' +
'            if (p <= 0 || p >= 100) [0, 0]; else { var curB2 = (isRev == 1) ? ((p < 10) ? b * (p / 10) : b) : ((p > 90) ? b * ((100 - p) / 10) : b); [curB2, curB2]; }\n' +
'        } else { [0, 0]; }\n' +
'    } else {\n' +
'        var p = 0; try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }\n' +
'        if (p <= 0 || p >= 100) [0, 0]; else { var curB = (isRev == 1) ? ((p < 10) ? b * (p / 10) : b) : ((p > 90) ? b * ((100 - p) / 10) : b); [curB, curB]; }\n' +
'    }\n' +
'}';
    }

    if (category === "typewriter" && name === "blurRangeStart") {
        return '// TEXTORO Typewriter Blur Range Start (Embedded Fallback)\n' +
'var b = 0; try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }\n' +
'if (b <= 0) { 100; } else {\n' +
'    var isDone = false; var auto = 1; try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }\n' +
'    var blurOut = 1; try { blurOut = effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'    if (auto == 1) {\n' +
'        var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0; var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false; var m = thisLayer.marker;\n' +
'        if (m && m.numKeys > 0) { for (var i = 1; i <= m.numKeys; i++) { var c = m.key(i).comment; var mt = m.key(i).time - inPoint; if (c == "IN_START") { inStart = mt; hasInStart = true; } else if (c == "IN_END") { inEnd = mt; hasInEnd = true; } else if (c == "OUT_START") { outStart = mt; hasOutStart = true; } else if (c == "OUT_END") { outEnd = mt; hasOutEnd = true; } } }\n' +
'        if (!hasInStart && hasInEnd && inEnd > 0) { inStart = 0; hasInStart = true; }\n' +
'        var curT = time - inPoint;\n' +
'        var inActive = (hasInStart && hasInEnd && inEnd > inStart && curT >= inStart && curT < inEnd);\n' +
'        var outActive = (blurOut == 1 && hasOutStart && hasOutEnd && outEnd > outStart && curT >= outStart && curT < outEnd);\n' +
'        if ((hasInStart && hasInEnd && inEnd > inStart) || (hasOutStart && hasOutEnd && outEnd > outStart)) { if (!inActive && !outActive) isDone = true; }\n' +
'        else { var p = 0; try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }; if (p <= 0 || p >= 100) isDone = true; }\n' +
'    } else { var p = 0; try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }; if (p <= 0 || p >= 100) isDone = true; }\n' +
'    if (isDone) { 0; } else {\n' +
'        var txt = (text.sourceText + "").replace(/[\\r\\n]/g, ""); var len = txt.length;\n' +
'        if (len <= 0) { 0; } else { var windowSize = 3; var startIdx = Math.max(0, len - windowSize); Math.max(0, (startIdx / len) * 100); }\n' +
'    }\n' +
'}';
    }

    if (category === "typewriter" && name === "blurRangeEnd") {
        return '// TEXTORO Typewriter Blur Range End (Embedded Fallback)\n' +
'var b = 0; try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }\n' +
'if (b <= 0) { 100; } else {\n' +
'    var isDone = false; var auto = 1; try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }\n' +
'    var blurOut = 1; try { blurOut = effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'    if (auto == 1) {\n' +
'        var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0; var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false; var m = thisLayer.marker;\n' +
'        if (m && m.numKeys > 0) { for (var i = 1; i <= m.numKeys; i++) { var c = m.key(i).comment; var mt = m.key(i).time - inPoint; if (c == "IN_START") { inStart = mt; hasInStart = true; } else if (c == "IN_END") { inEnd = mt; hasInEnd = true; } else if (c == "OUT_START") { outStart = mt; hasOutStart = true; } else if (c == "OUT_END") { outEnd = mt; hasOutEnd = true; } } }\n' +
'        if (!hasInStart && hasInEnd && inEnd > 0) { inStart = 0; hasInStart = true; }\n' +
'        var curT = time - inPoint;\n' +
'        var inActive = (hasInStart && hasInEnd && inEnd > inStart && curT >= inStart && curT < inEnd);\n' +
'        var outActive = (blurOut == 1 && hasOutStart && hasOutEnd && outEnd > outStart && curT >= outStart && curT < outEnd);\n' +
'        if ((hasInStart && hasInEnd && inEnd > inStart) || (hasOutStart && hasOutEnd && outEnd > outStart)) { if (!inActive && !outActive) isDone = true; }\n' +
'        else { var p = 0; try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }; if (p <= 0 || p >= 100) isDone = true; }\n' +
'    } else { var p = 0; try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }; if (p <= 0 || p >= 100) isDone = true; }\n' +
'    if (isDone) { 0; } else { var txt = (text.sourceText + "").replace(/[\\r\\n]/g, ""); var len = txt.length; if (len <= 0) 0; else 100; }\n' +
'}';
    }
    
    // Default fallback
    return '// Expression not found: ' + category + '/' + name;
}

_debugLog("[TEXTORO] ExpressionLoader module loaded!");
