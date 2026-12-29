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
    if (category === "typewriter" && name === "sourceText") {
        return '// TEXTORO Typewriter sourceText Expression v1.5\n' +
'// ES3-Safe Grapheme Cluster Segmentation + Live Text + Reverse/Word Mode Parity\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'// Supported ES3 Grapheme Rules:\n' +
'// - UTF-16 Surrogate Pairs (emojis), CRLF (\\r\\n)\n' +
'// - Arabic Tashkeel & Quranic marks (0610-061A, 064B-065F, 0670, 06D6-06ED)\n' +
'// - General Combining Marks (0300-036F, 1AB0-1AFF, 1DC0-1DFF, 20D0-20FF, FE20-FE2F) & Hebrew Nikud\n' +
'// - Variation Selectors (FE00-FE0F, Plane-14 E0100-E01EF), Keycap (20E3), Emoji Skin-Tone Modifiers\n' +
'// - ZWJ (200D) Emoji Sequences & 2-by-2 Regional Indicator Flag Pairs\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var X = "";\n' +
'var customCursor = "";\n' +
'var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'var m = thisLayer.marker;\n' +
'\n' +
'if (m && m.numKeys > 0) {\n' +
'    for (var i = 1; i <= m.numKeys; i++) {\n' +
'        var c = m.key(i).comment;\n' +
'        var t = m.key(i).time - inPoint;\n' +
'        if (!c) continue;\n' +
'        if (c.indexOf("TW_TEXT:") == 0) {\n' +
'            X = c.substring(8);\n' +
'        } else if (!customCursor && c.indexOf("CURSOR_CHAR:") == 0) {\n' +
'            customCursor = c.substring(12);\n' +
'        } else if (c == "IN_START") {\n' +
'            inStart = t; hasInStart = true;\n' +
'        } else if (c == "IN_END") {\n' +
'            inEnd = t; hasInEnd = true;\n' +
'        } else if (c == "OUT_START") {\n' +
'            outStart = t; hasOutStart = true;\n' +
'        } else if (c == "OUT_END") {\n' +
'            outEnd = t; hasOutEnd = true;\n' +
'        }\n' +
'    }\n' +
'}\n' +
'\n' +
'var liveMode = 0;\n' +
'try { liveMode = effect("Live Text")(1).value; } catch (e) { liveMode = 0; }\n' +
'if (liveMode == 1) {\n' +
'    try {\n' +
'        var __doc = value;\n' +
'        if (typeof __doc === "string") {\n' +
'            X = __doc;\n' +
'        } else if (__doc && typeof __doc.text === "string") {\n' +
'            X = __doc.text;\n' +
'        } else if (__doc !== null && __doc !== undefined) {\n' +
'            var __str = String(__doc);\n' +
'            if (__str !== "undefined" && __str !== "[object Object]") X = __str;\n' +
'        }\n' +
'    } catch (e) {}\n' +
'}\n' +
'var L = X.length;\n' +
'\n' +
'// ES3 Grapheme Cluster Boundary Builder (returns array of UTF-16 start offsets + final L)\n' +
'function _isCombiningBMP(u) {\n' +
'    return (u >= 0x0300 && u <= 0x036F) ||\n' +
'           (u >= 0x0591 && u <= 0x05BD) || u == 0x05BF || u == 0x05C1 || u == 0x05C2 || u == 0x05C4 || u == 0x05C5 || u == 0x05C7 ||\n' +
'           (u >= 0x0610 && u <= 0x061A) || (u >= 0x064B && u <= 0x065F) || u == 0x0670 || (u >= 0x06D6 && u <= 0x06ED) ||\n' +
'           (u >= 0x08D3 && u <= 0x08FF) || u == 0x200C ||\n' +
'           (u >= 0x093A && u <= 0x094F) || (u >= 0x0951 && u <= 0x0957) || (u >= 0x0962 && u <= 0x0963) ||\n' +
'           u == 0x0E31 || (u >= 0x0E34 && u <= 0x0E3A) || (u >= 0x0E47 && u <= 0x0E4E) ||\n' +
'           (u >= 0x1AB0 && u <= 0x1AFF) || (u >= 0x1DC0 && u <= 0x1DFF) ||\n' +
'           (u >= 0x20D0 && u <= 0x20FF) || u == 0x20E3 ||\n' +
'           (u >= 0xFE00 && u <= 0xFE0F) || (u >= 0xFE20 && u <= 0xFE2F);\n' +
'}\n' +
'function _isEmojiExtPair(hi, lo) {\n' +
'    // Skin tone modifiers U+1F3FB..U+1F3FF, Emoji Tag Sequences U+E0020..U+E007F, Plane-14 VS U+E0100..U+E01EF\n' +
'    return (hi == 0xD83C && lo >= 0xDFFB && lo <= 0xDFFF) ||\n' +
'           (hi == 0xDB40 && ((lo >= 0xDC20 && lo <= 0xDC7F) || (lo >= 0xDD00 && lo <= 0xDDEF)));\n' +
'}\n' +
'function _isRegionalIndicator(hi, lo) {\n' +
'    return (hi == 0xD83C && lo >= 0xDDE6 && lo <= 0xDDFF);\n' +
'}\n' +
'function _buildGraphemeStarts(str) {\n' +
'    var starts = [];\n' +
'    var len = str.length;\n' +
'    var idx = 0;\n' +
'    while (idx < len) {\n' +
'        starts.push(idx);\n' +
'        var c0 = str.charCodeAt(idx);\n' +
'        if (c0 == 0x0D && idx + 1 < len && str.charCodeAt(idx + 1) == 0x0A) {\n' +
'            idx += 2;\n' +
'            continue;\n' +
'        }\n' +
'        var isRI = false;\n' +
'        if (c0 >= 0xD800 && c0 <= 0xDBFF && idx + 1 < len) {\n' +
'            var lo0 = str.charCodeAt(idx + 1);\n' +
'            if (lo0 >= 0xDC00 && lo0 <= 0xDFFF) {\n' +
'                isRI = _isRegionalIndicator(c0, lo0);\n' +
'                idx += 2;\n' +
'            } else {\n' +
'                idx += 1;\n' +
'            }\n' +
'        } else {\n' +
'            idx += 1;\n' +
'        }\n' +
'        // Pair exactly 2 Regional Indicators into 1 Flag cluster\n' +
'        if (isRI && idx + 1 < len && _isRegionalIndicator(str.charCodeAt(idx), str.charCodeAt(idx + 1))) {\n' +
'            idx += 2;\n' +
'        }\n' +
'        // Consume combining marks, VS16, skin-tone modifiers, and ZWJ emoji chains\n' +
'        while (idx < len) {\n' +
'            var nx = str.charCodeAt(idx);\n' +
'            if (_isCombiningBMP(nx)) {\n' +
'                idx += 1;\n' +
'                continue;\n' +
'            }\n' +
'            if (nx >= 0xD800 && nx <= 0xDBFF && idx + 1 < len && _isEmojiExtPair(nx, str.charCodeAt(idx + 1))) {\n' +
'                idx += 2;\n' +
'                continue;\n' +
'            }\n' +
'            if (nx == 0x200D && idx + 1 < len) {\n' +
'                // ZWJ joins following emoji / cluster member atomically\n' +
'                idx += 1;\n' +
'                var zc = str.charCodeAt(idx);\n' +
'                if (zc >= 0xD800 && zc <= 0xDBFF && idx + 1 < len) {\n' +
'                    var zlo = str.charCodeAt(idx + 1);\n' +
'                    idx += (zlo >= 0xDC00 && zlo <= 0xDFFF) ? 2 : 1;\n' +
'                } else {\n' +
'                    idx += 1;\n' +
'                }\n' +
'                continue;\n' +
'            }\n' +
'            break;\n' +
'        }\n' +
'    }\n' +
'    starts.push(len);\n' +
'    return starts;\n' +
'}\n' +
'\n' +
'// Effect Controls\n' +
'var progress = 100;\n' +
'try { progress = effect("TW Progress")(1).value; } catch(e) { progress = 100; }\n' +
'var auto = 1;\n' +
'try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }\n' +
'var reverse = 0;\n' +
'try { reverse = effect("TW Reverse")(1).value; } catch(e) { reverse = 0; }\n' +
'var randomSpeed = 0;\n' +
'try { randomSpeed = effect("Random Speed")(1).value / 100; } catch(e) { randomSpeed = 0; }\n' +
'var showCursor = 0;\n' +
'try { showCursor = effect("Show Cursor")(1).value; } catch(e) { showCursor = 0; }\n' +
'var typeBlurVal = 0;\n' +
'try { typeBlurVal = effect("Type Blur")(1).value; } catch(e) { typeBlurVal = 0; }\n' +
'if (typeBlurVal > 0) showCursor = 0;\n' +
'var beforeText = 0;\n' +
'try { beforeText = effect("Cursor Before Text")(1).value; } catch(e) { beforeText = 0; }\n' +
'var cursorType = 0;\n' +
'try { cursorType = Math.round(effect("Cursor Type")(1).value); } catch(e) { cursorType = 0; }\n' +
'var cursorChars = ["|", "_", "\\u2588", "\\u258C", "\\u258E", "\\u25CF", "\\u25C6"];\n' +
'var spacing = 0;\n' +
'try { spacing = Math.round(Math.max(0, effect("Cursor Spacing")(1).value)); } catch(e) { spacing = 0; }\n' +
'var wordMode = 0;\n' +
'try { wordMode = effect("Word Mode")(1).value; } catch(e) { wordMode = 0; }\n' +
'\n' +
'var easingType = 1;\n' +
'var easingStrength = 1;\n' +
'try { easingType = Math.round(effect("Easing Type")(1).value); } catch(e) {}\n' +
'try { easingStrength = clamp(effect("Easing Strength")(1).value / 100, 0, 1); } catch(e) {}\n' +
'\n' +
'function applyEasing(t, type) {\n' +
'    t = clamp(t, 0, 1);\n' +
'    if (type == 0) return t;\n' +
'    if (type == 1) return 1 - (1 - t) * (1 - t);\n' +
'    if (type == 2) return t * t;\n' +
'    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;\n' +
'}\n' +
'\n' +
'function applyRandomMod(fp) {\n' +
'    if (randomSpeed > 0 && fp > 0 && fp < 1) {\n' +
'        var idxSeed = 1;\n' +
'        try { idxSeed = index; } catch(_eIdx) { idxSeed = 1; }\n' +
'        var phase = (idxSeed % 7) * 0.9;\n' +
'        var kWave = 6 * Math.PI;\n' +
'        var amp = Math.min(0.85, randomSpeed * 0.75);\n' +
'        fp = fp + (amp / kWave) * (Math.sin(fp * kWave + phase) - Math.sin(phase));\n' +
'    }\n' +
'    return clamp(fp, 0, 1);\n' +
'}\n' +
'\n' +
'var effInStart = hasInStart ? inStart : 0;\n' +
'var inDuration = (hasInEnd && inEnd > effInStart) ? (inEnd - effInStart) : 2;\n' +
'var effInEnd = effInStart + inDuration;\n' +
'var outDuration = (hasOutStart && hasOutEnd && outEnd > outStart) ? (outEnd - outStart) : 2;\n' +
'var effOutEnd = hasOutStart ? (outStart + outDuration) : -1;\n' +
'\n' +
'var p = 0;\n' +
'var currentTime = time - inPoint;\n' +
'\n' +
'if (auto == 1) {\n' +
'    if (currentTime < effInStart) {\n' +
'        p = 0;\n' +
'    } else if (currentTime < effInEnd) {\n' +
'        var elapsed = currentTime - effInStart;\n' +
'        var linearP = clamp(elapsed / Math.max(0.001, inDuration), 0, 1);\n' +
'        var easedP = applyEasing(linearP, easingType);\n' +
'        var finalP = applyRandomMod(linearP + (easedP - linearP) * easingStrength);\n' +
'        p = finalP * 100;\n' +
'    } else if (!hasOutStart || currentTime < outStart) {\n' +
'        p = 100;\n' +
'    } else if (currentTime < effOutEnd) {\n' +
'        var elapsedOut = currentTime - outStart;\n' +
'        var linearOut = clamp(elapsedOut / Math.max(0.001, outDuration), 0, 1);\n' +
'        var easedOut = applyEasing(linearOut, easingType);\n' +
'        var finalOut = applyRandomMod(linearOut + (easedOut - linearOut) * easingStrength);\n' +
'        p = 100 - finalOut * 100;\n' +
'    } else {\n' +
'        p = 0;\n' +
'    }\n' +
'} else {\n' +
'    p = progress;\n' +
'}\n' +
'p = clamp(p, 0, 100);\n' +
'\n' +
'var visibleText = "";\n' +
'if (L > 0) {\n' +
'    if (p <= 0) {\n' +
'        visibleText = (reverse == 1) ? ((wordMode == 1 && !/[^\\s\\u0003]/.test(X)) ? "" : X) : "";\n' +
'    } else if (p >= 100) {\n' +
'        visibleText = (reverse == 1) ? "" : ((wordMode == 1 && !/[^\\s\\u0003]/.test(X)) ? "" : X);\n' +
'    } else if (wordMode == 1) {\n' +
'        var wordEnds = [];\n' +
'        var inWord = false;\n' +
'        for (var wi = 0; wi < L; wi++) {\n' +
'            var ch = X.charAt(wi);\n' +
'            var isWs = (ch == " " || ch == "\\r" || ch == "\\n" || ch == "\\t" || ch == "\\u00A0" || ch == "\\u0003");\n' +
'            if (!isWs && !inWord) {\n' +
'                inWord = true;\n' +
'            } else if (isWs && inWord) {\n' +
'                wordEnds.push(wi);\n' +
'                inWord = false;\n' +
'            }\n' +
'        }\n' +
'        if (inWord) wordEnds.push(L);\n' +
'\n' +
'        var W = wordEnds.length;\n' +
'        var visibleCount = (W == 1)\n' +
'            ? ((reverse == 1) ? (p < 50 ? 1 : 0) : (p >= 50 ? 1 : 0))\n' +
'            : ((reverse == 1) ? (W - Math.floor(W * p / 100)) : Math.floor(W * p / 100));\n' +
'\n' +
'        if (visibleCount <= 0 || W == 0) {\n' +
'            visibleText = "";\n' +
'        } else if (visibleCount >= W) {\n' +
'            visibleText = X;\n' +
'        } else {\n' +
'            visibleText = X.substring(0, wordEnds[visibleCount - 1]);\n' +
'        }\n' +
'    } else {\n' +
'        var gStarts = _buildGraphemeStarts(X);\n' +
'        var G = gStarts.length - 1;\n' +
'        var T = (G == 1)\n' +
'            ? ((reverse == 1) ? (p < 50 ? 1 : 0) : (p >= 50 ? 1 : 0))\n' +
'            : ((reverse == 1) ? (G - Math.floor(G * p / 100)) : Math.floor(G * p / 100));\n' +
'        if (T <= 0) visibleText = "";\n' +
'        else if (T >= G) visibleText = X;\n' +
'        else visibleText = X.substring(0, gStarts[T]);\n' +
'    }\n' +
'}\n' +
'\n' +
'var cursor = "";\n' +
'var spaces = "";\n' +
'if (showCursor == 1) {\n' +
'    cursor = (cursorType == -1 && customCursor != "") ? customCursor : cursorChars[clamp(cursorType, 0, 6)];\n' +
'    if (cursor.length > 0 && visibleText.length > 0) {\n' +
'        for (var si = 0; si < spacing; si++) spaces += " ";\n' +
'    }\n' +
'}\n' +
'\n' +
'var outText = beforeText == 1 ? (cursor + spaces + visibleText) : (visibleText + spaces + cursor);\n' +
'var fontSizeCtrl = 0;\n' +
'try { fontSizeCtrl = effect("Font Size")(1).value; } catch(e) { fontSizeCtrl = 0; }\n' +
'var hasTrackCtrl = false;\n' +
'var trackCtrl = 0;\n' +
'try { trackCtrl = effect("Tracking")(1).value; hasTrackCtrl = true; } catch(e) { hasTrackCtrl = false; trackCtrl = 0; }\n' +
'var leadCtrl = 0;\n' +
'try { leadCtrl = effect("Line Spacing")(1).value; } catch(e) { leadCtrl = 0; }\n' +
'if ((fontSizeCtrl > 0 || hasTrackCtrl || leadCtrl > 0) && typeof style !== "undefined" && style && typeof style.setText === "function") {\n' +
'    var sObj = style;\n' +
'    if (fontSizeCtrl > 0 && typeof sObj.setFontSize === "function") sObj = sObj.setFontSize(Math.max(1, fontSizeCtrl));\n' +
'    if (hasTrackCtrl && typeof sObj.setTracking === "function") sObj = sObj.setTracking(trackCtrl);\n' +
'    if (leadCtrl > 0 && typeof sObj.setLeading === "function") {\n' +
'        if (typeof sObj.setAutoLeading === "function") sObj = sObj.setAutoLeading(false);\n' +
'        sObj = sObj.setLeading(Math.max(1, leadCtrl));\n' +
'    }\n' +
'    sObj.setText(outText);\n' +
'} else {\n' +
'    outText;\n' +
'}';
    }

    if (category === "cursor" && name === "range") {
        return '// TEXTORO Cursor Range Selector Expression v1.0 (Percent Start)\n' +
'// يحدد بداية نطاق المؤشر\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'// - عند تعطيل المؤشر (Show Cursor = 0 أو Type Blur مفعل): يعود بـ 0% مع End = 0% لعدم تحديد أي حرف نهائياً\n' +
'// - عند تفعيل المؤشر قبل النص (beforeText = 1): يبدأ من 0% (أول حرف هو المؤشر)\n' +
'// - عند المؤشر العادي عند رأس الكتابة (beforeText = 0): يبدأ من ((len - 1) / len) * 100\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var show = 0;\n' +
'try { show = effect("Show Cursor")(1).value; } catch(e) { show = 0; }\n' +
'var tb = 0;\n' +
'try { tb = effect("Type Blur")(1).value; } catch(e) { tb = 0; }\n' +
'if (tb > 0) show = 0;\n' +
'\n' +
'var _aeCharCount = function(s) {\n' +
'    var cnt = 0;\n' +
'    for (var ci = 0; ci < s.length; ci++) {\n' +
'        var cc = s.charCodeAt(ci);\n' +
'        if (cc >= 0xD800 && cc <= 0xDBFF && ci + 1 < s.length) {\n' +
'            var lo = s.charCodeAt(ci + 1);\n' +
'            if (lo >= 0xDC00 && lo <= 0xDFFF) ci++;\n' +
'        }\n' +
'        cnt++;\n' +
'    }\n' +
'    return cnt;\n' +
'};\n' +
'\n' +
'if (show == 0) {\n' +
'    0;\n' +
'} else {\n' +
'    var before = 0;\n' +
'    try { before = effect("Cursor Before Text")(1).value; } catch(e) { before = 0; }\n' +
'    if (before == 1) {\n' +
'        0;\n' +
'    } else {\n' +
'        var _stP = text.sourceText;\n' +
'        var txt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP).replace(/[\\r\\n\\u0003]/g, "");\n' +
'        var len = _aeCharCount(txt);\n' +
'        if (len <= 0) {\n' +
'            0;\n' +
'        } else {\n' +
'            var curLen = 1;\n' +
'            var ct = 0;\n' +
'            try { ct = Math.round(effect("Cursor Type")(1).value); } catch(eCt) { ct = 0; }\n' +
'            if (ct == -1) {\n' +
'                try {\n' +
'                    var pm = thisLayer.marker;\n' +
'                    if (pm && pm.numKeys > 0) {\n' +
'                        for (var mi = 1; mi <= pm.numKeys; mi++) {\n' +
'                            var mc = pm.key(mi).comment;\n' +
'                            if (mc && mc.indexOf("CURSOR_CHAR:") == 0 && mc.length > 12) {\n' +
'                                curLen = Math.max(1, _aeCharCount(mc.substring(12).replace(/[\\r\\n\\u0003]/g, "")));\n' +
'                                break;\n' +
'                            }\n' +
'                        }\n' +
'                    }\n' +
'                } catch(eC) {}\n' +
'            }\n' +
'            Math.max(0, (len - curLen) / len) * 100;\n' +
'        }\n' +
'    }\n' +
'}';
    }

    if (category === "cursor" && name === "rangeEnd") {
        return '// TEXTORO Cursor Range End Selector Expression v1.0 (Percent End)\n' +
'// يحدد نهاية نطاق المؤشر\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'// - عند تعطيل المؤشر (Show Cursor = 0 أو Type Blur مفعل): يعود بـ 0% مع Start = 0% لعدم تحديد أي حرف نهائياً\n' +
'// - عند تفعيل المؤشر قبل النص (beforeText = 1): ينتهي عند (1 / len) * 100 (تحديد الحرف الأول فقط)\n' +
'// - عند المؤشر العادي عند رأس الكتابة (beforeText = 0): ينتهي عند 100%\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var show = 0;\n' +
'try { show = effect("Show Cursor")(1).value; } catch(e) { show = 0; }\n' +
'var tb = 0;\n' +
'try { tb = effect("Type Blur")(1).value; } catch(e) { tb = 0; }\n' +
'if (tb > 0) show = 0;\n' +
'\n' +
'var _aeCharCount = function(s) {\n' +
'    var cnt = 0;\n' +
'    for (var ci = 0; ci < s.length; ci++) {\n' +
'        var cc = s.charCodeAt(ci);\n' +
'        if (cc >= 0xD800 && cc <= 0xDBFF && ci + 1 < s.length) {\n' +
'            var lo = s.charCodeAt(ci + 1);\n' +
'            if (lo >= 0xDC00 && lo <= 0xDFFF) ci++;\n' +
'        }\n' +
'        cnt++;\n' +
'    }\n' +
'    return cnt;\n' +
'};\n' +
'\n' +
'if (show == 0) {\n' +
'    0;\n' +
'} else {\n' +
'    var before = 0;\n' +
'    try { before = effect("Cursor Before Text")(1).value; } catch(e) { before = 0; }\n' +
'    var _stP = text.sourceText;\n' +
'    var txt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP).replace(/[\\r\\n\\u0003]/g, "");\n' +
'    if (txt.length <= 0) {\n' +
'        0;\n' +
'    } else if (before == 1) {\n' +
'        var len = _aeCharCount(txt);\n' +
'        var curLen = 1;\n' +
'        var ct = 0;\n' +
'        try { ct = Math.round(effect("Cursor Type")(1).value); } catch(eCt) { ct = 0; }\n' +
'        if (ct == -1) {\n' +
'            try {\n' +
'                var pm = thisLayer.marker;\n' +
'                if (pm && pm.numKeys > 0) {\n' +
'                    for (var mi = 1; mi <= pm.numKeys; mi++) {\n' +
'                        var mc = pm.key(mi).comment;\n' +
'                        if (mc && mc.indexOf("CURSOR_CHAR:") == 0 && mc.length > 12) {\n' +
'                            curLen = Math.max(1, _aeCharCount(mc.substring(12).replace(/[\\r\\n\\u0003]/g, "")));\n' +
'                            break;\n' +
'                        }\n' +
'                    }\n' +
'                }\n' +
'            } catch(eC) {}\n' +
'        }\n' +
'        Math.min(100, (curLen / len) * 100);\n' +
'    } else {\n' +
'        100;\n' +
'    }\n' +
'}';
    }

    if (category === "cursor" && name === "blink") {
        return '// TEXTORO Cursor Blink Opacity Expression v1.1\n' +
'// وميض المؤشر مع دعم التوقيتات السالبة (time < inPoint)، فصل BLINK_START/END عن Blink In Hold، وحماية Reverse Hold\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var showCursor = 1;\n' +
'try { showCursor = effect("Show Cursor")(1).value; } catch(e) { showCursor = 1; }\n' +
'var typeBlurVal = 0;\n' +
'try { typeBlurVal = effect("Type Blur")(1).value; } catch(e) { typeBlurVal = 0; }\n' +
'if (typeBlurVal > 0) showCursor = 0;\n' +
'\n' +
'if (showCursor == 0) {\n' +
'    100;\n' +
'} else {\n' +
'    var blinkSpeed = 2;\n' +
'    try { blinkSpeed = Math.max(0.1, effect("Blink Speed")(1).value); } catch(e) { blinkSpeed = 2; }\n' +
'\n' +
'    var blinkInHold = 1;\n' +
'    try { blinkInHold = effect("Blink In Hold")(1).value; } catch(e) { blinkInHold = 1; }\n' +
'\n' +
'    var auto = 1;\n' +
'    try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }\n' +
'    var twProg = 0;\n' +
'    try { twProg = effect("TW Progress")(1).value; } catch(e) { twProg = 0; }\n' +
'    var isRev = 0;\n' +
'    try { isRev = effect("TW Reverse")(1).value; } catch(e) { isRev = 0; }\n' +
'\n' +
'    // قراءة Markers بمؤشرات منطقية (تدعم inPoint < 0)\n' +
'    var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'    var blinkStart = 0, blinkEnd = 0;\n' +
'    var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'    var hasBlinkStart = false, hasBlinkEnd = false;\n' +
'    var m = thisLayer.marker;\n' +
'\n' +
'    if (m && m.numKeys > 0) {\n' +
'        for (var i = 1; i <= m.numKeys; i++) {\n' +
'            var comment = m.key(i).comment;\n' +
'            var t = m.key(i).time - inPoint;\n' +
'            if (comment == "IN_START") { inStart = t; hasInStart = true; }\n' +
'            else if (comment == "IN_END") { inEnd = t; hasInEnd = true; }\n' +
'            else if (comment == "OUT_START") { outStart = t; hasOutStart = true; }\n' +
'            else if (comment == "OUT_END") { outEnd = t; hasOutEnd = true; }\n' +
'            else if (comment == "BLINK_START") { blinkStart = t; hasBlinkStart = true; }\n' +
'            else if (comment == "BLINK_END") { blinkEnd = t; hasBlinkEnd = true; }\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var currentTime = time - inPoint;\n' +
'    var effInStart = hasInStart ? inStart : 0;\n' +
'    var shouldBlink = false;\n' +
'\n' +
'    if (auto == 0) {\n' +
'        if ((twProg > 0 && twProg < 100) || (blinkInHold == 1 && ((isRev == 0 && twProg >= 100) || (isRev == 1 && twProg <= 0)))) {\n' +
'            shouldBlink = true;\n' +
'        }\n' +
'    } else {\n' +
'        var effInEnd = (hasInEnd && inEnd > effInStart) ? inEnd : (effInStart + 2);\n' +
'        var effOutEnd = hasOutStart ? ((hasOutEnd && outEnd > outStart) ? outEnd : (outStart + 2)) : -1;\n' +
'        var inHoldPhase = (isRev == 0)\n' +
'            ? (currentTime >= effInEnd && (!hasOutStart || currentTime < outStart))\n' +
'            : (currentTime < effInStart || (hasOutStart && currentTime >= effOutEnd));\n' +
'        var inEmptyPhase = (isRev == 1) && (currentTime >= effInEnd && (!hasOutStart || currentTime < outStart));\n' +
'\n' +
'        // 1. وميض أثناء الكتابة (IN phase)\n' +
'        if (currentTime >= effInStart && currentTime < effInEnd) {\n' +
'            shouldBlink = true;\n' +
'        }\n' +
'        // 2. وميض أثناء الحذف (OUT phase)\n' +
'        if (hasOutStart && currentTime >= outStart && currentTime < effOutEnd) {\n' +
'            shouldBlink = true;\n' +
'        }\n' +
'        // 3. نافذة BLINK_START..BLINK_END الصريحة (فصل وجود الماركرز عن حدود الوقت لمنع تجاوز BLINK_END مع Blink In Hold)\n' +
'        var hasAnyBlinkMk = (hasBlinkStart || hasBlinkEnd);\n' +
'        var withinBlinkBounds = (!hasBlinkStart || currentTime >= blinkStart) && (!hasBlinkEnd || currentTime < blinkEnd);\n' +
'        if (hasAnyBlinkMk) {\n' +
'            if (withinBlinkBounds) {\n' +
'                if (inEmptyPhase) {\n' +
'                    shouldBlink = false;\n' +
'                } else if (inHoldPhase) {\n' +
'                    if (blinkInHold == 1) shouldBlink = true;\n' +
'                } else {\n' +
'                    var inExplicitPre = (isRev == 0 && currentTime < effInStart && hasBlinkStart && currentTime >= blinkStart);\n' +
'                    var inExplicitPost = (isRev == 0 && hasOutStart && currentTime >= effOutEnd && hasBlinkEnd && currentTime < blinkEnd);\n' +
'                    if (inExplicitPre || inExplicitPost) shouldBlink = true;\n' +
'                }\n' +
'            }\n' +
'        } else if (blinkInHold == 1 && inHoldPhase) {\n' +
'            // 4. وميض في فترة الانتظار الافتراضية عند غياب BLINK_START/BLINK_END\n' +
'            shouldBlink = true;\n' +
'        }\n' +
'    }\n' +
'\n' +
'    if (!shouldBlink) {\n' +
'        0;\n' +
'    } else {\n' +
'        var halfPeriod = 0.5 / blinkSpeed;\n' +
'        var phaseIdx = Math.floor(currentTime / halfPeriod);\n' +
'        (((phaseIdx % 2) + 2) % 2 == 0) ? 100 : 0;\n' +
'    }\n' +
'}';
    }

    if (category === "box" && name === "path4corners") {
        return '// TEXTORO Box 4-Corners Path Expression v1.8\n' +
'// حساب مسار الزوايا الـ4 بتقليص نسبي (CSS Proportional Clamping) + حذف النقاط المكررة عند r=0\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var srcL = (typeof hasParent !== "undefined") ? (hasParent ? parent : null) : ((typeof parent !== "undefined") ? parent : null);\n' +
'if (!srcL) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") srcL = _tt; } catch(eT) {} }\n' +
'\n' +
'if (!srcL) {\n' +
'    createPath([[-50,-25],[50,-25],[50,25],[-50,25]], [], [], true);\n' +
'} else {\n' +
'    var pL = 0, pR = 0, pT = 0, pB = 0;\n' +
'    try { pL = Math.max(0, srcL.effect("Padding Left")(1).value); } catch(e) { pL = 40; }\n' +
'    try { pR = Math.max(0, srcL.effect("Padding Right")(1).value); } catch(e) { pR = 40; }\n' +
'    try { pT = Math.max(0, srcL.effect("Padding Top")(1).value); } catch(e) { pT = 20; }\n' +
'    try { pB = Math.max(0, srcL.effect("Padding Bottom")(1).value); } catch(e) { pB = 20; }\n' +
'\n' +
'    var isLocked = 0;\n' +
'    try { isLocked = srcL.effect("Lock Box Size")(1).value; } catch(e) { isLocked = 0; }\n' +
'\n' +
'    var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'    var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'    var fullTxt = "";\n' +
'    var m = srcL.marker;\n' +
'    if (m && m.numKeys > 0) {\n' +
'        for (var i = 1; i <= m.numKeys; i++) {\n' +
'            var mc = m.key(i).comment;\n' +
'            var mt = m.key(i).time;\n' +
'            if (mc == "IN_START") { inStart = mt; hasInStart = true; }\n' +
'            else if (mc == "IN_END") { inEnd = mt; hasInEnd = true; }\n' +
'            else if (mc == "OUT_START") { outStart = mt; hasOutStart = true; }\n' +
'            else if (mc == "OUT_END") { outEnd = mt; hasOutEnd = true; }\n' +
'            else if (mc && mc.indexOf("TW_TEXT:") == 0) fullTxt = mc.substring(8);\n' +
'        }\n' +
'    }\n' +
'    var pInPt = 0;\n' +
'    try { pInPt = srcL.inPoint; } catch(eInP) {}\n' +
'    if (!hasInStart && hasInEnd && inEnd > pInPt) { inStart = pInPt; hasInStart = true; }\n' +
'\n' +
'    var auto = 1, hasTWCtrl = false;\n' +
'    try { auto = srcL.effect("TW Auto")(1).value; hasTWCtrl = true; } catch(e) { auto = 1; }\n' +
'    var twProg = 100;\n' +
'    if (hasTWCtrl) {\n' +
'        try { twProg = srcL.effect("TW Progress")(1).value; } catch(eP2) { twProg = 100; }\n' +
'    }\n' +
'    var isRev = 0;\n' +
'    try { isRev = srcL.effect("TW Reverse")(1).value; } catch(eRev) { isRev = 0; }\n' +
'    var frameDur = 0.04;\n' +
'    try { frameDur = thisComp.frameDuration; } catch(eFD) { frameDur = 0.04; }\n' +
'\n' +
'    var effInS = hasInStart ? inStart : pInPt;\n' +
'    var hasValidInEnd = (hasInEnd && inEnd > effInS);\n' +
'    var effInE = hasValidInEnd ? inEnd : (effInS + 2);\n' +
'    var effOutE = (hasOutEnd && outEnd > outStart) ? outEnd : (hasOutStart ? (outStart + 2) : -1);\n' +
'\n' +
'    var bEff = 0;\n' +
'    var tb = 0;\n' +
'    try { tb = srcL.effect("Type Blur")(1).value; } catch(e) { tb = 0; }\n' +
'    if (tb > 0) {\n' +
'        var blurOut = 1;\n' +
'        try { blurOut = srcL.effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'        if (auto == 1) {\n' +
'            var settleTime = 0.15;\n' +
'            if (hasInStart || hasInEnd || hasTWCtrl) {\n' +
'                if (effInE > effInS && time >= effInS && time < effInE) {\n' +
'                    var inSet = Math.min(settleTime, (effInE - effInS) * 0.5);\n' +
'                    if (isRev == 1) {\n' +
'                        var revInElap = time - effInS;\n' +
'                        var revInF = (inSet > 0 && revInElap < inSet) ? (revInElap / inSet) : 1;\n' +
'                        bEff = tb * revInF;\n' +
'                    } else {\n' +
'                        var timeLeft = effInE - time;\n' +
'                        var factor = (inSet > 0 && timeLeft < inSet && timeLeft >= 0) ? (timeLeft / inSet) : 1;\n' +
'                        bEff = tb * factor;\n' +
'                    }\n' +
'                } else if (blurOut == 1 && hasOutStart && effOutE > outStart && time >= outStart && time < effOutE) {\n' +
'                    var outSet = Math.min(settleTime, (effOutE - outStart) * 0.5);\n' +
'                    if (isRev == 1) {\n' +
'                        var revOutLeft = effOutE - time;\n' +
'                        var revOutF = (outSet > 0 && revOutLeft < outSet && revOutLeft >= 0) ? (revOutLeft / outSet) : 1;\n' +
'                        bEff = tb * revOutF;\n' +
'                    } else {\n' +
'                        var outElapsed = time - outStart;\n' +
'                        var outFactor = (outSet > 0 && outElapsed < outSet) ? (outElapsed / outSet) : 1;\n' +
'                        bEff = tb * outFactor;\n' +
'                    }\n' +
'                }\n' +
'            }\n' +
'        } else {\n' +
'            var progVel = 0;\n' +
'            try { var _pv = srcL.effect("TW Progress")(1).velocity; if (typeof _pv === "number") progVel = _pv; } catch(ePV) {}\n' +
'            var skipManOut = (blurOut == 0 && ((isRev == 0 && progVel < -0.01) || (isRev == 1 && progVel > 0.01)));\n' +
'            if (!skipManOut && twProg > 0 && twProg < 100) {\n' +
'                bEff = (isRev == 1) ? ((twProg < 10) ? tb * (twProg / 10) : tb) : ((twProg > 90) ? tb * ((100 - twProg) / 10) : tb);\n' +
'            }\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var hasSampleFull = (isRev == 1) ? hasInStart : hasValidInEnd;\n' +
'    var sampleFullT = (isRev == 1) ? ((tb > 0 && inStart - frameDur >= pInPt) ? (inStart - frameDur) : inStart) : effInE;\n' +
'\n' +
'    var useLockedFallback = ((isLocked == 1 && (!hasTWCtrl || auto == 0 || !hasSampleFull)) || (hasTWCtrl && (auto == 0 || !hasSampleFull)));\n' +
'    var lockedRect = null;\n' +
'    if (useLockedFallback) {\n' +
'        try {\n' +
'            var lkW = srcL.effect("Locked Width")(1).value;\n' +
'            var lkH = srcL.effect("Locked Height")(1).value;\n' +
'            var lkL = srcL.effect("Locked Left")(1).value;\n' +
'            var lkT = srcL.effect("Locked Top")(1).value;\n' +
'            if (lkW > 0 && lkH > 5) lockedRect = { left: lkL, top: lkT, width: lkW, height: lkH };\n' +
'        } catch(eLk) {}\n' +
'    }\n' +
'\n' +
'    var liveRect, fullRect;\n' +
'    var hasCleanFull = false;\n' +
'    var isHoldSteady = (auto == 1 && bEff == 0 && (\n' +
'        (isRev == 0 && hasValidInEnd && time >= effInE && (!hasOutStart || time < outStart)) ||\n' +
'        (isRev == 1 && hasInStart && time < inStart) ||\n' +
'        (isRev == 1 && hasOutStart && effOutE > outStart && time >= effOutE)\n' +
'    ));\n' +
'    if (isLocked == 1) {\n' +
'        if (auto == 1 && hasSampleFull) {\n' +
'            fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'            liveRect = fullRect;\n' +
'            if (fullRect.width <= 0) {\n' +
'                if (!lockedRect && hasTWCtrl) {\n' +
'                    try {\n' +
'                        var lkW2 = srcL.effect("Locked Width")(1).value;\n' +
'                        var lkH2 = srcL.effect("Locked Height")(1).value;\n' +
'                        var lkL2 = srcL.effect("Locked Left")(1).value;\n' +
'                        var lkT2 = srcL.effect("Locked Top")(1).value;\n' +
'                        if (lkW2 > 0 && lkH2 > 5) lockedRect = { left: lkL2, top: lkT2, width: lkW2, height: lkH2 };\n' +
'                    } catch(eLk2) {}\n' +
'                }\n' +
'                if (lockedRect) {\n' +
'                    fullRect = lockedRect;\n' +
'                    liveRect = lockedRect;\n' +
'                    hasCleanFull = true;\n' +
'                } else {\n' +
'                    liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                    fullRect = liveRect;\n' +
'                    hasCleanFull = (bEff == 0);\n' +
'                }\n' +
'            } else {\n' +
'                hasCleanFull = true;\n' +
'            }\n' +
'        } else if (lockedRect) {\n' +
'            fullRect = lockedRect;\n' +
'            liveRect = lockedRect;\n' +
'            hasCleanFull = true;\n' +
'        } else if (hasSampleFull && auto == 0) {\n' +
'            var pAtLk = twProg;\n' +
'            try { pAtLk = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePLk) {}\n' +
'            var lkSampleIsFull = (isRev == 1) ? (pAtLk <= 0) : (pAtLk >= 100);\n' +
'            if (lkSampleIsFull) {\n' +
'                fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                liveRect = fullRect;\n' +
'                hasCleanFull = (fullRect.width > 0);\n' +
'            } else {\n' +
'                liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            }\n' +
'        } else {\n' +
'            fullRect = srcL.sourceRectAtTime(hasSampleFull ? sampleFullT : time, false);\n' +
'            liveRect = fullRect;\n' +
'            if (fullRect.width <= 0 && hasSampleFull) {\n' +
'                liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            } else {\n' +
'                hasCleanFull = (hasSampleFull || bEff == 0);\n' +
'            }\n' +
'        }\n' +
'    } else if (isHoldSteady) {\n' +
'        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'        fullRect = liveRect;\n' +
'        hasCleanFull = true;\n' +
'    } else if (!hasSampleFull || auto == 0) {\n' +
'        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'        var hasLiveGeo0 = (liveRect.width > 0 || liveRect.height > 0);\n' +
'        if (lockedRect) {\n' +
'            fullRect = lockedRect;\n' +
'            hasCleanFull = true;\n' +
'        } else if (hasSampleFull && (hasLiveGeo0 || bEff > 0) && auto == 0) {\n' +
'            var pAtSample = twProg;\n' +
'            try { pAtSample = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePS) {}\n' +
'            var sampleIsFull = (isRev == 1) ? (pAtSample <= 0) : (pAtSample >= 100);\n' +
'            if (sampleIsFull) {\n' +
'                fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                hasCleanFull = (fullRect.width > 0);\n' +
'            } else {\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            }\n' +
'        } else {\n' +
'            fullRect = liveRect;\n' +
'            hasCleanFull = (bEff == 0);\n' +
'        }\n' +
'    } else {\n' +
'        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'        if (liveRect.width > 0 || liveRect.height > 0 || bEff > 0) {\n' +
'            fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'            if (fullRect.width <= 0 && hasTWCtrl && !lockedRect) {\n' +
'                try {\n' +
'                    var lkW3 = srcL.effect("Locked Width")(1).value;\n' +
'                    var lkH3 = srcL.effect("Locked Height")(1).value;\n' +
'                    var lkL3 = srcL.effect("Locked Left")(1).value;\n' +
'                    var lkT3 = srcL.effect("Locked Top")(1).value;\n' +
'                    if (lkW3 > 0 && lkH3 > 5) lockedRect = { left: lkL3, top: lkT3, width: lkW3, height: lkH3 };\n' +
'                } catch(eLk3) {}\n' +
'            }\n' +
'            if (fullRect.width <= 0 && lockedRect) {\n' +
'                fullRect = lockedRect;\n' +
'                hasCleanFull = true;\n' +
'            } else {\n' +
'                hasCleanFull = (fullRect.width > 0);\n' +
'            }\n' +
'        } else {\n' +
'            fullRect = liveRect;\n' +
'            hasCleanFull = (bEff == 0);\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var curL = liveRect.left;\n' +
'    var curR = liveRect.left + liveRect.width;\n' +
'    var curT = liveRect.top;\n' +
'    var curH = liveRect.height;\n' +
'    var hasLiveGlyph = (liveRect.width > 0 || liveRect.height > 0);\n' +
'    var skipBlurMath = (isLocked == 1 && hasCleanFull && fullRect.width > 0);\n' +
'    if (!skipBlurMath && bEff > 0 && hasLiveGlyph) {\n' +
'        var dirTxt = "";\n' +
'        try {\n' +
'            var _stP = srcL.text.sourceText;\n' +
'            dirTxt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);\n' +
'        } catch(eDT) {}\n' +
'        var cleanDir = dirTxt.replace(/[\\r\\n\\u0003]/g, "");\n' +
'        var cleanDirLen = cleanDir.length;\n' +
'        var isLiveTxt = 0;\n' +
'        try { isLiveTxt = srcL.effect("Live Text")(1).value; } catch(eLT) {}\n' +
'        var dirRef = "";\n' +
'        if (isLiveTxt == 1) {\n' +
'            try {\n' +
'                if (hasSampleFull && srcL.text.sourceText && typeof srcL.text.sourceText.valueAtTime === "function") {\n' +
'                    var _stRef = srcL.text.sourceText.valueAtTime(sampleFullT);\n' +
'                    dirRef = String((_stRef && _stRef.value !== undefined) ? _stRef.value : _stRef);\n' +
'                } else {\n' +
'                    dirRef = dirTxt;\n' +
'                }\n' +
'            } catch(ePre) { dirRef = dirTxt; }\n' +
'        } else {\n' +
'            dirRef = fullTxt ? fullTxt : dirTxt;\n' +
'        }\n' +
'        if (!dirRef) dirRef = dirTxt;\n' +
'\n' +
'        var headIsLeft = false;\n' +
'        var arCnt = 0, latCnt = 0;\n' +
'        for (var ci = 0; ci < dirRef.length && ci < 120; ci++) {\n' +
'            var code = dirRef.charCodeAt(ci);\n' +
'            if ((code >= 0x0590 && code <= 0x05FF) || (code >= 0x0600 && code <= 0x06FF) ||\n' +
'                (code >= 0x0750 && code <= 0x077F) || (code >= 0x08A0 && code <= 0x08FF) ||\n' +
'                (code >= 0xFB50 && code <= 0xFDFF) || (code >= 0xFE70 && code <= 0xFEFC)) {\n' +
'                arCnt++;\n' +
'            } else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||\n' +
'                       (code >= 0x00C0 && code <= 0x024F) || (code >= 0x0370 && code <= 0x04FF)) {\n' +
'                latCnt++;\n' +
'            }\n' +
'        }\n' +
'        if (arCnt > latCnt) {\n' +
'            headIsLeft = true;\n' +
'        } else if (latCnt > arCnt) {\n' +
'            headIsLeft = false;\n' +
'        } else {\n' +
'            try { headIsLeft = (srcL.effect("Box RTL")(1).value == 1); } catch(eBR) { headIsLeft = false; }\n' +
'        }\n' +
'\n' +
'        var trailWs = 0;\n' +
'        for (var wi = cleanDirLen - 1; wi >= 0; wi--) {\n' +
'            var wc = cleanDir.charAt(wi);\n' +
'            if (wc == " " || wc == "\\t" || wc == "\\u00A0") trailWs++;\n' +
'            else break;\n' +
'        }\n' +
'        var effHeadBlur = bEff;\n' +
'        if (trailWs >= 3) effHeadBlur = 0;\n' +
'        else if (trailWs == 2) effHeadBlur = bEff * 0.25;\n' +
'        else if (trailWs == 1) effHeadBlur = bEff * 0.6;\n' +
'\n' +
'        var hasFullB = (hasCleanFull && fullRect.width > 0);\n' +
'        var fullL = fullRect.left;\n' +
'        var fullR = fullRect.left + fullRect.width;\n' +
'        var hasMultiNl = (dirTxt.indexOf("\\r") !== -1 || dirTxt.indexOf("\\n") !== -1 || dirTxt.indexOf("\\u0003") !== -1);\n' +
'        if (effHeadBlur > 1.5 && hasMultiNl) {\n' +
'            var mlLines = dirTxt.split(/\\r\\n|\\r|\\n|\\u0003/);\n' +
'            if (mlLines.length > 1) {\n' +
'                var actLine = mlLines[mlLines.length - 1].replace(/^\\s+|\\s+$/g, "");\n' +
'                var maxPrevLen = 0;\n' +
'                for (var li = 0; li < mlLines.length - 1; li++) {\n' +
'                    var pl = mlLines[li].replace(/^\\s+|\\s+$/g, "").length;\n' +
'                    if (pl > maxPrevLen) maxPrevLen = pl;\n' +
'                }\n' +
'                if (actLine.length >= 1 && maxPrevLen > actLine.length + 2) {\n' +
'                    effHeadBlur = 0;\n' +
'                } else if (hasFullB && actLine.length >= 1) {\n' +
'                    var edgeTol = Math.min(1.5, effHeadBlur * 0.4);\n' +
'                    if (!headIsLeft && Math.abs((liveRect.left + liveRect.width) - fullR) <= edgeTol) {\n' +
'                        effHeadBlur = 0;\n' +
'                    } else if (headIsLeft && Math.abs(liveRect.left - fullL) <= edgeTol) {\n' +
'                        effHeadBlur = 0;\n' +
'                    }\n' +
'                }\n' +
'            }\n' +
'        }\n' +
'        var wmB = 0;\n' +
'        try { wmB = srcL.effect("Word Mode")(1).value; } catch(eWMB) {}\n' +
'        var trimmedClean = cleanDir.replace(/^[ \\t\\u00A0]+|[ \\t\\u00A0]+$/g, "");\n' +
'        var allVisBlurred = (effHeadBlur > 0 && !hasMultiNl) && (\n' +
'            (wmB == 1) ? (trimmedClean.length > 0 && !/[ \\t\\u00A0]/.test(trimmedClean)) : (cleanDirLen > 0 && cleanDirLen <= 3)\n' +
'        );\n' +
'        var liveMidX = liveRect.left + liveRect.width * 0.5;\n' +
'        var isCenteredGeo = hasFullB\n' +
'            ? (Math.abs(liveMidX - (fullRect.left + fullRect.width * 0.5)) <= 2.0 && liveRect.left > fullL + 1 && (liveRect.left + liveRect.width) < fullR - 1)\n' +
'            : (Math.abs(liveMidX) <= 2.0);\n' +
'        if (headIsLeft) {\n' +
'            curL += effHeadBlur;\n' +
'            if (allVisBlurred && isCenteredGeo) {\n' +
'                curR -= effHeadBlur;\n' +
'            }\n' +
'        } else {\n' +
'            curR -= effHeadBlur;\n' +
'            if (allVisBlurred && isCenteredGeo) {\n' +
'                curL += effHeadBlur;\n' +
'            }\n' +
'        }\n' +
'        if (hasFullB && curL < fullL) curL = fullL;\n' +
'        if (hasFullB && curR > fullR) curR = fullR;\n' +
'        if (curR < curL) {\n' +
'            if (isCenteredGeo) {\n' +
'                var midX0 = (curL + curR) / 2;\n' +
'                curL = midX0; curR = midX0;\n' +
'            } else if (headIsLeft) {\n' +
'                curL = curR;\n' +
'            } else {\n' +
'                curR = curL;\n' +
'            }\n' +
'        }\n' +
'        if (effHeadBlur > 0) {\n' +
'            var midY = curT + curH / 2;\n' +
'            curH = Math.max(0, curH - 2 * bEff);\n' +
'            curT = midY - curH / 2;\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var w = 0, h = 0, left0 = 0, top0 = 0;\n' +
'    var useCleanFullV = (hasCleanFull && fullRect.height > 5);\n' +
'    if (isLocked == 1) {\n' +
'        w = (hasCleanFull && fullRect.width > 0) ? fullRect.width : Math.max(0, curR - curL);\n' +
'        h = useCleanFullV ? fullRect.height : curH;\n' +
'        left0 = (hasCleanFull && fullRect.width > 0) ? fullRect.left : ((curR >= curL) ? curL : (curL + curR) / 2);\n' +
'        top0 = useCleanFullV ? fullRect.top : curT;\n' +
'    } else {\n' +
'        h = useCleanFullV ? fullRect.height : curH;\n' +
'        top0 = useCleanFullV ? fullRect.top : curT;\n' +
'\n' +
'        if (hasLiveGlyph) {\n' +
'            w = Math.max(0, curR - curL);\n' +
'            left0 = (curR >= curL) ? curL : (curL + curR) / 2;\n' +
'        } else {\n' +
'            w = 0;\n' +
'            var isRTL = 0;\n' +
'            try { isRTL = srcL.effect("Box RTL")(1).value; } catch(e) { isRTL = 0; }\n' +
'            left0 = (isRTL == 1 && fullRect.width > 0) ? (fullRect.left + fullRect.width) : fullRect.left;\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var totalW = Math.max(0, w + pL + pR);\n' +
'    var totalH = Math.max(0, h + pT + pB);\n' +
'    var cx = left0 - pL + totalW / 2;\n' +
'    var cy = top0 + h / 2 + (pB - pT) / 2;\n' +
'\n' +
'    var fullR = 0;\n' +
'    try { fullR = srcL.effect("Corner Full Round")(1).value; } catch(eFR) {}\n' +
'    var rTL = 0, rTR = 0, rBR = 0, rBL = 0;\n' +
'    if (fullR == 1) {\n' +
'        var pillR = Math.min(totalW, totalH) / 2;\n' +
'        rTL = pillR; rTR = pillR; rBR = pillR; rBL = pillR;\n' +
'    } else {\n' +
'        try { rTL = Math.max(0, srcL.effect("Corner TL")(1).value); } catch(e) {}\n' +
'        try { rTR = Math.max(0, srcL.effect("Corner TR")(1).value); } catch(e) {}\n' +
'        try { rBR = Math.max(0, srcL.effect("Corner BR")(1).value); } catch(e) {}\n' +
'        try { rBL = Math.max(0, srcL.effect("Corner BL")(1).value); } catch(e) {}\n' +
'    }\n' +
'\n' +
'    // تقليص نسبي قياسي (CSS Proportional Radius Clamping) يحفظ الزوايا غير المتماثلة دون تقاطع\n' +
'    var fScale = 1;\n' +
'    if (rTL + rTR > totalW && rTL + rTR > 0) fScale = Math.min(fScale, totalW / (rTL + rTR));\n' +
'    if (rBL + rBR > totalW && rBL + rBR > 0) fScale = Math.min(fScale, totalW / (rBL + rBR));\n' +
'    if (rTL + rBL > totalH && rTL + rBL > 0) fScale = Math.min(fScale, totalH / (rTL + rBL));\n' +
'    if (rTR + rBR > totalH && rTR + rBR > 0) fScale = Math.min(fScale, totalH / (rTR + rBR));\n' +
'    if (fScale < 0) fScale = 0;\n' +
'    rTL *= fScale; rTR *= fScale; rBR *= fScale; rBL *= fScale;\n' +
'\n' +
'    var left = cx - totalW / 2;\n' +
'    var right = cx + totalW / 2;\n' +
'    var top = cy - totalH / 2;\n' +
'    var bottom = cy + totalH / 2;\n' +
'\n' +
'    var k = 0.55228475;\n' +
'    var pts = [], inT = [], outT = [];\n' +
'\n' +
'    // إصدار نقطة واحدة نظيفة عند الزوايا الحادة (r < 0.001) ونقطتين بمنحنى Bezier عند الزوايا المستديرة\n' +
'    if (rTL >= 0.001) {\n' +
'        pts.push([left + rTL, top]); inT.push([-rTL * k, 0]); outT.push([0, 0]);\n' +
'    } else {\n' +
'        pts.push([left, top]); inT.push([0, 0]); outT.push([0, 0]);\n' +
'    }\n' +
'    if (rTR >= 0.001) {\n' +
'        pts.push([right - rTR, top]); inT.push([0, 0]); outT.push([rTR * k, 0]);\n' +
'        pts.push([right, top + rTR]); inT.push([0, -rTR * k]); outT.push([0, 0]);\n' +
'    } else {\n' +
'        pts.push([right, top]); inT.push([0, 0]); outT.push([0, 0]);\n' +
'    }\n' +
'    if (rBR >= 0.001) {\n' +
'        pts.push([right, bottom - rBR]); inT.push([0, 0]); outT.push([0, rBR * k]);\n' +
'        pts.push([right - rBR, bottom]); inT.push([rBR * k, 0]); outT.push([0, 0]);\n' +
'    } else {\n' +
'        pts.push([right, bottom]); inT.push([0, 0]); outT.push([0, 0]);\n' +
'    }\n' +
'    if (rBL >= 0.001) {\n' +
'        pts.push([left + rBL, bottom]); inT.push([0, 0]); outT.push([-rBL * k, 0]);\n' +
'        pts.push([left, bottom - rBL]); inT.push([0, rBL * k]); outT.push([0, 0]);\n' +
'    } else {\n' +
'        pts.push([left, bottom]); inT.push([0, 0]); outT.push([0, 0]);\n' +
'    }\n' +
'    if (rTL >= 0.001) {\n' +
'        pts.push([left, top + rTL]); inT.push([0, 0]); outT.push([0, -rTL * k]);\n' +
'    }\n' +
'\n' +
'    // دمج الرؤوس المتطابقة (Pill -> 6 نقاط ناعمة C1، Circle -> 4 نقاط ناعمة بلا شقوق)\n' +
'    var mPts = [], mIn = [], mOut = [];\n' +
'    for (var mi = 0; mi < pts.length; mi++) {\n' +
'        var curP = pts[mi], curI = inT[mi], curO = outT[mi];\n' +
'        if (mPts.length > 0 &&\n' +
'            Math.abs(curP[0] - mPts[mPts.length - 1][0]) < 1e-3 &&\n' +
'            Math.abs(curP[1] - mPts[mPts.length - 1][1]) < 1e-3) {\n' +
'            mOut[mOut.length - 1] = curO;\n' +
'        } else {\n' +
'            mPts.push(curP); mIn.push(curI); mOut.push(curO);\n' +
'        }\n' +
'    }\n' +
'    if (mPts.length > 1 &&\n' +
'        Math.abs(mPts[mPts.length - 1][0] - mPts[0][0]) < 1e-3 &&\n' +
'        Math.abs(mPts[mPts.length - 1][1] - mPts[0][1]) < 1e-3) {\n' +
'        mIn[0] = mIn[mIn.length - 1];\n' +
'        mPts.pop(); mIn.pop(); mOut.pop();\n' +
'    }\n' +
'\n' +
'    createPath(mPts, mIn, mOut, true);\n' +
'}';
    }

    if (category === "box" && name === "size") {
        return '// TEXTORO Box Size Expression v1.8\n' +
'// حساب حجم الصندوق مع دعم Unparented (Target Text)، النصوص الضيقة، BiDi الكامل، وتحسين الأداء\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var srcL = (typeof hasParent !== "undefined") ? (hasParent ? parent : null) : ((typeof parent !== "undefined") ? parent : null);\n' +
'if (!srcL) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") srcL = _tt; } catch(eT) {} }\n' +
'\n' +
'if (!srcL) {\n' +
'    value;\n' +
'} else {\n' +
'    var pL = 0, pR = 0, pT = 0, pB = 0;\n' +
'    try { pL = Math.max(0, srcL.effect("Padding Left")(1).value); } catch(e) { pL = 40; }\n' +
'    try { pR = Math.max(0, srcL.effect("Padding Right")(1).value); } catch(e) { pR = 40; }\n' +
'    try { pT = Math.max(0, srcL.effect("Padding Top")(1).value); } catch(e) { pT = 20; }\n' +
'    try { pB = Math.max(0, srcL.effect("Padding Bottom")(1).value); } catch(e) { pB = 20; }\n' +
'\n' +
'    var isLocked = 0;\n' +
'    try { isLocked = srcL.effect("Lock Box Size")(1).value; } catch(e) { isLocked = 0; }\n' +
'\n' +
'    // قراءة جميع Markers في حلقة واحدة فقط (بمؤشرات منطقية لدعم inPoint < 0)\n' +
'    var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'    var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'    var fullTxt = "";\n' +
'    var m = srcL.marker;\n' +
'    if (m && m.numKeys > 0) {\n' +
'        for (var i = 1; i <= m.numKeys; i++) {\n' +
'            var mc = m.key(i).comment;\n' +
'            var mt = m.key(i).time;\n' +
'            if (mc == "IN_START") { inStart = mt; hasInStart = true; }\n' +
'            else if (mc == "IN_END") { inEnd = mt; hasInEnd = true; }\n' +
'            else if (mc == "OUT_START") { outStart = mt; hasOutStart = true; }\n' +
'            else if (mc == "OUT_END") { outEnd = mt; hasOutEnd = true; }\n' +
'            else if (mc && mc.indexOf("TW_TEXT:") == 0) fullTxt = mc.substring(8);\n' +
'        }\n' +
'    }\n' +
'    var pInPt = 0;\n' +
'    try { pInPt = srcL.inPoint; } catch(eInP) {}\n' +
'    if (!hasInStart && hasInEnd && inEnd > pInPt) { inStart = pInPt; hasInStart = true; }\n' +
'\n' +
'    var auto = 1, hasTWCtrl = false;\n' +
'    try { auto = srcL.effect("TW Auto")(1).value; hasTWCtrl = true; } catch(e) { auto = 1; }\n' +
'    var twProg = 100;\n' +
'    if (hasTWCtrl) {\n' +
'        try { twProg = srcL.effect("TW Progress")(1).value; } catch(eP2) { twProg = 100; }\n' +
'    }\n' +
'    var isRev = 0;\n' +
'    try { isRev = srcL.effect("TW Reverse")(1).value; } catch(eRev) { isRev = 0; }\n' +
'    var frameDur = 0.04;\n' +
'    try { frameDur = thisComp.frameDuration; } catch(eFD) { frameDur = 0.04; }\n' +
'\n' +
'    var effInS = hasInStart ? inStart : pInPt;\n' +
'    var hasValidInEnd = (hasInEnd && inEnd > effInS);\n' +
'    var effInE = hasValidInEnd ? inEnd : (effInS + 2);\n' +
'    var effOutE = (hasOutEnd && outEnd > outStart) ? outEnd : (hasOutStart ? (outStart + 2) : -1);\n' +
'\n' +
'    // حساب الضبابية الحركية الفعالة (Type Blur) لمرحلتي IN و OUT مع سقف settle متناظر\n' +
'    var bEff = 0;\n' +
'    var tb = 0;\n' +
'    try { tb = srcL.effect("Type Blur")(1).value; } catch(e) { tb = 0; }\n' +
'    if (tb > 0) {\n' +
'        var blurOut = 1;\n' +
'        try { blurOut = srcL.effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'        if (auto == 1) {\n' +
'            var settleTime = 0.15;\n' +
'            if (hasInStart || hasInEnd || hasTWCtrl) {\n' +
'                if (effInE > effInS && time >= effInS && time < effInE) {\n' +
'                    var inSet = Math.min(settleTime, (effInE - effInS) * 0.5);\n' +
'                    if (isRev == 1) {\n' +
'                        var revInElap = time - effInS;\n' +
'                        var revInF = (inSet > 0 && revInElap < inSet) ? (revInElap / inSet) : 1;\n' +
'                        bEff = tb * revInF;\n' +
'                    } else {\n' +
'                        var timeLeft = effInE - time;\n' +
'                        var factor = (inSet > 0 && timeLeft < inSet && timeLeft >= 0) ? (timeLeft / inSet) : 1;\n' +
'                        bEff = tb * factor;\n' +
'                    }\n' +
'                } else if (blurOut == 1 && hasOutStart && effOutE > outStart && time >= outStart && time < effOutE) {\n' +
'                    var outSet = Math.min(settleTime, (effOutE - outStart) * 0.5);\n' +
'                    if (isRev == 1) {\n' +
'                        var revOutLeft = effOutE - time;\n' +
'                        var revOutF = (outSet > 0 && revOutLeft < outSet && revOutLeft >= 0) ? (revOutLeft / outSet) : 1;\n' +
'                        bEff = tb * revOutF;\n' +
'                    } else {\n' +
'                        var outElapsed = time - outStart;\n' +
'                        var outFactor = (outSet > 0 && outElapsed < outSet) ? (outElapsed / outSet) : 1;\n' +
'                        bEff = tb * outFactor;\n' +
'                    }\n' +
'                }\n' +
'            }\n' +
'        } else {\n' +
'            var progVel = 0;\n' +
'            try { var _pv = srcL.effect("TW Progress")(1).velocity; if (typeof _pv === "number") progVel = _pv; } catch(ePV) {}\n' +
'            var skipManOut = (blurOut == 0 && ((isRev == 0 && progVel < -0.01) || (isRev == 1 && progVel > 0.01)));\n' +
'            if (!skipManOut && twProg > 0 && twProg < 100) {\n' +
'                bEff = (isRev == 1) ? ((twProg < 10) ? tb * (twProg / 10) : tb) : ((twProg > 90) ? tb * ((100 - twProg) / 10) : tb);\n' +
'            }\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var hasSampleFull = (isRev == 1) ? hasInStart : hasValidInEnd;\n' +
'    var sampleFullT = (isRev == 1) ? ((tb > 0 && inStart - frameDur >= pInPt) ? (inStart - frameDur) : inStart) : effInE;\n' +
'\n' +
'    // خفض استدعاءات sourceRectAtTime مع دعم Lock Box Size على النص العادي والوضع اليدوي\n' +
'    var useLockedFallback = ((isLocked == 1 && (!hasTWCtrl || auto == 0 || !hasSampleFull)) || (hasTWCtrl && (auto == 0 || !hasSampleFull)));\n' +
'    var lockedRect = null;\n' +
'    if (useLockedFallback) {\n' +
'        try {\n' +
'            var lkW = srcL.effect("Locked Width")(1).value;\n' +
'            var lkH = srcL.effect("Locked Height")(1).value;\n' +
'            var lkL = srcL.effect("Locked Left")(1).value;\n' +
'            var lkT = srcL.effect("Locked Top")(1).value;\n' +
'            if (lkW > 0 && lkH > 5) lockedRect = { left: lkL, top: lkT, width: lkW, height: lkH };\n' +
'        } catch(eLk) {}\n' +
'    }\n' +
'\n' +
'    var liveRect, fullRect;\n' +
'    var hasCleanFull = false;\n' +
'    var isHoldSteady = (auto == 1 && bEff == 0 && (\n' +
'        (isRev == 0 && hasValidInEnd && time >= effInE && (!hasOutStart || time < outStart)) ||\n' +
'        (isRev == 1 && hasInStart && time < inStart) ||\n' +
'        (isRev == 1 && hasOutStart && effOutE > outStart && time >= effOutE)\n' +
'    ));\n' +
'    if (isLocked == 1) {\n' +
'        if (auto == 1 && hasSampleFull) {\n' +
'            fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'            liveRect = fullRect;\n' +
'            if (fullRect.width <= 0) {\n' +
'                if (!lockedRect && hasTWCtrl) {\n' +
'                    try {\n' +
'                        var lkW2 = srcL.effect("Locked Width")(1).value;\n' +
'                        var lkH2 = srcL.effect("Locked Height")(1).value;\n' +
'                        var lkL2 = srcL.effect("Locked Left")(1).value;\n' +
'                        var lkT2 = srcL.effect("Locked Top")(1).value;\n' +
'                        if (lkW2 > 0 && lkH2 > 5) lockedRect = { left: lkL2, top: lkT2, width: lkW2, height: lkH2 };\n' +
'                    } catch(eLk2) {}\n' +
'                }\n' +
'                if (lockedRect) {\n' +
'                    fullRect = lockedRect;\n' +
'                    liveRect = lockedRect;\n' +
'                    hasCleanFull = true;\n' +
'                } else {\n' +
'                    liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                    fullRect = liveRect;\n' +
'                    hasCleanFull = (bEff == 0);\n' +
'                }\n' +
'            } else {\n' +
'                hasCleanFull = true;\n' +
'            }\n' +
'        } else if (lockedRect) {\n' +
'            fullRect = lockedRect;\n' +
'            liveRect = lockedRect;\n' +
'            hasCleanFull = true;\n' +
'        } else if (hasSampleFull && auto == 0) {\n' +
'            var pAtLk = twProg;\n' +
'            try { pAtLk = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePLk) {}\n' +
'            var lkSampleIsFull = (isRev == 1) ? (pAtLk <= 0) : (pAtLk >= 100);\n' +
'            if (lkSampleIsFull) {\n' +
'                fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                liveRect = fullRect;\n' +
'                hasCleanFull = (fullRect.width > 0);\n' +
'            } else {\n' +
'                liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            }\n' +
'        } else {\n' +
'            fullRect = srcL.sourceRectAtTime(hasSampleFull ? sampleFullT : time, false);\n' +
'            liveRect = fullRect;\n' +
'            if (fullRect.width <= 0 && hasSampleFull) {\n' +
'                liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            } else {\n' +
'                hasCleanFull = (hasSampleFull || bEff == 0);\n' +
'            }\n' +
'        }\n' +
'    } else if (isHoldSteady) {\n' +
'        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'        fullRect = liveRect;\n' +
'        hasCleanFull = true;\n' +
'    } else if (!hasSampleFull || auto == 0) {\n' +
'        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'        var hasLiveGeo0 = (liveRect.width > 0 || liveRect.height > 0);\n' +
'        if (lockedRect) {\n' +
'            fullRect = lockedRect;\n' +
'            hasCleanFull = true;\n' +
'        } else if (hasSampleFull && (hasLiveGeo0 || bEff > 0) && auto == 0) {\n' +
'            var pAtSample = twProg;\n' +
'            try { pAtSample = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePS) {}\n' +
'            var sampleIsFull = (isRev == 1) ? (pAtSample <= 0) : (pAtSample >= 100);\n' +
'            if (sampleIsFull) {\n' +
'                fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                hasCleanFull = (fullRect.width > 0);\n' +
'            } else {\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            }\n' +
'        } else {\n' +
'            fullRect = liveRect;\n' +
'            hasCleanFull = (bEff == 0);\n' +
'        }\n' +
'    } else {\n' +
'        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'        if (liveRect.width > 0 || liveRect.height > 0 || bEff > 0) {\n' +
'            fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'            if (fullRect.width <= 0 && hasTWCtrl && !lockedRect) {\n' +
'                try {\n' +
'                    var lkW3 = srcL.effect("Locked Width")(1).value;\n' +
'                    var lkH3 = srcL.effect("Locked Height")(1).value;\n' +
'                    var lkL3 = srcL.effect("Locked Left")(1).value;\n' +
'                    var lkT3 = srcL.effect("Locked Top")(1).value;\n' +
'                    if (lkW3 > 0 && lkH3 > 5) lockedRect = { left: lkL3, top: lkT3, width: lkW3, height: lkH3 };\n' +
'                } catch(eLk3) {}\n' +
'            }\n' +
'            if (fullRect.width <= 0 && lockedRect) {\n' +
'                fullRect = lockedRect;\n' +
'                hasCleanFull = true;\n' +
'            } else {\n' +
'                hasCleanFull = (fullRect.width > 0);\n' +
'            }\n' +
'        } else {\n' +
'            fullRect = liveRect;\n' +
'            hasCleanFull = (bEff == 0);\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var curL = liveRect.left;\n' +
'    var curR = liveRect.left + liveRect.width;\n' +
'    var curH = liveRect.height;\n' +
'    var hasLiveGlyph = (liveRect.width > 0 || liveRect.height > 0);\n' +
'    var skipBlurMath = (isLocked == 1 && hasCleanFull && fullRect.width > 0);\n' +
'    if (!skipBlurMath && bEff > 0 && hasLiveGlyph) {\n' +
'        var dirTxt = "";\n' +
'        try {\n' +
'            var _stP = srcL.text.sourceText;\n' +
'            dirTxt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);\n' +
'        } catch(eDT) {}\n' +
'        var cleanDir = dirTxt.replace(/[\\r\\n\\u0003]/g, "");\n' +
'        var cleanDirLen = cleanDir.length;\n' +
'        var isLiveTxt = 0;\n' +
'        try { isLiveTxt = srcL.effect("Live Text")(1).value; } catch(eLT) {}\n' +
'        var dirRef = "";\n' +
'        if (isLiveTxt == 1) {\n' +
'            try {\n' +
'                if (hasSampleFull && srcL.text.sourceText && typeof srcL.text.sourceText.valueAtTime === "function") {\n' +
'                    var _stRef = srcL.text.sourceText.valueAtTime(sampleFullT);\n' +
'                    dirRef = String((_stRef && _stRef.value !== undefined) ? _stRef.value : _stRef);\n' +
'                } else {\n' +
'                    dirRef = dirTxt;\n' +
'                }\n' +
'            } catch(ePre) { dirRef = dirTxt; }\n' +
'        } else {\n' +
'            dirRef = fullTxt ? fullTxt : dirTxt;\n' +
'        }\n' +
'        if (!dirRef) dirRef = dirTxt;\n' +
'\n' +
'        var headIsLeft = false;\n' +
'        var arCnt = 0, latCnt = 0;\n' +
'        for (var ci = 0; ci < dirRef.length && ci < 120; ci++) {\n' +
'            var code = dirRef.charCodeAt(ci);\n' +
'            if ((code >= 0x0590 && code <= 0x05FF) || (code >= 0x0600 && code <= 0x06FF) ||\n' +
'                (code >= 0x0750 && code <= 0x077F) || (code >= 0x08A0 && code <= 0x08FF) ||\n' +
'                (code >= 0xFB50 && code <= 0xFDFF) || (code >= 0xFE70 && code <= 0xFEFC)) {\n' +
'                arCnt++;\n' +
'            } else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||\n' +
'                       (code >= 0x00C0 && code <= 0x024F) || (code >= 0x0370 && code <= 0x04FF)) {\n' +
'                latCnt++;\n' +
'            }\n' +
'        }\n' +
'        if (arCnt > latCnt) {\n' +
'            headIsLeft = true;\n' +
'        } else if (latCnt > arCnt) {\n' +
'            headIsLeft = false;\n' +
'        } else {\n' +
'            try { headIsLeft = (srcL.effect("Box RTL")(1).value == 1); } catch(eBR) { headIsLeft = false; }\n' +
'        }\n' +
'\n' +
'        var trailWs = 0;\n' +
'        for (var wi = cleanDirLen - 1; wi >= 0; wi--) {\n' +
'            var wc = cleanDir.charAt(wi);\n' +
'            if (wc == " " || wc == "\\t" || wc == "\\u00A0") trailWs++;\n' +
'            else break;\n' +
'        }\n' +
'        var effHeadBlur = bEff;\n' +
'        if (trailWs >= 3) effHeadBlur = 0;\n' +
'        else if (trailWs == 2) effHeadBlur = bEff * 0.25;\n' +
'        else if (trailWs == 1) effHeadBlur = bEff * 0.6;\n' +
'\n' +
'        var hasFullB = (hasCleanFull && fullRect.width > 0);\n' +
'        var fullL = fullRect.left;\n' +
'        var fullR = fullRect.left + fullRect.width;\n' +
'        var hasMultiNl = (dirTxt.indexOf("\\r") !== -1 || dirTxt.indexOf("\\n") !== -1 || dirTxt.indexOf("\\u0003") !== -1);\n' +
'        if (effHeadBlur > 1.5 && hasMultiNl) {\n' +
'            var mlLines = dirTxt.split(/\\r\\n|\\r|\\n|\\u0003/);\n' +
'            if (mlLines.length > 1) {\n' +
'                var actLine = mlLines[mlLines.length - 1].replace(/^\\s+|\\s+$/g, "");\n' +
'                var maxPrevLen = 0;\n' +
'                for (var li = 0; li < mlLines.length - 1; li++) {\n' +
'                    var pl = mlLines[li].replace(/^\\s+|\\s+$/g, "").length;\n' +
'                    if (pl > maxPrevLen) maxPrevLen = pl;\n' +
'                }\n' +
'                if (actLine.length >= 1 && maxPrevLen > actLine.length + 2) {\n' +
'                    effHeadBlur = 0;\n' +
'                } else if (hasFullB && actLine.length >= 1) {\n' +
'                    var edgeTol = Math.min(1.5, effHeadBlur * 0.4);\n' +
'                    if (!headIsLeft && Math.abs((liveRect.left + liveRect.width) - fullR) <= edgeTol) {\n' +
'                        effHeadBlur = 0;\n' +
'                    } else if (headIsLeft && Math.abs(liveRect.left - fullL) <= edgeTol) {\n' +
'                        effHeadBlur = 0;\n' +
'                    }\n' +
'                }\n' +
'            }\n' +
'        }\n' +
'        var wmB = 0;\n' +
'        try { wmB = srcL.effect("Word Mode")(1).value; } catch(eWMB) {}\n' +
'        var trimmedClean = cleanDir.replace(/^[ \\t\\u00A0]+|[ \\t\\u00A0]+$/g, "");\n' +
'        var allVisBlurred = (effHeadBlur > 0 && !hasMultiNl) && (\n' +
'            (wmB == 1) ? (trimmedClean.length > 0 && !/[ \\t\\u00A0]/.test(trimmedClean)) : (cleanDirLen > 0 && cleanDirLen <= 3)\n' +
'        );\n' +
'        var liveMidX = liveRect.left + liveRect.width * 0.5;\n' +
'        var isCenteredGeo = hasFullB\n' +
'            ? (Math.abs(liveMidX - (fullRect.left + fullRect.width * 0.5)) <= 2.0 && liveRect.left > fullL + 1 && (liveRect.left + liveRect.width) < fullR - 1)\n' +
'            : (Math.abs(liveMidX) <= 2.0);\n' +
'        if (headIsLeft) {\n' +
'            curL += effHeadBlur;\n' +
'            if (allVisBlurred && isCenteredGeo) {\n' +
'                curR -= effHeadBlur;\n' +
'            }\n' +
'        } else {\n' +
'            curR -= effHeadBlur;\n' +
'            if (allVisBlurred && isCenteredGeo) {\n' +
'                curL += effHeadBlur;\n' +
'            }\n' +
'        }\n' +
'        if (hasFullB && curL < fullL) curL = fullL;\n' +
'        if (hasFullB && curR > fullR) curR = fullR;\n' +
'        if (curR < curL) {\n' +
'            if (isCenteredGeo) {\n' +
'                var midX0 = (curL + curR) / 2;\n' +
'                curL = midX0; curR = midX0;\n' +
'            } else if (headIsLeft) {\n' +
'                curL = curR;\n' +
'            } else {\n' +
'                curR = curL;\n' +
'            }\n' +
'        }\n' +
'        if (effHeadBlur > 0) {\n' +
'            curH = Math.max(0, curH - 2 * bEff);\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var w = 0, h = 0;\n' +
'    var useCleanFullV = (hasCleanFull && fullRect.height > 5);\n' +
'    if (isLocked == 1) {\n' +
'        w = (hasCleanFull && fullRect.width > 0) ? fullRect.width : Math.max(0, curR - curL);\n' +
'        h = useCleanFullV ? fullRect.height : curH;\n' +
'    } else {\n' +
'        h = useCleanFullV ? fullRect.height : curH;\n' +
'        w = hasLiveGlyph ? Math.max(0, curR - curL) : 0;\n' +
'    }\n' +
'\n' +
'    [w + pL + pR, h + pT + pB];\n' +
'}';
    }

    if (category === "box" && name === "position") {
        return '// TEXTORO Box Position Expression v1.8\n' +
'// حساب موقع الصندوق بدقة مع دعم Unparented (Target Text)، النصوص الضيقة، BiDi الكامل، وتحسين الأداء\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var srcL = (typeof hasParent !== "undefined") ? (hasParent ? parent : null) : ((typeof parent !== "undefined") ? parent : null);\n' +
'if (!srcL) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") srcL = _tt; } catch(eT) {} }\n' +
'\n' +
'if (!srcL) {\n' +
'    value;\n' +
'} else {\n' +
'    var pL = 0, pR = 0, pT = 0, pB = 0;\n' +
'    try { pL = Math.max(0, srcL.effect("Padding Left")(1).value); } catch(e) { pL = 40; }\n' +
'    try { pR = Math.max(0, srcL.effect("Padding Right")(1).value); } catch(e) { pR = 40; }\n' +
'    try { pT = Math.max(0, srcL.effect("Padding Top")(1).value); } catch(e) { pT = 20; }\n' +
'    try { pB = Math.max(0, srcL.effect("Padding Bottom")(1).value); } catch(e) { pB = 20; }\n' +
'\n' +
'    var isLocked = 0;\n' +
'    try { isLocked = srcL.effect("Lock Box Size")(1).value; } catch(e) { isLocked = 0; }\n' +
'\n' +
'    var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'    var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'    var fullTxt = "";\n' +
'    var m = srcL.marker;\n' +
'    if (m && m.numKeys > 0) {\n' +
'        for (var i = 1; i <= m.numKeys; i++) {\n' +
'            var mc = m.key(i).comment;\n' +
'            var mt = m.key(i).time;\n' +
'            if (mc == "IN_START") { inStart = mt; hasInStart = true; }\n' +
'            else if (mc == "IN_END") { inEnd = mt; hasInEnd = true; }\n' +
'            else if (mc == "OUT_START") { outStart = mt; hasOutStart = true; }\n' +
'            else if (mc == "OUT_END") { outEnd = mt; hasOutEnd = true; }\n' +
'            else if (mc && mc.indexOf("TW_TEXT:") == 0) fullTxt = mc.substring(8);\n' +
'        }\n' +
'    }\n' +
'    var pInPt = 0;\n' +
'    try { pInPt = srcL.inPoint; } catch(eInP) {}\n' +
'    if (!hasInStart && hasInEnd && inEnd > pInPt) { inStart = pInPt; hasInStart = true; }\n' +
'\n' +
'    var auto = 1, hasTWCtrl = false;\n' +
'    try { auto = srcL.effect("TW Auto")(1).value; hasTWCtrl = true; } catch(e) { auto = 1; }\n' +
'    var twProg = 100;\n' +
'    if (hasTWCtrl) {\n' +
'        try { twProg = srcL.effect("TW Progress")(1).value; } catch(eP2) { twProg = 100; }\n' +
'    }\n' +
'    var isRev = 0;\n' +
'    try { isRev = srcL.effect("TW Reverse")(1).value; } catch(eRev) { isRev = 0; }\n' +
'    var frameDur = 0.04;\n' +
'    try { frameDur = thisComp.frameDuration; } catch(eFD) { frameDur = 0.04; }\n' +
'\n' +
'    var effInS = hasInStart ? inStart : pInPt;\n' +
'    var hasValidInEnd = (hasInEnd && inEnd > effInS);\n' +
'    var effInE = hasValidInEnd ? inEnd : (effInS + 2);\n' +
'    var effOutE = (hasOutEnd && outEnd > outStart) ? outEnd : (hasOutStart ? (outStart + 2) : -1);\n' +
'\n' +
'    var bEff = 0;\n' +
'    var tb = 0;\n' +
'    try { tb = srcL.effect("Type Blur")(1).value; } catch(e) { tb = 0; }\n' +
'    if (tb > 0) {\n' +
'        var blurOut = 1;\n' +
'        try { blurOut = srcL.effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'        if (auto == 1) {\n' +
'            var settleTime = 0.15;\n' +
'            if (hasInStart || hasInEnd || hasTWCtrl) {\n' +
'                if (effInE > effInS && time >= effInS && time < effInE) {\n' +
'                    var inSet = Math.min(settleTime, (effInE - effInS) * 0.5);\n' +
'                    if (isRev == 1) {\n' +
'                        var revInElap = time - effInS;\n' +
'                        var revInF = (inSet > 0 && revInElap < inSet) ? (revInElap / inSet) : 1;\n' +
'                        bEff = tb * revInF;\n' +
'                    } else {\n' +
'                        var timeLeft = effInE - time;\n' +
'                        var factor = (inSet > 0 && timeLeft < inSet && timeLeft >= 0) ? (timeLeft / inSet) : 1;\n' +
'                        bEff = tb * factor;\n' +
'                    }\n' +
'                } else if (blurOut == 1 && hasOutStart && effOutE > outStart && time >= outStart && time < effOutE) {\n' +
'                    var outSet = Math.min(settleTime, (effOutE - outStart) * 0.5);\n' +
'                    if (isRev == 1) {\n' +
'                        var revOutLeft = effOutE - time;\n' +
'                        var revOutF = (outSet > 0 && revOutLeft < outSet && revOutLeft >= 0) ? (revOutLeft / outSet) : 1;\n' +
'                        bEff = tb * revOutF;\n' +
'                    } else {\n' +
'                        var outElapsed = time - outStart;\n' +
'                        var outFactor = (outSet > 0 && outElapsed < outSet) ? (outElapsed / outSet) : 1;\n' +
'                        bEff = tb * outFactor;\n' +
'                    }\n' +
'                }\n' +
'            }\n' +
'        } else {\n' +
'            var progVel = 0;\n' +
'            try { var _pv = srcL.effect("TW Progress")(1).velocity; if (typeof _pv === "number") progVel = _pv; } catch(ePV) {}\n' +
'            var skipManOut = (blurOut == 0 && ((isRev == 0 && progVel < -0.01) || (isRev == 1 && progVel > 0.01)));\n' +
'            if (!skipManOut && twProg > 0 && twProg < 100) {\n' +
'                bEff = (isRev == 1) ? ((twProg < 10) ? tb * (twProg / 10) : tb) : ((twProg > 90) ? tb * ((100 - twProg) / 10) : tb);\n' +
'            }\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var hasSampleFull = (isRev == 1) ? hasInStart : hasValidInEnd;\n' +
'    var sampleFullT = (isRev == 1) ? ((tb > 0 && inStart - frameDur >= pInPt) ? (inStart - frameDur) : inStart) : effInE;\n' +
'\n' +
'    var useLockedFallback = ((isLocked == 1 && (!hasTWCtrl || auto == 0 || !hasSampleFull)) || (hasTWCtrl && (auto == 0 || !hasSampleFull)));\n' +
'    var lockedRect = null;\n' +
'    if (useLockedFallback) {\n' +
'        try {\n' +
'            var lkW = srcL.effect("Locked Width")(1).value;\n' +
'            var lkH = srcL.effect("Locked Height")(1).value;\n' +
'            var lkL = srcL.effect("Locked Left")(1).value;\n' +
'            var lkT = srcL.effect("Locked Top")(1).value;\n' +
'            if (lkW > 0 && lkH > 5) lockedRect = { left: lkL, top: lkT, width: lkW, height: lkH };\n' +
'        } catch(eLk) {}\n' +
'    }\n' +
'\n' +
'    var liveRect, fullRect;\n' +
'    var hasCleanFull = false;\n' +
'    var isHoldSteady = (auto == 1 && bEff == 0 && (\n' +
'        (isRev == 0 && hasValidInEnd && time >= effInE && (!hasOutStart || time < outStart)) ||\n' +
'        (isRev == 1 && hasInStart && time < inStart) ||\n' +
'        (isRev == 1 && hasOutStart && effOutE > outStart && time >= effOutE)\n' +
'    ));\n' +
'    if (isLocked == 1) {\n' +
'        if (auto == 1 && hasSampleFull) {\n' +
'            fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'            liveRect = fullRect;\n' +
'            if (fullRect.width <= 0) {\n' +
'                if (!lockedRect && hasTWCtrl) {\n' +
'                    try {\n' +
'                        var lkW2 = srcL.effect("Locked Width")(1).value;\n' +
'                        var lkH2 = srcL.effect("Locked Height")(1).value;\n' +
'                        var lkL2 = srcL.effect("Locked Left")(1).value;\n' +
'                        var lkT2 = srcL.effect("Locked Top")(1).value;\n' +
'                        if (lkW2 > 0 && lkH2 > 5) lockedRect = { left: lkL2, top: lkT2, width: lkW2, height: lkH2 };\n' +
'                    } catch(eLk2) {}\n' +
'                }\n' +
'                if (lockedRect) {\n' +
'                    fullRect = lockedRect;\n' +
'                    liveRect = lockedRect;\n' +
'                    hasCleanFull = true;\n' +
'                } else {\n' +
'                    liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                    fullRect = liveRect;\n' +
'                    hasCleanFull = (bEff == 0);\n' +
'                }\n' +
'            } else {\n' +
'                hasCleanFull = true;\n' +
'            }\n' +
'        } else if (lockedRect) {\n' +
'            fullRect = lockedRect;\n' +
'            liveRect = lockedRect;\n' +
'            hasCleanFull = true;\n' +
'        } else if (hasSampleFull && auto == 0) {\n' +
'            var pAtLk = twProg;\n' +
'            try { pAtLk = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePLk) {}\n' +
'            var lkSampleIsFull = (isRev == 1) ? (pAtLk <= 0) : (pAtLk >= 100);\n' +
'            if (lkSampleIsFull) {\n' +
'                fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                liveRect = fullRect;\n' +
'                hasCleanFull = (fullRect.width > 0);\n' +
'            } else {\n' +
'                liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            }\n' +
'        } else {\n' +
'            fullRect = srcL.sourceRectAtTime(hasSampleFull ? sampleFullT : time, false);\n' +
'            liveRect = fullRect;\n' +
'            if (fullRect.width <= 0 && hasSampleFull) {\n' +
'                liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            } else {\n' +
'                hasCleanFull = (hasSampleFull || bEff == 0);\n' +
'            }\n' +
'        }\n' +
'    } else if (isHoldSteady) {\n' +
'        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'        fullRect = liveRect;\n' +
'        hasCleanFull = true;\n' +
'    } else if (!hasSampleFull || auto == 0) {\n' +
'        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'        var hasLiveGeo0 = (liveRect.width > 0 || liveRect.height > 0);\n' +
'        if (lockedRect) {\n' +
'            fullRect = lockedRect;\n' +
'            hasCleanFull = true;\n' +
'        } else if (hasSampleFull && (hasLiveGeo0 || bEff > 0) && auto == 0) {\n' +
'            var pAtSample = twProg;\n' +
'            try { pAtSample = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePS) {}\n' +
'            var sampleIsFull = (isRev == 1) ? (pAtSample <= 0) : (pAtSample >= 100);\n' +
'            if (sampleIsFull) {\n' +
'                fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                hasCleanFull = (fullRect.width > 0);\n' +
'            } else {\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            }\n' +
'        } else {\n' +
'            fullRect = liveRect;\n' +
'            hasCleanFull = (bEff == 0);\n' +
'        }\n' +
'    } else {\n' +
'        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'        if (liveRect.width > 0 || liveRect.height > 0 || bEff > 0) {\n' +
'            fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'            if (fullRect.width <= 0 && hasTWCtrl && !lockedRect) {\n' +
'                try {\n' +
'                    var lkW3 = srcL.effect("Locked Width")(1).value;\n' +
'                    var lkH3 = srcL.effect("Locked Height")(1).value;\n' +
'                    var lkL3 = srcL.effect("Locked Left")(1).value;\n' +
'                    var lkT3 = srcL.effect("Locked Top")(1).value;\n' +
'                    if (lkW3 > 0 && lkH3 > 5) lockedRect = { left: lkL3, top: lkT3, width: lkW3, height: lkH3 };\n' +
'                } catch(eLk3) {}\n' +
'            }\n' +
'            if (fullRect.width <= 0 && lockedRect) {\n' +
'                fullRect = lockedRect;\n' +
'                hasCleanFull = true;\n' +
'            } else {\n' +
'                hasCleanFull = (fullRect.width > 0);\n' +
'            }\n' +
'        } else {\n' +
'            fullRect = liveRect;\n' +
'            hasCleanFull = (bEff == 0);\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var curL = liveRect.left;\n' +
'    var curR = liveRect.left + liveRect.width;\n' +
'    var curT = liveRect.top;\n' +
'    var curH = liveRect.height;\n' +
'    var hasLiveGlyph = (liveRect.width > 0 || liveRect.height > 0);\n' +
'    var skipBlurMath = (isLocked == 1 && hasCleanFull && fullRect.width > 0);\n' +
'    if (!skipBlurMath && bEff > 0 && hasLiveGlyph) {\n' +
'        var dirTxt = "";\n' +
'        try {\n' +
'            var _stP = srcL.text.sourceText;\n' +
'            dirTxt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);\n' +
'        } catch(eDT) {}\n' +
'        var cleanDir = dirTxt.replace(/[\\r\\n\\u0003]/g, "");\n' +
'        var cleanDirLen = cleanDir.length;\n' +
'        var isLiveTxt = 0;\n' +
'        try { isLiveTxt = srcL.effect("Live Text")(1).value; } catch(eLT) {}\n' +
'        var dirRef = "";\n' +
'        if (isLiveTxt == 1) {\n' +
'            try {\n' +
'                if (hasSampleFull && srcL.text.sourceText && typeof srcL.text.sourceText.valueAtTime === "function") {\n' +
'                    var _stRef = srcL.text.sourceText.valueAtTime(sampleFullT);\n' +
'                    dirRef = String((_stRef && _stRef.value !== undefined) ? _stRef.value : _stRef);\n' +
'                } else {\n' +
'                    dirRef = dirTxt;\n' +
'                }\n' +
'            } catch(ePre) { dirRef = dirTxt; }\n' +
'        } else {\n' +
'            dirRef = fullTxt ? fullTxt : dirTxt;\n' +
'        }\n' +
'        if (!dirRef) dirRef = dirTxt;\n' +
'\n' +
'        var headIsLeft = false;\n' +
'        var arCnt = 0, latCnt = 0;\n' +
'        for (var ci = 0; ci < dirRef.length && ci < 120; ci++) {\n' +
'            var code = dirRef.charCodeAt(ci);\n' +
'            if ((code >= 0x0590 && code <= 0x05FF) || (code >= 0x0600 && code <= 0x06FF) ||\n' +
'                (code >= 0x0750 && code <= 0x077F) || (code >= 0x08A0 && code <= 0x08FF) ||\n' +
'                (code >= 0xFB50 && code <= 0xFDFF) || (code >= 0xFE70 && code <= 0xFEFC)) {\n' +
'                arCnt++;\n' +
'            } else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||\n' +
'                       (code >= 0x00C0 && code <= 0x024F) || (code >= 0x0370 && code <= 0x04FF)) {\n' +
'                latCnt++;\n' +
'            }\n' +
'        }\n' +
'        if (arCnt > latCnt) {\n' +
'            headIsLeft = true;\n' +
'        } else if (latCnt > arCnt) {\n' +
'            headIsLeft = false;\n' +
'        } else {\n' +
'            try { headIsLeft = (srcL.effect("Box RTL")(1).value == 1); } catch(eBR) { headIsLeft = false; }\n' +
'        }\n' +
'\n' +
'        var trailWs = 0;\n' +
'        for (var wi = cleanDirLen - 1; wi >= 0; wi--) {\n' +
'            var wc = cleanDir.charAt(wi);\n' +
'            if (wc == " " || wc == "\\t" || wc == "\\u00A0") trailWs++;\n' +
'            else break;\n' +
'        }\n' +
'        var effHeadBlur = bEff;\n' +
'        if (trailWs >= 3) effHeadBlur = 0;\n' +
'        else if (trailWs == 2) effHeadBlur = bEff * 0.25;\n' +
'        else if (trailWs == 1) effHeadBlur = bEff * 0.6;\n' +
'\n' +
'        var hasFullB = (hasCleanFull && fullRect.width > 0);\n' +
'        var fullL = fullRect.left;\n' +
'        var fullR = fullRect.left + fullRect.width;\n' +
'        var hasMultiNl = (dirTxt.indexOf("\\r") !== -1 || dirTxt.indexOf("\\n") !== -1 || dirTxt.indexOf("\\u0003") !== -1);\n' +
'        if (effHeadBlur > 1.5 && hasMultiNl) {\n' +
'            var mlLines = dirTxt.split(/\\r\\n|\\r|\\n|\\u0003/);\n' +
'            if (mlLines.length > 1) {\n' +
'                var actLine = mlLines[mlLines.length - 1].replace(/^\\s+|\\s+$/g, "");\n' +
'                var maxPrevLen = 0;\n' +
'                for (var li = 0; li < mlLines.length - 1; li++) {\n' +
'                    var pl = mlLines[li].replace(/^\\s+|\\s+$/g, "").length;\n' +
'                    if (pl > maxPrevLen) maxPrevLen = pl;\n' +
'                }\n' +
'                if (actLine.length >= 1 && maxPrevLen > actLine.length + 2) {\n' +
'                    effHeadBlur = 0;\n' +
'                } else if (hasFullB && actLine.length >= 1) {\n' +
'                    var edgeTol = Math.min(1.5, effHeadBlur * 0.4);\n' +
'                    if (!headIsLeft && Math.abs((liveRect.left + liveRect.width) - fullR) <= edgeTol) {\n' +
'                        effHeadBlur = 0;\n' +
'                    } else if (headIsLeft && Math.abs(liveRect.left - fullL) <= edgeTol) {\n' +
'                        effHeadBlur = 0;\n' +
'                    }\n' +
'                }\n' +
'            }\n' +
'        }\n' +
'        var wmB = 0;\n' +
'        try { wmB = srcL.effect("Word Mode")(1).value; } catch(eWMB) {}\n' +
'        var trimmedClean = cleanDir.replace(/^[ \\t\\u00A0]+|[ \\t\\u00A0]+$/g, "");\n' +
'        var allVisBlurred = (effHeadBlur > 0 && !hasMultiNl) && (\n' +
'            (wmB == 1) ? (trimmedClean.length > 0 && !/[ \\t\\u00A0]/.test(trimmedClean)) : (cleanDirLen > 0 && cleanDirLen <= 3)\n' +
'        );\n' +
'        var liveMidX = liveRect.left + liveRect.width * 0.5;\n' +
'        var isCenteredGeo = hasFullB\n' +
'            ? (Math.abs(liveMidX - (fullRect.left + fullRect.width * 0.5)) <= 2.0 && liveRect.left > fullL + 1 && (liveRect.left + liveRect.width) < fullR - 1)\n' +
'            : (Math.abs(liveMidX) <= 2.0);\n' +
'        if (headIsLeft) {\n' +
'            curL += effHeadBlur;\n' +
'            if (allVisBlurred && isCenteredGeo) {\n' +
'                curR -= effHeadBlur;\n' +
'            }\n' +
'        } else {\n' +
'            curR -= effHeadBlur;\n' +
'            if (allVisBlurred && isCenteredGeo) {\n' +
'                curL += effHeadBlur;\n' +
'            }\n' +
'        }\n' +
'        if (hasFullB && curL < fullL) curL = fullL;\n' +
'        if (hasFullB && curR > fullR) curR = fullR;\n' +
'        if (curR < curL) {\n' +
'            if (isCenteredGeo) {\n' +
'                var midX0 = (curL + curR) / 2;\n' +
'                curL = midX0; curR = midX0;\n' +
'            } else if (headIsLeft) {\n' +
'                curL = curR;\n' +
'            } else {\n' +
'                curR = curL;\n' +
'            }\n' +
'        }\n' +
'        if (effHeadBlur > 0) {\n' +
'            var midY = curT + curH / 2;\n' +
'            curH = Math.max(0, curH - 2 * bEff);\n' +
'            curT = midY - curH / 2;\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var w = 0, h = 0, left0 = 0, top0 = 0;\n' +
'    var useCleanFullV = (hasCleanFull && fullRect.height > 5);\n' +
'    if (isLocked == 1) {\n' +
'        w = (hasCleanFull && fullRect.width > 0) ? fullRect.width : Math.max(0, curR - curL);\n' +
'        h = useCleanFullV ? fullRect.height : curH;\n' +
'        left0 = (hasCleanFull && fullRect.width > 0) ? fullRect.left : ((curR >= curL) ? curL : (curL + curR) / 2);\n' +
'        top0 = useCleanFullV ? fullRect.top : curT;\n' +
'    } else {\n' +
'        h = useCleanFullV ? fullRect.height : curH;\n' +
'        top0 = useCleanFullV ? fullRect.top : curT;\n' +
'\n' +
'        if (hasLiveGlyph) {\n' +
'            w = Math.max(0, curR - curL);\n' +
'            left0 = (curR >= curL) ? curL : (curL + curR) / 2;\n' +
'        } else {\n' +
'            w = 0;\n' +
'            var isRTL = 0;\n' +
'            try { isRTL = srcL.effect("Box RTL")(1).value; } catch(e) { isRTL = 0; }\n' +
'            left0 = (isRTL == 1 && fullRect.width > 0) ? (fullRect.left + fullRect.width) : fullRect.left;\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var totalW = w + pL + pR;\n' +
'    var cx = left0 - pL + totalW / 2;\n' +
'    var cy = top0 + h / 2 + (pB - pT) / 2;\n' +
'\n' +
'    [cx, cy];\n' +
'}';
    }

    if (category === "box" && name === "strokePath") {
        return '// TEXTORO Box Per-Side Stroke Path Expression v1.1\n' +
'// مسار حدود الصندوق بتطبيق متسلسل دقيق (Path Offset -> Fill Collapse -> Clamped Stroke Align)\n' +
'// + امتداد قوس 45° (de Casteljau) للحواف الجزئية على أشكال Pill/الدائرية + دعم Target Text\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var runIdx = 1; // Replaced with 2 for Stroke Secondary by ExpressionLoader\n' +
'\n' +
'var srcL = (typeof hasParent !== "undefined") ? (hasParent ? parent : null) : ((typeof parent !== "undefined") ? parent : null);\n' +
'if (!srcL) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") srcL = _tt; } catch(eT) {} }\n' +
'\n' +
'if (!srcL) {\n' +
'    createPath([[0, 0]], [[0, 0]], [[0, 0]], false);\n' +
'} else {\n' +
'    var sT = 1, sR = 1, sB = 1, sL = 1;\n' +
'    try { sT = srcL.effect("Stroke Top")(1).value ? 1 : 0; } catch(eST) { sT = 1; }\n' +
'    try { sR = srcL.effect("Stroke Right")(1).value ? 1 : 0; } catch(eSR) { sR = 1; }\n' +
'    try { sB = srcL.effect("Stroke Bottom")(1).value ? 1 : 0; } catch(eSB) { sB = 1; }\n' +
'    try { sL = srcL.effect("Stroke Left")(1).value ? 1 : 0; } catch(eSL) { sL = 1; }\n' +
'\n' +
'    var allOff = (sT == 0 && sR == 0 && sB == 0 && sL == 0);\n' +
'    var twoOppTB = (sT == 1 && sB == 1 && sR == 0 && sL == 0);\n' +
'    var twoOppRL = (sR == 1 && sL == 1 && sT == 0 && sB == 0);\n' +
'    var needRun2 = (twoOppTB || twoOppRL);\n' +
'\n' +
'    var sw = 2, sOp = 100, bOp = 100;\n' +
'    try { sw = Math.max(0, srcL.effect("Stroke Width")(1).value); } catch(eSW) { sw = 2; }\n' +
'    try { sOp = srcL.effect("Stroke Opacity")(1).value; } catch(eSO) { sOp = 100; }\n' +
'    try { bOp = srcL.effect("Box Opacity")(1).value; } catch(eBO) { bOp = 100; }\n' +
'\n' +
'    if (allOff || (runIdx == 2 && !needRun2) || sw <= 0 || sOp <= 0 || bOp <= 0) {\n' +
'        createPath([[0, 0]], [[0, 0]], [[0, 0]], false);\n' +
'    } else {\n' +
'        var pL = 0, pR = 0, pT = 0, pB = 0;\n' +
'        try { pL = Math.max(0, srcL.effect("Padding Left")(1).value); } catch(e) { pL = 40; }\n' +
'        try { pR = Math.max(0, srcL.effect("Padding Right")(1).value); } catch(e) { pR = 40; }\n' +
'        try { pT = Math.max(0, srcL.effect("Padding Top")(1).value); } catch(e) { pT = 20; }\n' +
'        try { pB = Math.max(0, srcL.effect("Padding Bottom")(1).value); } catch(e) { pB = 20; }\n' +
'\n' +
'        var isLocked = 0;\n' +
'        try { isLocked = srcL.effect("Lock Box Size")(1).value; } catch(e) { isLocked = 0; }\n' +
'\n' +
'        var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'        var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'        var fullTxt = "";\n' +
'        var m = srcL.marker;\n' +
'        if (m && m.numKeys > 0) {\n' +
'            for (var i = 1; i <= m.numKeys; i++) {\n' +
'                var mc = m.key(i).comment;\n' +
'                var mt = m.key(i).time;\n' +
'                if (mc == "IN_START") { inStart = mt; hasInStart = true; }\n' +
'                else if (mc == "IN_END") { inEnd = mt; hasInEnd = true; }\n' +
'                else if (mc == "OUT_START") { outStart = mt; hasOutStart = true; }\n' +
'                else if (mc == "OUT_END") { outEnd = mt; hasOutEnd = true; }\n' +
'                else if (mc && mc.indexOf("TW_TEXT:") == 0) fullTxt = mc.substring(8);\n' +
'            }\n' +
'        }\n' +
'        var pInPt = 0;\n' +
'        try { pInPt = srcL.inPoint; } catch(eInP) {}\n' +
'        if (!hasInStart && hasInEnd && inEnd > pInPt) { inStart = pInPt; hasInStart = true; }\n' +
'\n' +
'        var auto = 1, hasTWCtrl = false;\n' +
'        try { auto = srcL.effect("TW Auto")(1).value; hasTWCtrl = true; } catch(e) { auto = 1; }\n' +
'        var twProg = 100;\n' +
'        if (hasTWCtrl) {\n' +
'            try { twProg = srcL.effect("TW Progress")(1).value; } catch(eP2) { twProg = 100; }\n' +
'        }\n' +
'        var isRev = 0;\n' +
'        try { isRev = srcL.effect("TW Reverse")(1).value; } catch(eRev) { isRev = 0; }\n' +
'        var frameDur = 0.04;\n' +
'        try { frameDur = thisComp.frameDuration; } catch(eFD) { frameDur = 0.04; }\n' +
'\n' +
'        var effInS = hasInStart ? inStart : pInPt;\n' +
'        var hasValidInEnd = (hasInEnd && inEnd > effInS);\n' +
'        var effInE = hasValidInEnd ? inEnd : (effInS + 2);\n' +
'        var effOutE = (hasOutEnd && outEnd > outStart) ? outEnd : (hasOutStart ? (outStart + 2) : -1);\n' +
'\n' +
'        var bEff = 0;\n' +
'        var tb = 0;\n' +
'        try { tb = srcL.effect("Type Blur")(1).value; } catch(e) { tb = 0; }\n' +
'        if (tb > 0) {\n' +
'            var blurOut = 1;\n' +
'            try { blurOut = srcL.effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'            if (auto == 1) {\n' +
'                var settleTime = 0.15;\n' +
'                if (hasInStart || hasInEnd || hasTWCtrl) {\n' +
'                    if (effInE > effInS && time >= effInS && time < effInE) {\n' +
'                        var inSet = Math.min(settleTime, (effInE - effInS) * 0.5);\n' +
'                        if (isRev == 1) {\n' +
'                            var revInElap = time - effInS;\n' +
'                            var revInF = (inSet > 0 && revInElap < inSet) ? (revInElap / inSet) : 1;\n' +
'                            bEff = tb * revInF;\n' +
'                        } else {\n' +
'                            var timeLeft = effInE - time;\n' +
'                            var factor = (inSet > 0 && timeLeft < inSet && timeLeft >= 0) ? (timeLeft / inSet) : 1;\n' +
'                            bEff = tb * factor;\n' +
'                        }\n' +
'                    } else if (blurOut == 1 && hasOutStart && effOutE > outStart && time >= outStart && time < effOutE) {\n' +
'                        var outSet = Math.min(settleTime, (effOutE - outStart) * 0.5);\n' +
'                        if (isRev == 1) {\n' +
'                            var revOutLeft = effOutE - time;\n' +
'                            var revOutF = (outSet > 0 && revOutLeft < outSet && revOutLeft >= 0) ? (revOutLeft / outSet) : 1;\n' +
'                            bEff = tb * revOutF;\n' +
'                        } else {\n' +
'                            var outElapsed = time - outStart;\n' +
'                            var outFactor = (outSet > 0 && outElapsed < outSet) ? (outElapsed / outSet) : 1;\n' +
'                            bEff = tb * outFactor;\n' +
'                        }\n' +
'                    }\n' +
'                }\n' +
'            } else {\n' +
'                var progVel = 0;\n' +
'                try { var _pv = srcL.effect("TW Progress")(1).velocity; if (typeof _pv === "number") progVel = _pv; } catch(ePV) {}\n' +
'                var skipManOut = (blurOut == 0 && ((isRev == 0 && progVel < -0.01) || (isRev == 1 && progVel > 0.01)));\n' +
'                if (!skipManOut && twProg > 0 && twProg < 100) {\n' +
'                    bEff = (isRev == 1) ? ((twProg < 10) ? tb * (twProg / 10) : tb) : ((twProg > 90) ? tb * ((100 - twProg) / 10) : tb);\n' +
'                }\n' +
'            }\n' +
'        }\n' +
'\n' +
'        var hasSampleFull = (isRev == 1) ? hasInStart : hasValidInEnd;\n' +
'        var sampleFullT = (isRev == 1) ? ((tb > 0 && inStart - frameDur >= pInPt) ? (inStart - frameDur) : inStart) : effInE;\n' +
'\n' +
'        var useLockedFallback = ((isLocked == 1 && (!hasTWCtrl || auto == 0 || !hasSampleFull)) || (hasTWCtrl && (auto == 0 || !hasSampleFull)));\n' +
'        var lockedRect = null;\n' +
'        if (useLockedFallback) {\n' +
'            try {\n' +
'                var lkW = srcL.effect("Locked Width")(1).value;\n' +
'                var lkH = srcL.effect("Locked Height")(1).value;\n' +
'                var lkL = srcL.effect("Locked Left")(1).value;\n' +
'                var lkT = srcL.effect("Locked Top")(1).value;\n' +
'                if (lkW > 0 && lkH > 5) lockedRect = { left: lkL, top: lkT, width: lkW, height: lkH };\n' +
'            } catch(eLk) {}\n' +
'        }\n' +
'\n' +
'        var liveRect, fullRect;\n' +
'        var hasCleanFull = false;\n' +
'        var isHoldSteady = (auto == 1 && bEff == 0 && (\n' +
'            (isRev == 0 && hasValidInEnd && time >= effInE && (!hasOutStart || time < outStart)) ||\n' +
'            (isRev == 1 && hasInStart && time < inStart) ||\n' +
'            (isRev == 1 && hasOutStart && effOutE > outStart && time >= effOutE)\n' +
'        ));\n' +
'        if (isLocked == 1) {\n' +
'            if (auto == 1 && hasSampleFull) {\n' +
'                fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                liveRect = fullRect;\n' +
'                if (fullRect.width <= 0) {\n' +
'                    if (!lockedRect && hasTWCtrl) {\n' +
'                        try {\n' +
'                            var lkW2 = srcL.effect("Locked Width")(1).value;\n' +
'                            var lkH2 = srcL.effect("Locked Height")(1).value;\n' +
'                            var lkL2 = srcL.effect("Locked Left")(1).value;\n' +
'                            var lkT2 = srcL.effect("Locked Top")(1).value;\n' +
'                            if (lkW2 > 0 && lkH2 > 5) lockedRect = { left: lkL2, top: lkT2, width: lkW2, height: lkH2 };\n' +
'                        } catch(eLk2) {}\n' +
'                    }\n' +
'                    if (lockedRect) {\n' +
'                        fullRect = lockedRect;\n' +
'                        liveRect = lockedRect;\n' +
'                        hasCleanFull = true;\n' +
'                    } else {\n' +
'                        liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                        fullRect = liveRect;\n' +
'                        hasCleanFull = (bEff == 0);\n' +
'                    }\n' +
'                } else {\n' +
'                    hasCleanFull = true;\n' +
'                }\n' +
'            } else if (lockedRect) {\n' +
'                fullRect = lockedRect;\n' +
'                liveRect = lockedRect;\n' +
'                hasCleanFull = true;\n' +
'            } else if (hasSampleFull && auto == 0) {\n' +
'                var pAtLk = twProg;\n' +
'                try { pAtLk = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePLk) {}\n' +
'                var lkSampleIsFull = (isRev == 1) ? (pAtLk <= 0) : (pAtLk >= 100);\n' +
'                if (lkSampleIsFull) {\n' +
'                    fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                    liveRect = fullRect;\n' +
'                    hasCleanFull = (fullRect.width > 0);\n' +
'                } else {\n' +
'                    liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                    fullRect = liveRect;\n' +
'                    hasCleanFull = (bEff == 0);\n' +
'                }\n' +
'            } else {\n' +
'                fullRect = srcL.sourceRectAtTime(hasSampleFull ? sampleFullT : time, false);\n' +
'                liveRect = fullRect;\n' +
'                if (fullRect.width <= 0 && hasSampleFull) {\n' +
'                    liveRect = srcL.sourceRectAtTime(time, false);\n' +
'                    fullRect = liveRect;\n' +
'                    hasCleanFull = (bEff == 0);\n' +
'                } else {\n' +
'                    hasCleanFull = (hasSampleFull || bEff == 0);\n' +
'                }\n' +
'            }\n' +
'        } else if (isHoldSteady) {\n' +
'            liveRect = srcL.sourceRectAtTime(time, false);\n' +
'            fullRect = liveRect;\n' +
'            hasCleanFull = true;\n' +
'        } else if (!hasSampleFull || auto == 0) {\n' +
'            liveRect = srcL.sourceRectAtTime(time, false);\n' +
'            var hasLiveGeo0 = (liveRect.width > 0 || liveRect.height > 0);\n' +
'            if (lockedRect) {\n' +
'                fullRect = lockedRect;\n' +
'                hasCleanFull = true;\n' +
'            } else if (hasSampleFull && (hasLiveGeo0 || bEff > 0) && auto == 0) {\n' +
'                var pAtSample = twProg;\n' +
'                try { pAtSample = srcL.effect("TW Progress")(1).valueAtTime(sampleFullT); } catch(ePS) {}\n' +
'                var sampleIsFull = (isRev == 1) ? (pAtSample <= 0) : (pAtSample >= 100);\n' +
'                if (sampleIsFull) {\n' +
'                    fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                    hasCleanFull = (fullRect.width > 0);\n' +
'                } else {\n' +
'                    fullRect = liveRect;\n' +
'                    hasCleanFull = (bEff == 0);\n' +
'                }\n' +
'            } else {\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            }\n' +
'        } else {\n' +
'            liveRect = srcL.sourceRectAtTime(time, false);\n' +
'            if (liveRect.width > 0 || liveRect.height > 0 || bEff > 0) {\n' +
'                fullRect = srcL.sourceRectAtTime(sampleFullT, false);\n' +
'                if (fullRect.width <= 0 && hasTWCtrl && !lockedRect) {\n' +
'                    try {\n' +
'                        var lkW3 = srcL.effect("Locked Width")(1).value;\n' +
'                        var lkH3 = srcL.effect("Locked Height")(1).value;\n' +
'                        var lkL3 = srcL.effect("Locked Left")(1).value;\n' +
'                        var lkT3 = srcL.effect("Locked Top")(1).value;\n' +
'                        if (lkW3 > 0 && lkH3 > 5) lockedRect = { left: lkL3, top: lkT3, width: lkW3, height: lkH3 };\n' +
'                    } catch(eLk3) {}\n' +
'                }\n' +
'                if (fullRect.width <= 0 && lockedRect) {\n' +
'                    fullRect = lockedRect;\n' +
'                    hasCleanFull = true;\n' +
'                } else {\n' +
'                    hasCleanFull = (fullRect.width > 0);\n' +
'                }\n' +
'            } else {\n' +
'                fullRect = liveRect;\n' +
'                hasCleanFull = (bEff == 0);\n' +
'            }\n' +
'        }\n' +
'\n' +
'        var curL = liveRect.left;\n' +
'        var curR = liveRect.left + liveRect.width;\n' +
'        var curT = liveRect.top;\n' +
'        var curH = liveRect.height;\n' +
'        var hasLiveGlyph = (liveRect.width > 0 || liveRect.height > 0);\n' +
'        var skipBlurMath = (isLocked == 1 && hasCleanFull && fullRect.width > 0);\n' +
'        if (!skipBlurMath && bEff > 0 && hasLiveGlyph) {\n' +
'            var dirTxt = "";\n' +
'            try {\n' +
'                var _stP = srcL.text.sourceText;\n' +
'                dirTxt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);\n' +
'            } catch(eDT) {}\n' +
'            var cleanDir = dirTxt.replace(/[\\r\\n\\u0003]/g, "");\n' +
'            var cleanDirLen = cleanDir.length;\n' +
'            var isLiveTxt = 0;\n' +
'            try { isLiveTxt = srcL.effect("Live Text")(1).value; } catch(eLT) {}\n' +
'            var dirRef = "";\n' +
'            if (isLiveTxt == 1) {\n' +
'                try {\n' +
'                    if (hasSampleFull && srcL.text.sourceText && typeof srcL.text.sourceText.valueAtTime === "function") {\n' +
'                        var _stRef = srcL.text.sourceText.valueAtTime(sampleFullT);\n' +
'                        dirRef = String((_stRef && _stRef.value !== undefined) ? _stRef.value : _stRef);\n' +
'                    } else {\n' +
'                        dirRef = dirTxt;\n' +
'                    }\n' +
'                } catch(ePre) { dirRef = dirTxt; }\n' +
'            } else {\n' +
'                dirRef = fullTxt ? fullTxt : dirTxt;\n' +
'            }\n' +
'            if (!dirRef) dirRef = dirTxt;\n' +
'\n' +
'            var headIsLeft = false;\n' +
'            var arCnt = 0, latCnt = 0;\n' +
'            for (var ci = 0; ci < dirRef.length && ci < 120; ci++) {\n' +
'                var code = dirRef.charCodeAt(ci);\n' +
'                if ((code >= 0x0590 && code <= 0x05FF) || (code >= 0x0600 && code <= 0x06FF) ||\n' +
'                    (code >= 0x0750 && code <= 0x077F) || (code >= 0x08A0 && code <= 0x08FF) ||\n' +
'                    (code >= 0xFB50 && code <= 0xFDFF) || (code >= 0xFE70 && code <= 0xFEFC)) {\n' +
'                    arCnt++;\n' +
'                } else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||\n' +
'                           (code >= 0x00C0 && code <= 0x024F) || (code >= 0x0370 && code <= 0x04FF)) {\n' +
'                    latCnt++;\n' +
'                }\n' +
'            }\n' +
'            if (arCnt > latCnt) {\n' +
'                headIsLeft = true;\n' +
'            } else if (latCnt > arCnt) {\n' +
'                headIsLeft = false;\n' +
'            } else {\n' +
'                try { headIsLeft = (srcL.effect("Box RTL")(1).value == 1); } catch(eBR) { headIsLeft = false; }\n' +
'            }\n' +
'\n' +
'            var trailWs = 0;\n' +
'            for (var wi = cleanDirLen - 1; wi >= 0; wi--) {\n' +
'                var wc = cleanDir.charAt(wi);\n' +
'                if (wc == " " || wc == "\\t" || wc == "\\u00A0") trailWs++;\n' +
'                else break;\n' +
'            }\n' +
'            var effHeadBlur = bEff;\n' +
'            if (trailWs >= 3) effHeadBlur = 0;\n' +
'            else if (trailWs == 2) effHeadBlur = bEff * 0.25;\n' +
'            else if (trailWs == 1) effHeadBlur = bEff * 0.6;\n' +
'\n' +
'            var hasFullB = (hasCleanFull && fullRect.width > 0);\n' +
'            var fullL = fullRect.left;\n' +
'            var fullR = fullRect.left + fullRect.width;\n' +
'            var hasMultiNl = (dirTxt.indexOf("\\r") !== -1 || dirTxt.indexOf("\\n") !== -1 || dirTxt.indexOf("\\u0003") !== -1);\n' +
'            if (effHeadBlur > 1.5 && hasMultiNl) {\n' +
'                var mlLines = dirTxt.split(/\\r\\n|\\r|\\n|\\u0003/);\n' +
'                if (mlLines.length > 1) {\n' +
'                    var actLine = mlLines[mlLines.length - 1].replace(/^\\s+|\\s+$/g, "");\n' +
'                    var maxPrevLen = 0;\n' +
'                    for (var li = 0; li < mlLines.length - 1; li++) {\n' +
'                        var pl = mlLines[li].replace(/^\\s+|\\s+$/g, "").length;\n' +
'                        if (pl > maxPrevLen) maxPrevLen = pl;\n' +
'                    }\n' +
'                    if (actLine.length >= 1 && maxPrevLen > actLine.length + 2) {\n' +
'                        effHeadBlur = 0;\n' +
'                    } else if (hasFullB && actLine.length >= 1) {\n' +
'                        var edgeTol = Math.min(1.5, effHeadBlur * 0.4);\n' +
'                        if (!headIsLeft && Math.abs((liveRect.left + liveRect.width) - fullR) <= edgeTol) {\n' +
'                            effHeadBlur = 0;\n' +
'                        } else if (headIsLeft && Math.abs(liveRect.left - fullL) <= edgeTol) {\n' +
'                            effHeadBlur = 0;\n' +
'                        }\n' +
'                    }\n' +
'                }\n' +
'            }\n' +
'            var wmB = 0;\n' +
'            try { wmB = srcL.effect("Word Mode")(1).value; } catch(eWMB) {}\n' +
'            var trimmedClean = cleanDir.replace(/^[ \\t\\u00A0]+|[ \\t\\u00A0]+$/g, "");\n' +
'            var allVisBlurred = (effHeadBlur > 0 && !hasMultiNl) && (\n' +
'                (wmB == 1) ? (trimmedClean.length > 0 && !/[ \\t\\u00A0]/.test(trimmedClean)) : (cleanDirLen > 0 && cleanDirLen <= 3)\n' +
'            );\n' +
'            var liveMidX = liveRect.left + liveRect.width * 0.5;\n' +
'            var isCenteredGeo = hasFullB\n' +
'                ? (Math.abs(liveMidX - (fullRect.left + fullRect.width * 0.5)) <= 2.0 && liveRect.left > fullL + 1 && (liveRect.left + liveRect.width) < fullR - 1)\n' +
'                : (Math.abs(liveMidX) <= 2.0);\n' +
'            if (headIsLeft) {\n' +
'                curL += effHeadBlur;\n' +
'                if (allVisBlurred && isCenteredGeo) {\n' +
'                    curR -= effHeadBlur;\n' +
'                }\n' +
'            } else {\n' +
'                curR -= effHeadBlur;\n' +
'                if (allVisBlurred && isCenteredGeo) {\n' +
'                    curL += effHeadBlur;\n' +
'                }\n' +
'            }\n' +
'            if (hasFullB && curL < fullL) curL = fullL;\n' +
'            if (hasFullB && curR > fullR) curR = fullR;\n' +
'            if (curR < curL) {\n' +
'                if (isCenteredGeo) {\n' +
'                    var midX0 = (curL + curR) / 2;\n' +
'                    curL = midX0; curR = midX0;\n' +
'                } else if (headIsLeft) {\n' +
'                    curL = curR;\n' +
'                } else {\n' +
'                    curR = curL;\n' +
'                }\n' +
'            }\n' +
'            if (effHeadBlur > 0) {\n' +
'                var midY = curT + curH / 2;\n' +
'                curH = Math.max(0, curH - 2 * bEff);\n' +
'                curT = midY - curH / 2;\n' +
'            }\n' +
'        }\n' +
'\n' +
'        var w = 0, h = 0, left0 = 0, top0 = 0;\n' +
'        var useCleanFullV = (hasCleanFull && fullRect.height > 5);\n' +
'        if (isLocked == 1) {\n' +
'            w = (hasCleanFull && fullRect.width > 0) ? fullRect.width : Math.max(0, curR - curL);\n' +
'            h = useCleanFullV ? fullRect.height : curH;\n' +
'            left0 = (hasCleanFull && fullRect.width > 0) ? fullRect.left : ((curR >= curL) ? curL : (curL + curR) / 2);\n' +
'            top0 = useCleanFullV ? fullRect.top : curT;\n' +
'        } else {\n' +
'            h = useCleanFullV ? fullRect.height : curH;\n' +
'            top0 = useCleanFullV ? fullRect.top : curT;\n' +
'\n' +
'            if (hasLiveGlyph) {\n' +
'                w = Math.max(0, curR - curL);\n' +
'                left0 = (curR >= curL) ? curL : (curL + curR) / 2;\n' +
'            } else {\n' +
'                w = 0;\n' +
'                var isRTL = 0;\n' +
'                try { isRTL = srcL.effect("Box RTL")(1).value; } catch(e) { isRTL = 0; }\n' +
'                left0 = (isRTL == 1 && fullRect.width > 0) ? (fullRect.left + fullRect.width) : fullRect.left;\n' +
'            }\n' +
'        }\n' +
'\n' +
'        var totalW = Math.max(0, w + pL + pR);\n' +
'        var totalH = Math.max(0, h + pT + pB);\n' +
'        var cx = left0 - pL + totalW / 2;\n' +
'        var cy = top0 + h / 2 + (pB - pT) / 2;\n' +
'\n' +
'        var left = cx - totalW / 2;\n' +
'        var right = cx + totalW / 2;\n' +
'        var top = cy - totalH / 2;\n' +
'        var bottom = cy + totalH / 2;\n' +
'\n' +
'        var fullR = 0;\n' +
'        try { fullR = srcL.effect("Corner Full Round")(1).value; } catch(eFR) {}\n' +
'        var rTL = 0, rTR = 0, rBR = 0, rBL = 0;\n' +
'        if (fullR == 1) {\n' +
'            var pillR = Math.min(totalW, totalH) / 2;\n' +
'            rTL = pillR; rTR = pillR; rBR = pillR; rBL = pillR;\n' +
'        } else {\n' +
'            var has4C = false;\n' +
'            try { rTL = Math.max(0, srcL.effect("Corner TL")(1).value); has4C = true; } catch(eC0) { has4C = false; }\n' +
'            if (has4C) {\n' +
'                try { rTR = Math.max(0, srcL.effect("Corner TR")(1).value); } catch(eC1) {}\n' +
'                try { rBR = Math.max(0, srcL.effect("Corner BR")(1).value); } catch(eC2) {}\n' +
'                try { rBL = Math.max(0, srcL.effect("Corner BL")(1).value); } catch(eC3) {}\n' +
'            } else {\n' +
'                var uniR = 0;\n' +
'                try { uniR = Math.max(0, srcL.effect("Corner Radius")(1).value); } catch(eCU) {}\n' +
'                rTL = uniR; rTR = uniR; rBR = uniR; rBL = uniR;\n' +
'            }\n' +
'        }\n' +
'\n' +
'        // CSS Proportional Clamping قبل Offset\n' +
'        var fPre = 1;\n' +
'        if (rTL + rTR > totalW && rTL + rTR > 0) fPre = Math.min(fPre, totalW / (rTL + rTR));\n' +
'        if (rBL + rBR > totalW && rBL + rBR > 0) fPre = Math.min(fPre, totalW / (rBL + rBR));\n' +
'        if (rTL + rBL > totalH && rTL + rBL > 0) fPre = Math.min(fPre, totalH / (rTL + rBL));\n' +
'        if (rTR + rBR > totalH && rTR + rBR > 0) fPre = Math.min(fPre, totalH / (rTR + rBR));\n' +
'        if (fPre < 0) fPre = 0;\n' +
'        rTL *= fPre; rTR *= fPre; rBR *= fPre; rBL *= fPre;\n' +
'\n' +
'        // الخطوة 1: تطبيق Path Offset أولاً لتطابق Fill Offset Paths (Round Join)\n' +
'        var pathOff = 0;\n' +
'        try { pathOff = srcL.effect("Path Offset")(1).value; } catch(ePO) {}\n' +
'        var fillW = totalW + 2 * pathOff;\n' +
'        var fillH = totalH + 2 * pathOff;\n' +
'\n' +
'        if (fillW <= 0 || fillH <= 0) {\n' +
'            // التعبئة انهارت كلياً بسبب Path Offset السالب -> إخفاء الحد تماماً\n' +
'            createPath([[0, 0]], [[0, 0]], [[0, 0]], false);\n' +
'        } else {\n' +
'            left -= pathOff; right += pathOff; top -= pathOff; bottom += pathOff;\n' +
'            var bTL = (pathOff > 0) ? (rTL + pathOff) : ((rTL > 0) ? Math.max(0, rTL + pathOff) : 0);\n' +
'            var bTR = (pathOff > 0) ? (rTR + pathOff) : ((rTR > 0) ? Math.max(0, rTR + pathOff) : 0);\n' +
'            var bBR = (pathOff > 0) ? (rBR + pathOff) : ((rBR > 0) ? Math.max(0, rBR + pathOff) : 0);\n' +
'            var bBL = (pathOff > 0) ? (rBL + pathOff) : ((rBL > 0) ? Math.max(0, rBL + pathOff) : 0);\n' +
'\n' +
'            var fFill = 1;\n' +
'            if (bTL + bTR > fillW && bTL + bTR > 0) fFill = Math.min(fFill, fillW / (bTL + bTR));\n' +
'            if (bBL + bBR > fillW && bBL + bBR > 0) fFill = Math.min(fFill, fillW / (bBL + bBR));\n' +
'            if (bTL + bBL > fillH && bTL + bBL > 0) fFill = Math.min(fFill, fillH / (bTL + bBL));\n' +
'            if (bTR + bBR > fillH && bTR + bBR > 0) fFill = Math.min(fFill, fillH / (bTR + bBR));\n' +
'            if (fFill < 0) fFill = 0;\n' +
'            bTL *= fFill; bTR *= fFill; bBR *= fFill; bBL *= fFill;\n' +
'\n' +
'            // الاحتفاظ بحدود التعبئة الدقيقة قبل إزاحة Stroke Align\n' +
'            var fLeft = left, fRight = right, fTop = top, fBottom = bottom;\n' +
'\n' +
'            // الخطوة 2: تطبيق Stroke Align متسلسلاً مع تقليص Inside Stroke Width المطابق لـ BoxManager\n' +
'            var sAlign = 0;\n' +
'            try { sAlign = Math.round(srcL.effect("Stroke Align")(1).value); } catch(eSA) { sAlign = 0; }\n' +
'            var swEff = (sAlign == 1) ? Math.min(sw, Math.min(fillW, fillH)) : sw;\n' +
'            var alignShift = (sAlign == 1) ? (-swEff / 2) : ((sAlign == 2) ? (swEff / 2) : 0);\n' +
'            var allOn = (sT == 1 && sR == 1 && sB == 1 && sL == 1);\n' +
'\n' +
'            var lShift = (allOn || sL == 1) ? alignShift : 0;\n' +
'            var rShift = (allOn || sR == 1) ? alignShift : 0;\n' +
'            var tShift = (allOn || sT == 1) ? alignShift : 0;\n' +
'            var bShift = (allOn || sB == 1) ? alignShift : 0;\n' +
'\n' +
'            left -= lShift; right += rShift; top -= tShift; bottom += bShift;\n' +
'            if (right < left) { var mxP = (left + right) / 2; left = mxP; right = mxP; }\n' +
'            if (bottom < top) { var myP = (top + bottom) / 2; top = myP; bottom = myP; }\n' +
'            var strokeW = Math.max(0, right - left);\n' +
'            var strokeH = Math.max(0, bottom - top);\n' +
'\n' +
'            var _calcStRad = function(bRad, adjBoth) {\n' +
'                if (!adjBoth) return bRad;\n' +
'                if (sAlign == 2) return (bRad > 0) ? (bRad + alignShift * Math.min(1, bRad)) : 0;\n' +
'                if (sAlign == 1) {\n' +
'                    if (bRad <= 0.001) return 0;\n' +
'                    // حد أدنى 0.002 يمنع بروز زوايا Miter المربّعة خارج الـ Fill المستدير عندما r <= sw/2\n' +
'                    return (strokeW > 0.01 && strokeH > 0.01) ? Math.max(0.002, bRad + alignShift) : Math.max(0, bRad + alignShift);\n' +
'                }\n' +
'                return bRad;\n' +
'            };\n' +
'\n' +
'            var cTL = allOn || (sT == 1 && sL == 1);\n' +
'            var cTR = allOn || (sT == 1 && sR == 1);\n' +
'            var cBR = allOn || (sB == 1 && sR == 1);\n' +
'            var cBL = allOn || (sB == 1 && sL == 1);\n' +
'\n' +
'            rTL = _calcStRad(bTL, cTL);\n' +
'            rTR = _calcStRad(bTR, cTR);\n' +
'            rBR = _calcStRad(bBR, cBR);\n' +
'            rBL = _calcStRad(bBL, cBL);\n' +
'\n' +
'            var fSt = 1;\n' +
'            if (allOn) {\n' +
'                if (rTL + rTR > strokeW && rTL + rTR > 0) fSt = Math.min(fSt, strokeW / (rTL + rTR));\n' +
'                if (rBL + rBR > strokeW && rBL + rBR > 0) fSt = Math.min(fSt, strokeW / (rBL + rBR));\n' +
'                if (rTL + rBL > strokeH && rTL + rBL > 0) fSt = Math.min(fSt, strokeH / (rTL + rBL));\n' +
'                if (rTR + rBR > strokeH && rTR + rBR > 0) fSt = Math.min(fSt, strokeH / (rTR + rBR));\n' +
'                if (fSt < 0) fSt = 0;\n' +
'                rTL *= fSt; rTR *= fSt; rBR *= fSt; rBL *= fSt;\n' +
'            }\n' +
'\n' +
'            var k = 0.55228475;\n' +
'\n' +
'            var _mergePts = function(pArr, iArr, oArr, isClosed) {\n' +
'                var mp = [], mi = [], mo = [];\n' +
'                for (var vi = 0; vi < pArr.length; vi++) {\n' +
'                    if (mp.length > 0 &&\n' +
'                        Math.abs(pArr[vi][0] - mp[mp.length - 1][0]) < 1e-3 &&\n' +
'                        Math.abs(pArr[vi][1] - mp[mp.length - 1][1]) < 1e-3) {\n' +
'                        mo[mo.length - 1] = oArr[vi];\n' +
'                    } else {\n' +
'                        mp.push(pArr[vi]); mi.push(iArr[vi]); mo.push(oArr[vi]);\n' +
'                    }\n' +
'                }\n' +
'                if (isClosed && mp.length > 1 &&\n' +
'                    Math.abs(mp[mp.length - 1][0] - mp[0][0]) < 1e-3 &&\n' +
'                    Math.abs(mp[mp.length - 1][1] - mp[0][1]) < 1e-3) {\n' +
'                    mi[0] = mi[mi.length - 1];\n' +
'                    mp.pop(); mi.pop(); mo.pop();\n' +
'                }\n' +
'                return { pts: mp, inT: mi, outT: mo };\n' +
'            };\n' +
'\n' +
'            if (allOn) {\n' +
'                var fullPts = [], fullInT = [], fullOutT = [];\n' +
'                if (rTL >= 0.001) { fullPts.push([left + rTL, top]); fullInT.push([-rTL * k, 0]); fullOutT.push([0, 0]); }\n' +
'                else { fullPts.push([left, top]); fullInT.push([0, 0]); fullOutT.push([0, 0]); }\n' +
'                if (rTR >= 0.001) {\n' +
'                    fullPts.push([right - rTR, top]); fullInT.push([0, 0]); fullOutT.push([rTR * k, 0]);\n' +
'                    fullPts.push([right, top + rTR]); fullInT.push([0, -rTR * k]); fullOutT.push([0, 0]);\n' +
'                } else { fullPts.push([right, top]); fullInT.push([0, 0]); fullOutT.push([0, 0]); }\n' +
'                if (rBR >= 0.001) {\n' +
'                    fullPts.push([right, bottom - rBR]); fullInT.push([0, 0]); fullOutT.push([0, rBR * k]);\n' +
'                    fullPts.push([right - rBR, bottom]); fullInT.push([rBR * k, 0]); fullOutT.push([0, 0]);\n' +
'                } else { fullPts.push([right, bottom]); fullInT.push([0, 0]); fullOutT.push([0, 0]); }\n' +
'                if (rBL >= 0.001) {\n' +
'                    fullPts.push([left + rBL, bottom]); fullInT.push([0, 0]); fullOutT.push([-rBL * k, 0]);\n' +
'                    fullPts.push([left, bottom - rBL]); fullInT.push([0, rBL * k]); fullOutT.push([0, 0]);\n' +
'                } else { fullPts.push([left, bottom]); fullInT.push([0, 0]); fullOutT.push([0, 0]); }\n' +
'                if (rTL >= 0.001) { fullPts.push([left, top + rTL]); fullInT.push([0, 0]); fullOutT.push([0, -rTL * k]); }\n' +
'                var mcAll = _mergePts(fullPts, fullInT, fullOutT, true);\n' +
'                createPath(mcAll.pts, mcAll.inT, mcAll.outT, true);\n' +
'            } else {\n' +
'                // حساب نقاط البداية والنهاية المتطابقة مع Fill عند الأطراف المفتوحة ومزاحة بدقة عند الزوايا المفعّلة\n' +
'                var tSX = cTL ? (left + rTL) : (fLeft + bTL);\n' +
'                var tEX = cTR ? (right - rTR) : (fRight - bTR);\n' +
'                var rSY = cTR ? (top + rTR) : (fTop + bTR);\n' +
'                var rEY = cBR ? (bottom - rBR) : (fBottom - bBR);\n' +
'                var bSX = cBR ? (right - rBR) : (fRight - bBR);\n' +
'                var bEX = cBL ? (left + rBL) : (fLeft + bBL);\n' +
'                var lSY = cBL ? (bottom - rBL) : (fBottom - bBL);\n' +
'                var lEY = cTL ? (top + rTL) : (fTop + bTL);\n' +
'\n' +
'                var edgesInfo = [\n' +
'                    { s: [tSX, top], e: [tEX, top], rNext: rTR, outN: [rTR * k, 0], inN: [0, -rTR * k], fillSpan: Math.max(0, (fRight - bTR) - (fLeft + bTL)), bPrev: bTL, bNext: bTR },\n' +
'                    { s: [right, rSY], e: [right, rEY], rNext: rBR, outN: [0, rBR * k], inN: [rBR * k, 0], fillSpan: Math.max(0, (fBottom - bBR) - (fTop + bTR)), bPrev: bTR, bNext: bBR },\n' +
'                    { s: [bSX, bottom], e: [bEX, bottom], rNext: rBL, outN: [-rBL * k, 0], inN: [0, rBL * k], fillSpan: Math.max(0, (fRight - bBR) - (fLeft + bBL)), bPrev: bBR, bNext: bBL },\n' +
'                    { s: [left, lSY], e: [left, lEY], rNext: rTL, outN: [0, -rTL * k], inN: [-rTL * k, 0], fillSpan: Math.max(0, (fBottom - bBL) - (fTop + bTL)), bPrev: bBL, bNext: bTL }\n' +
'                ];\n' +
'\n' +
'                var runEdges = [];\n' +
'                if (twoOppTB) {\n' +
'                    runEdges = (runIdx == 2) ? [2] : [0];\n' +
'                } else if (twoOppRL) {\n' +
'                    runEdges = (runIdx == 2) ? [3] : [1];\n' +
'                } else {\n' +
'                    var flags = [sT, sR, sB, sL];\n' +
'                    var offPos = -1;\n' +
'                    for (var fi = 0; fi < 4; fi++) {\n' +
'                        if (flags[fi] == 0) { offPos = fi; break; }\n' +
'                    }\n' +
'                    for (var step = 1; step <= 4; step++) {\n' +
'                        var idx = (offPos + step) % 4;\n' +
'                        if (flags[idx] == 1) runEdges.push(idx);\n' +
'                        else if (runEdges.length > 0) break;\n' +
'                    }\n' +
'                }\n' +
'\n' +
'                if (runEdges.length == 0) {\n' +
'                    createPath([[0, 0]], [[0, 0]], [[0, 0]], false);\n' +
'                } else {\n' +
'                    var pts = [], inT = [], outT = [];\n' +
'                    var e0 = runEdges[0];\n' +
'                    var firstInfo = edgesInfo[e0];\n' +
'                    var bAvg = (firstInfo.bPrev + firstInfo.bNext) * 0.5;\n' +
'\n' +
'                    // بناء قوس Pill/Circle متحد المركز (متدرج بزاوية alpha بلا قفزة عند fillSpan -> bAvg)\n' +
'                    if (runEdges.length == 1 && bAvg > 0.01 && firstInfo.fillSpan < bAvg) {\n' +
'                        var blend = Math.max(0, Math.min(1, 1 - firstInfo.fillSpan / bAvg));\n' +
'                        var alpha = (Math.PI / 4) * blend;\n' +
'                        var rCap = Math.max(0.002, bAvg + alignShift);\n' +
'                        var hA = rCap * (4 / 3) * Math.tan(alpha / 4);\n' +
'                        var sinA = Math.sin(alpha);\n' +
'                        var cosA = Math.cos(alpha);\n' +
'                        var midP, p1, p2, o1, iM, oM, i2;\n' +
'                        if (e0 == 0) {\n' +
'                            var cx0 = (fLeft + fRight) * 0.5, cy0 = fTop + bAvg;\n' +
'                            var halfS = firstInfo.fillSpan * 0.5;\n' +
'                            p1 = [cx0 - halfS - rCap * sinA, cy0 - rCap * cosA];\n' +
'                            o1 = [hA * cosA, -hA * sinA];\n' +
'                            var sP = [cx0 - halfS, cy0 - rCap], eP = [cx0 + halfS, cy0 - rCap];\n' +
'                            p2 = [cx0 + halfS + rCap * sinA, cy0 - rCap * cosA];\n' +
'                            i2 = [-hA * cosA, -hA * sinA];\n' +
'                            pts.push(p1, sP, eP, p2);\n' +
'                            inT.push([0, 0], [-hA, 0], [0, 0], i2);\n' +
'                            outT.push(o1, [0, 0], [hA, 0], [0, 0]);\n' +
'                        } else if (e0 == 1) {\n' +
'                            var cx1 = fRight - bAvg, cy1 = (fTop + fBottom) * 0.5;\n' +
'                            var halfS1 = firstInfo.fillSpan * 0.5;\n' +
'                            p1 = [cx1 + rCap * cosA, cy1 - halfS1 - rCap * sinA];\n' +
'                            o1 = [hA * sinA, hA * cosA];\n' +
'                            var sP1 = [cx1 + rCap, cy1 - halfS1], eP1 = [cx1 + rCap, cy1 + halfS1];\n' +
'                            p2 = [cx1 + rCap * cosA, cy1 + halfS1 + rCap * sinA];\n' +
'                            i2 = [hA * sinA, -hA * cosA];\n' +
'                            pts.push(p1, sP1, eP1, p2);\n' +
'                            inT.push([0, 0], [0, -hA], [0, 0], i2);\n' +
'                            outT.push(o1, [0, 0], [0, hA], [0, 0]);\n' +
'                        } else if (e0 == 2) {\n' +
'                            var cx2 = (fLeft + fRight) * 0.5, cy2 = fBottom - bAvg;\n' +
'                            var halfS2 = firstInfo.fillSpan * 0.5;\n' +
'                            p1 = [cx2 + halfS2 + rCap * sinA, cy2 + rCap * cosA];\n' +
'                            o1 = [-hA * cosA, hA * sinA];\n' +
'                            var sP2 = [cx2 + halfS2, cy2 + rCap], eP2 = [cx2 - halfS2, cy2 + rCap];\n' +
'                            p2 = [cx2 - halfS2 - rCap * sinA, cy2 + rCap * cosA];\n' +
'                            i2 = [hA * cosA, hA * sinA];\n' +
'                            pts.push(p1, sP2, eP2, p2);\n' +
'                            inT.push([0, 0], [hA, 0], [0, 0], i2);\n' +
'                            outT.push(o1, [0, 0], [-hA, 0], [0, 0]);\n' +
'                        } else {\n' +
'                            var cx3 = fLeft + bAvg, cy3 = (fTop + fBottom) * 0.5;\n' +
'                            var halfS3 = firstInfo.fillSpan * 0.5;\n' +
'                            p1 = [cx3 - rCap * cosA, cy3 + halfS3 + rCap * sinA];\n' +
'                            o1 = [-hA * sinA, -hA * cosA];\n' +
'                            var sP3 = [cx3 - rCap, cy3 + halfS3], eP3 = [cx3 - rCap, cy3 - halfS3];\n' +
'                            p2 = [cx3 - rCap * cosA, cy3 - halfS3 - rCap * sinA];\n' +
'                            i2 = [-hA * sinA, hA * cosA];\n' +
'                            pts.push(p1, sP3, eP3, p2);\n' +
'                            inT.push([0, 0], [0, hA], [0, 0], i2);\n' +
'                            outT.push(o1, [0, 0], [0, -hA], [0, 0]);\n' +
'                        }\n' +
'                    } else {\n' +
'                        pts.push(firstInfo.s);\n' +
'                        inT.push([0, 0]);\n' +
'                        outT.push([0, 0]);\n' +
'\n' +
'                        for (var ri = 0; ri < runEdges.length; ri++) {\n' +
'                            var curInfo = edgesInfo[runEdges[ri]];\n' +
'                            var isLast = (ri == runEdges.length - 1);\n' +
'                            if (isLast) {\n' +
'                                pts.push(curInfo.e);\n' +
'                                inT.push([0, 0]);\n' +
'                                outT.push([0, 0]);\n' +
'                            } else if (curInfo.rNext > 0.01) {\n' +
'                                var nextInfo = edgesInfo[runEdges[ri + 1]];\n' +
'                                pts.push(curInfo.e);\n' +
'                                inT.push([0, 0]);\n' +
'                                outT.push(curInfo.outN);\n' +
'\n' +
'                                pts.push(nextInfo.s);\n' +
'                                inT.push(curInfo.inN);\n' +
'                                outT.push([0, 0]);\n' +
'                            } else {\n' +
'                                pts.push(curInfo.e);\n' +
'                                inT.push([0, 0]);\n' +
'                                outT.push([0, 0]);\n' +
'                            }\n' +
'                        }\n' +
'                    }\n' +
'                    var mcOpen = _mergePts(pts, inT, outT, false);\n' +
'                    createPath(mcOpen.pts, mcOpen.inT, mcOpen.outT, false);\n' +
'                }\n' +
'            }\n' +
'        }\n' +
'    }\n' +
'}';
    }

    if (category === "box" && name === "hideWhenEmpty") {
        return '// TEXTORO Hide When Empty Expression v1.3\n' +
'// إخفاء الصندوق عند عدم وجود نص حقيقي مع دعم Parented و Unparented (Target Text)\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var srcL = (typeof hasParent !== "undefined") ? (hasParent ? parent : null) : ((typeof parent !== "undefined") ? parent : null);\n' +
'if (!srcL) { try { var _tt = effect("Target Text")(1); if (_tt && !_tt.name && _tt.value) _tt = _tt.value; if (_tt != null && _tt.name != "") srcL = _tt; } catch(eT) {} }\n' +
'\n' +
'if (!srcL) {\n' +
'    value;\n' +
'} else {\n' +
'    var parentVisible = true;\n' +
'    try { parentVisible = (time >= srcL.inPoint && time < srcL.outPoint); } catch(eVis) { parentVisible = true; }\n' +
'    if (!parentVisible) {\n' +
'        0;\n' +
'    } else {\n' +
'        var src = "";\n' +
'        try {\n' +
'            var _stP = srcL.text.sourceText;\n' +
'            src = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);\n' +
'        } catch(e) { src = ""; }\n' +
'        var hasTw = false, showCur = 0, beforeTxt = 0, curType = 0, tb = 0;\n' +
'        try { showCur = srcL.effect("Show Cursor")(1).value; hasTw = true; } catch(eS) {}\n' +
'        try { tb = srcL.effect("Type Blur")(1).value; } catch(eB) {}\n' +
'        if (tb > 0) showCur = 0;\n' +
'\n' +
'        var txt = src;\n' +
'        if (hasTw && showCur == 1) {\n' +
'            try { beforeTxt = srcL.effect("Cursor Before Text")(1).value; } catch(eBf) {}\n' +
'            try { curType = Math.round(srcL.effect("Cursor Type")(1).value); } catch(eCt) {}\n' +
'            var curStr = "";\n' +
'            if (curType == -1) {\n' +
'                try {\n' +
'                    var pm = srcL.marker;\n' +
'                    if (pm && pm.numKeys > 0) {\n' +
'                        for (var mi = 1; mi <= pm.numKeys; mi++) {\n' +
'                            var mc = pm.key(mi).comment;\n' +
'                            if (mc && mc.indexOf("CURSOR_CHAR:") == 0 && mc.length > 12) {\n' +
'                                curStr = mc.substring(12);\n' +
'                                break;\n' +
'                            }\n' +
'                        }\n' +
'                    }\n' +
'                } catch(eC) {}\n' +
'                if (!curStr) curStr = "|";\n' +
'            } else {\n' +
'                var cArr = ["|", "_", "\\u2588", "\\u258C", "\\u258E", "\\u25CF", "\\u25C6"];\n' +
'                curStr = cArr[Math.max(0, Math.min(6, curType))];\n' +
'            }\n' +
'            if (curStr && txt.length >= curStr.length) {\n' +
'                if (beforeTxt == 1 && txt.indexOf(curStr) == 0) {\n' +
'                    txt = txt.substring(curStr.length);\n' +
'                } else if (beforeTxt == 0 && txt.lastIndexOf(curStr) == txt.length - curStr.length) {\n' +
'                    txt = txt.substring(0, txt.length - curStr.length);\n' +
'                }\n' +
'            }\n' +
'        }\n' +
'        txt = txt.replace(/[\\s\\u200B\\u200C\\u200D\\u200E\\u200F\\uFEFF]/g, "");\n' +
'        var ctrlVal = 100;\n' +
'        try { ctrlVal = srcL.effect("{{OPACITY_CONTROL}}")(1).value; } catch(e) {}\n' +
'        txt.length > 0 ? clamp(ctrlVal, 0, 100) : 0;\n' +
'    }\n' +
'}';
    }

    if (category === "typewriter" && name === "blurAmount") {
        return '// TEXTORO Typewriter Blur Amount Expression v1.6\n' +
'// سقف settleTime متناظر (Math.min(0.15, dur * 0.5)) لجميع مراحل IN و OUT و Reverse\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var b = 0;\n' +
'try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }\n' +
'\n' +
'if (b <= 0) {\n' +
'    [0, 0];\n' +
'} else {\n' +
'    var auto = 1;\n' +
'    try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }\n' +
'    var blurOut = 1;\n' +
'    try { blurOut = effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'    var isRev = 0;\n' +
'    try { isRev = effect("TW Reverse")(1).value; } catch(e) { isRev = 0; }\n' +
'\n' +
'    if (auto == 1) {\n' +
'        var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'        var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'        var m = thisLayer.marker;\n' +
'        if (m && m.numKeys > 0) {\n' +
'            for (var i = 1; i <= m.numKeys; i++) {\n' +
'                var c = m.key(i).comment;\n' +
'                var mt = m.key(i).time - inPoint;\n' +
'                if (c == "IN_START") { inStart = mt; hasInStart = true; }\n' +
'                else if (c == "IN_END") { inEnd = mt; hasInEnd = true; }\n' +
'                else if (c == "OUT_START") { outStart = mt; hasOutStart = true; }\n' +
'                else if (c == "OUT_END") { outEnd = mt; hasOutEnd = true; }\n' +
'            }\n' +
'        }\n' +
'        if (!hasInStart && hasInEnd && inEnd > 0) { inStart = 0; hasInStart = true; }\n' +
'        var effInStart = hasInStart ? inStart : 0;\n' +
'        var effInEnd = (hasInEnd && inEnd > effInStart) ? inEnd : (effInStart + 2);\n' +
'        var effOutEnd = (hasOutStart && hasOutEnd && outEnd > outStart) ? outEnd : (outStart + 2);\n' +
'        var curT = time - inPoint;\n' +
'        var settleTime = 0.15;\n' +
'\n' +
'        if (curT >= effInStart && curT < effInEnd) {\n' +
'            var inSettle = Math.min(settleTime, (effInEnd - effInStart) * 0.5);\n' +
'            if (isRev == 1) {\n' +
'                var revInElap = curT - effInStart;\n' +
'                var revInF = (inSettle > 0 && revInElap < inSettle) ? (revInElap / inSettle) : 1;\n' +
'                var curBRevIn = b * revInF;\n' +
'                [curBRevIn, curBRevIn];\n' +
'            } else {\n' +
'                var timeLeft = effInEnd - curT;\n' +
'                var factor = (inSettle > 0 && timeLeft < inSettle && timeLeft >= 0) ? (timeLeft / inSettle) : 1;\n' +
'                var curB = b * factor;\n' +
'                [curB, curB];\n' +
'            }\n' +
'        } else if (blurOut == 1 && hasOutStart && curT >= outStart && curT < effOutEnd) {\n' +
'            var outSettle = Math.min(settleTime, (effOutEnd - outStart) * 0.5);\n' +
'            if (isRev == 1) {\n' +
'                var revOutLeft = effOutEnd - curT;\n' +
'                var revOutF = (outSettle > 0 && revOutLeft < outSettle && revOutLeft >= 0) ? (revOutLeft / outSettle) : 1;\n' +
'                var curBRevOut = b * revOutF;\n' +
'                [curBRevOut, curBRevOut];\n' +
'            } else {\n' +
'                var outElapsed = curT - outStart;\n' +
'                var outFactor = (outSettle > 0 && outElapsed < outSettle) ? (outElapsed / outSettle) : 1;\n' +
'                var curBOut = b * outFactor;\n' +
'                [curBOut, curBOut];\n' +
'            }\n' +
'        } else {\n' +
'            [0, 0];\n' +
'        }\n' +
'    } else {\n' +
'        var p = 0;\n' +
'        var vel = 0;\n' +
'        try {\n' +
'            var progEff = effect("TW Progress")(1);\n' +
'            p = progEff.value;\n' +
'            if (typeof progEff.velocity === "number") vel = progEff.velocity;\n' +
'        } catch(e) { p = 0; vel = 0; }\n' +
'        if (p <= 0 || p >= 100 || (blurOut == 0 && ((isRev == 0 && vel < -0.01) || (isRev == 1 && vel > 0.01)))) {\n' +
'            [0, 0];\n' +
'        } else {\n' +
'            var curB = (isRev == 1) ? ((p < 10) ? b * (p / 10) : b) : ((p > 90) ? b * ((100 - p) / 10) : b);\n' +
'            [curB, curB];\n' +
'        }\n' +
'    }\n' +
'}';
    }

    if (category === "typewriter" && name === "blurRangeStart") {
        return '// TEXTORO Typewriter Blur Range Start Expression v1.5\n' +
'// يحدد بداية نطاق الحروف النشطة المتأثرة بالضبابية اللحظية في مرحلتي IN و OUT (اختيارياً)\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var b = 0;\n' +
'try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }\n' +
'\n' +
'if (b <= 0) {\n' +
'    100;\n' +
'} else {\n' +
'    var isDone = false;\n' +
'    var chainedBlur = -1;\n' +
'    try {\n' +
'        var _anB = text.animator("Type Blur").property.blur;\n' +
'        if (_anB && _anB.length >= 1) chainedBlur = _anB[0];\n' +
'    } catch(_eChB) { chainedBlur = -1; }\n' +
'\n' +
'    if (chainedBlur >= 0) {\n' +
'        if (chainedBlur <= 0) isDone = true;\n' +
'    } else {\n' +
'        var auto = 1;\n' +
'        try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }\n' +
'        var blurOut = 1;\n' +
'        try { blurOut = effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'\n' +
'        if (auto == 1) {\n' +
'            var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'            var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'            var m = thisLayer.marker;\n' +
'            if (m && m.numKeys > 0) {\n' +
'                for (var i = 1; i <= m.numKeys; i++) {\n' +
'                    var c = m.key(i).comment;\n' +
'                    var mt = m.key(i).time - inPoint;\n' +
'                    if (c == "IN_START") { inStart = mt; hasInStart = true; }\n' +
'                    else if (c == "IN_END") { inEnd = mt; hasInEnd = true; }\n' +
'                    else if (c == "OUT_START") { outStart = mt; hasOutStart = true; }\n' +
'                    else if (c == "OUT_END") { outEnd = mt; hasOutEnd = true; }\n' +
'                }\n' +
'            }\n' +
'            if (!hasInStart && hasInEnd && inEnd > 0) { inStart = 0; hasInStart = true; }\n' +
'            var effInStart = hasInStart ? inStart : 0;\n' +
'            var effInEnd = (hasInEnd && inEnd > effInStart) ? inEnd : (effInStart + 2);\n' +
'            var effOutEnd = (hasOutStart && hasOutEnd && outEnd > outStart) ? outEnd : (outStart + 2);\n' +
'            var curT = time - inPoint;\n' +
'            var inActive = (curT >= effInStart && curT < effInEnd);\n' +
'            var outActive = (blurOut == 1 && hasOutStart && curT >= outStart && curT < effOutEnd);\n' +
'\n' +
'            if (!inActive && !outActive) {\n' +
'                isDone = true;\n' +
'            }\n' +
'        } else {\n' +
'            var p = 0;\n' +
'            try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }\n' +
'            if (p <= 0 || p >= 100) isDone = true;\n' +
'        }\n' +
'    }\n' +
'\n' +
'    var _aeCharCount = function(s) {\n' +
'        var cnt = 0;\n' +
'        for (var ci = 0; ci < s.length; ci++) {\n' +
'            var cc = s.charCodeAt(ci);\n' +
'            if (cc >= 0xD800 && cc <= 0xDBFF && ci + 1 < s.length) {\n' +
'                var lo = s.charCodeAt(ci + 1);\n' +
'                if (lo >= 0xDC00 && lo <= 0xDFFF) ci++;\n' +
'            }\n' +
'            cnt++;\n' +
'        }\n' +
'        return cnt;\n' +
'    };\n' +
'\n' +
'    if (isDone) {\n' +
'        0;\n' +
'    } else {\n' +
'        var _stP = text.sourceText;\n' +
'        var rawTxt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP);\n' +
'        var txt = rawTxt.replace(/[\\r\\n\\u0003]/g, "");\n' +
'        var len = _aeCharCount(txt);\n' +
'        if (len <= 0) {\n' +
'            0;\n' +
'        } else {\n' +
'            // نافذة التلاشي للضبابية: في Word Mode تغطي الكلمة الأخيرة فقط؛ في Char Mode تغطي آخر 3 مجموعات Grapheme دون شطر التشكيل أو ZWJ\n' +
'            var wm = 0;\n' +
'            try { wm = effect("Word Mode")(1).value; } catch(eWM) { wm = 0; }\n' +
'            var startIdx = 0;\n' +
'            if (wm == 1) {\n' +
'                var trimmedRaw = rawTxt.length;\n' +
'                while (trimmedRaw > 0) {\n' +
'                    var tc = rawTxt.charAt(trimmedRaw - 1);\n' +
'                    if (tc == " " || tc == "\\t" || tc == "\\u00A0" || tc == "\\r" || tc == "\\n" || tc == "\\u0003") trimmedRaw--;\n' +
'                    else break;\n' +
'                }\n' +
'                var wStartRaw = trimmedRaw;\n' +
'                while (wStartRaw > 0) {\n' +
'                    var wc = rawTxt.charAt(wStartRaw - 1);\n' +
'                    if (wc == " " || wc == "\\t" || wc == "\\u00A0" || wc == "\\r" || wc == "\\n" || wc == "\\u0003") break;\n' +
'                    wStartRaw--;\n' +
'                }\n' +
'                var startCodePts = _aeCharCount(rawTxt.substring(0, wStartRaw).replace(/[\\r\\n\\u0003]/g, ""));\n' +
'                var windowSize = Math.max(1, len - startCodePts);\n' +
'                startIdx = Math.max(0, len - windowSize);\n' +
'            } else {\n' +
'                var _isComb = function(u) {\n' +
'                    return (u >= 0x0300 && u <= 0x036F) ||\n' +
'                           (u >= 0x0591 && u <= 0x05BD) || u == 0x05BF || u == 0x05C1 || u == 0x05C2 || u == 0x05C4 || u == 0x05C5 || u == 0x05C7 ||\n' +
'                           (u >= 0x0610 && u <= 0x061A) || (u >= 0x064B && u <= 0x065F) || u == 0x0670 || (u >= 0x06D6 && u <= 0x06ED) ||\n' +
'                           (u >= 0x08D3 && u <= 0x08FF) || u == 0x200C ||\n' +
'                           (u >= 0x1AB0 && u <= 0x1AFF) || (u >= 0x1DC0 && u <= 0x1DFF) ||\n' +
'                           (u >= 0x20D0 && u <= 0x20FF) || u == 0x20E3 ||\n' +
'                           (u >= 0xFE00 && u <= 0xFE0F) || (u >= 0xFE20 && u <= 0xFE2F);\n' +
'                };\n' +
'                var gStarts = [];\n' +
'                var gi = 0;\n' +
'                while (gi < txt.length) {\n' +
'                    gStarts.push(gi);\n' +
'                    var g0 = txt.charCodeAt(gi);\n' +
'                    if (g0 >= 0xD800 && g0 <= 0xDBFF && gi + 1 < txt.length) {\n' +
'                        var glo = txt.charCodeAt(gi + 1);\n' +
'                        gi += (glo >= 0xDC00 && glo <= 0xDFFF) ? 2 : 1;\n' +
'                    } else {\n' +
'                        gi += 1;\n' +
'                    }\n' +
'                    while (gi < txt.length) {\n' +
'                        var gx = txt.charCodeAt(gi);\n' +
'                        if (_isComb(gx)) { gi += 1; continue; }\n' +
'                        if (gx == 0xD83C && gi + 1 < txt.length) {\n' +
'                            var gxLo = txt.charCodeAt(gi + 1);\n' +
'                            if (gxLo >= 0xDFFB && gxLo <= 0xDFFF) { gi += 2; continue; }\n' +
'                        }\n' +
'                        if (gx == 0x200D && gi + 1 < txt.length) {\n' +
'                            gi += 1;\n' +
'                            var gzc = txt.charCodeAt(gi);\n' +
'                            if (gzc >= 0xD800 && gzc <= 0xDBFF && gi + 1 < txt.length) {\n' +
'                                var gzlo = txt.charCodeAt(gi + 1);\n' +
'                                gi += (gzlo >= 0xDC00 && gzlo <= 0xDFFF) ? 2 : 1;\n' +
'                            } else {\n' +
'                                gi += 1;\n' +
'                            }\n' +
'                            continue;\n' +
'                        }\n' +
'                        break;\n' +
'                    }\n' +
'                }\n' +
'                var gCount = gStarts.length;\n' +
'                if (gCount <= 3) {\n' +
'                    startIdx = 0;\n' +
'                } else {\n' +
'                    startIdx = _aeCharCount(txt.substring(0, gStarts[gCount - 3]));\n' +
'                }\n' +
'            }\n' +
'            Math.max(0, (startIdx / len) * 100);\n' +
'        }\n' +
'    }\n' +
'}';
    }

    if (category === "typewriter" && name === "blurRangeEnd") {
        return '// TEXTORO Typewriter Blur Range End Expression v1.5\n' +
'// يحدد نهاية نطاق الحروف النشطة المتأثرة بالضبابية اللحظية في مرحلتي IN و OUT (اختيارياً)\n' +
'// ═══════════════════════════════════════════════════════════════════\n' +
'\n' +
'var b = 0;\n' +
'try { b = effect("Type Blur")(1).value; } catch(e) { b = 0; }\n' +
'\n' +
'if (b <= 0) {\n' +
'    100;\n' +
'} else {\n' +
'    var isDone = false;\n' +
'    var chainedBlur = -1;\n' +
'    try {\n' +
'        var _anB = text.animator("Type Blur").property.blur;\n' +
'        if (_anB && _anB.length >= 1) chainedBlur = _anB[0];\n' +
'    } catch(_eChB) { chainedBlur = -1; }\n' +
'\n' +
'    if (chainedBlur >= 0) {\n' +
'        if (chainedBlur <= 0) isDone = true;\n' +
'    } else {\n' +
'        var auto = 1;\n' +
'        try { auto = effect("TW Auto")(1).value; } catch(e) { auto = 1; }\n' +
'        var blurOut = 1;\n' +
'        try { blurOut = effect("Blur Out")(1).value; } catch(e) { blurOut = 1; }\n' +
'\n' +
'        if (auto == 1) {\n' +
'            var inStart = 0, inEnd = 0, outStart = 0, outEnd = 0;\n' +
'            var hasInStart = false, hasInEnd = false, hasOutStart = false, hasOutEnd = false;\n' +
'            var m = thisLayer.marker;\n' +
'            if (m && m.numKeys > 0) {\n' +
'                for (var i = 1; i <= m.numKeys; i++) {\n' +
'                    var c = m.key(i).comment;\n' +
'                    var mt = m.key(i).time - inPoint;\n' +
'                    if (c == "IN_START") { inStart = mt; hasInStart = true; }\n' +
'                    else if (c == "IN_END") { inEnd = mt; hasInEnd = true; }\n' +
'                    else if (c == "OUT_START") { outStart = mt; hasOutStart = true; }\n' +
'                    else if (c == "OUT_END") { outEnd = mt; hasOutEnd = true; }\n' +
'                }\n' +
'            }\n' +
'            if (!hasInStart && hasInEnd && inEnd > 0) { inStart = 0; hasInStart = true; }\n' +
'            var effInStart = hasInStart ? inStart : 0;\n' +
'            var effInEnd = (hasInEnd && inEnd > effInStart) ? inEnd : (effInStart + 2);\n' +
'            var effOutEnd = (hasOutStart && hasOutEnd && outEnd > outStart) ? outEnd : (outStart + 2);\n' +
'            var curT = time - inPoint;\n' +
'            var inActive = (curT >= effInStart && curT < effInEnd);\n' +
'            var outActive = (blurOut == 1 && hasOutStart && curT >= outStart && curT < effOutEnd);\n' +
'\n' +
'            if (!inActive && !outActive) {\n' +
'                isDone = true;\n' +
'            }\n' +
'        } else {\n' +
'            var p = 0;\n' +
'            try { p = effect("TW Progress")(1).value; } catch(e) { p = 0; }\n' +
'            if (p <= 0 || p >= 100) isDone = true;\n' +
'        }\n' +
'    }\n' +
'\n' +
'    if (isDone) {\n' +
'        0;\n' +
'    } else {\n' +
'        var _stP = text.sourceText;\n' +
'        var txt = String((_stP && _stP.value !== undefined) ? _stP.value : _stP).replace(/[\\r\\n\\u0003]/g, "");\n' +
'        txt.length > 0 ? 100 : 0;\n' +
'    }\n' +
'}';
    }

    // Default fallback
    return '// Expression not found: ' + category + '/' + name;
}

_debugLog("[TEXTORO] ExpressionLoader module loaded!");
