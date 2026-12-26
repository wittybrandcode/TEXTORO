/**
 * TEXTORO - Controller Manager Module
 * إدارة المتحكمات المركزية
 * 
 * Version: 1.1.0
 * Dependencies: Config.jsx, Utilities.jsx
 * 
 * Features:
 *   - Load controllers from JSON registry
 *   - Create/remove controllers on layers
 *   - Build expressions with shared code
 *   - Validate controller values
 *   - Cache for performance
 */

var CONTROLLERMANAGER_MODULE_LOADED = true;

_debugLog("[TEXTORO] Loading ControllerManager module...");

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});


// ═══════════════════════════════════════════════════════════════════
// CACHE & STATE
// ═══════════════════════════════════════════════════════════════════

var _controllerRegistry = null;
var _controllerCache = {};
var _sharedExprCache = {};
var _motionExprCache = {};
var _builtMotionExprCache = {};

// ═══════════════════════════════════════════════════════════════════
// PATH HELPERS
// ═══════════════════════════════════════════════════════════════════

function getControllersPath() {
    var basePath = getExtensionPath();
    var path = basePath + "config/controllers/";
    _debugLog("[TEXTORO] getControllersPath: " + path);
    return path;
}

function getSharedExpressionsPath() {
    return getExtensionPath() + "host/expressions/shared/";
}

function getMotionExpressionsPath() {
    return getExtensionPath() + "host/expressions/motion/v1.0/";
}

/**
 * اختبار صحة مسار الإضافة
 * @returns {Object} نتيجة الاختبار
 */
function testExtensionPath() {
    var result = {
        extensionPath: getExtensionPath(),
        controllersPath: getControllersPath(),
        registryExists: false,
        typewriterExists: false,
        boxExists: false,
        motionExists: false
    };
    
    try {
        var registryFile = new File(result.controllersPath + "_registry.json");
        result.registryExists = registryFile.exists;
        
        var typewriterFile = new File(result.controllersPath + "typewriter.json");
        result.typewriterExists = typewriterFile.exists;
        
        var boxFile = new File(result.controllersPath + "box.json");
        result.boxExists = boxFile.exists;
        
        var motionFile = new File(result.controllersPath + "motion.json");
        result.motionExists = motionFile.exists;
    } catch(e) {
        result.error = e.toString();
    }
    
    _debugLog("[TEXTORO] testExtensionPath result: " + JSON.stringify(result));
    return result;
}

// ═══════════════════════════════════════════════════════════════════
// REGISTRY LOADING
// ═══════════════════════════════════════════════════════════════════

/**
 * تحميل سجل المتحكمات الرئيسي
 * @param {boolean} forceReload - إعادة التحميل من الملف
 * @returns {Object} السجل
 */
function loadControllerRegistry(forceReload) {
    if (_controllerRegistry && !forceReload) return _controllerRegistry;
    
    try {
        var registryPath = getControllersPath() + "_registry.json";
        _debugLog("[TEXTORO] Loading registry from: " + registryPath);
        
        var registryFile = new File(registryPath);
        
        if (!registryFile.exists) {
            _debugLog("[TEXTORO] Controller registry not found: " + registryPath);
            return _getDefaultRegistry();
        }
        
        registryFile.encoding = "UTF-8";
        registryFile.open("r");
        var content = registryFile.read();
        registryFile.close();
        
        _controllerRegistry = safeJSONParse(content, null);
        if (!_controllerRegistry) {
            return _getDefaultRegistry();
        }
        _debugLog("[TEXTORO] Registry loaded: " +
            (_controllerRegistry.statistics ? _controllerRegistry.statistics.totalControllers : 0) + " controllers");
        
        return _controllerRegistry;
        
    } catch(e) {
        _debugLog("[TEXTORO] Error loading registry: " + e.toString());
        return _getDefaultRegistry();
    }
}

/**
 * تحميل Controllers لفئة معينة
 * @param {string} category - الفئة (typewriter, box, motion)
 * @returns {Object} بيانات الفئة
 */
function loadCategoryControllers(category) {
    var _allowedCtrlCats = {typewriter:1, box:1, motion:1};
    if (!category || !_allowedCtrlCats.hasOwnProperty(String(category))) {
        _debugLog("[TEXTORO] loadCategoryControllers - unsupported category: " + category);
        return null;
    }
    if (_controllerCache[category]) return _controllerCache[category];
    
    try {
        var filePath = getControllersPath() + category + ".json";
        var file = new File(filePath);
        
        if (!file.exists) {
            _debugLog("[TEXTORO] Category file not found: " + category);
            return null;
        }
        
        file.encoding = "UTF-8";
        file.open("r");
        var content = file.read();
        file.close();
        
        var data = safeJSONParse(content, null);
        if (!data) return null;
        _controllerCache[category] = data;
        
        _debugLog("[TEXTORO] Loaded " + category + " (" +
            data.controllersCount + " controllers)");
        return data;
        
    } catch(e) {
        _debugLog("[TEXTORO] Error loading " + category + ": " + e.toString());
        return null;
    }
}

// ═══════════════════════════════════════════════════════════════════
// CONTROLLER CREATION
// ═══════════════════════════════════════════════════════════════════

/**
 * إنشاء Controllers من السجل
 * @param {Layer} layer - الطبقة
 * @param {string} category - الفئة
 * @param {Object} values - القيم المخصصة (اختياري)
 * @param {Array} only - قائمة أسماء محددة فقط (اختياري)
 * @returns {boolean} نجاح العملية
 */
function createControllersFromRegistry(layer, category, values, only) {
    var categoryData = loadCategoryControllers(category);
    if (!categoryData || !categoryData.controllers) {
        _debugLog("[TEXTORO] No controllers for: " + category);
        return false;
    }
    
    var fx = layer.property("ADBE Effect Parade");
    var fxIdx = (typeof createEffectIndex === "function") ? createEffectIndex(fx) : null;
    var controllers = categoryData.controllers;
    values = values || {};
    var onlyMap = null;
    if (only && only.length > 0) {
        onlyMap = {};
        for (var oi = 0; oi < only.length; oi++) onlyMap[only[oi]] = true;
    }
    
    var count = 0;
    for (var name in controllers) {
        if (!controllers.hasOwnProperty(name)) continue;
        
        // تخطي إذا كانت قائمة محددة ولم يكن الاسم فيها
        if (onlyMap && !onlyMap[name]) continue;
        
        var ctrl = controllers[name];
        // تخطي المتحكمات الاختيارية أو المشروطة إذا لم تُمرَّر قيمتها صراحةً
        if ((ctrl.optional === true || ctrl.conditional === true || ctrl.condition) && values[name] === undefined) {
            continue;
        }
        var value = (values[name] !== undefined) ? values[name] : ctrl["default"];

        // F-14: عزل أخطاء العنصر الواحد - بريس تالف لا يجهض العملية كاملة
        try {
            // التحقق من صحة القيمة
            value = _validateValue(ctrl, value);

            switch (ctrl.type) {
                case "slider":
                    addSlider(fx, name, value, fxIdx);
                    break;
                case "checkbox":
                    addCheckbox(fx, name, value, fxIdx);
                    break;
                case "color":
                    addColor(fx, name, value, fxIdx);
                    break;
                case "point":
                    addPoint(fx, name, value, fxIdx);
                    break;
                default:
                    _debugLog("[TEXTORO] WARNING unknown controller type '" + ctrl.type + "' for " + name);
            }
            count++;
        } catch (_ctrlErr) {
            _debugLog("[TEXTORO] ERROR creating controller '" + name + "': " + _ctrlErr.toString());
        }
    }

    _debugLog("[TEXTORO] Created " + count + " " + category + " controllers");
    return true;
}

/**
 * إزالة Controllers لفئة معينة
 * @param {Layer} layer - الطبقة
 * @param {string} category - الفئة
 */
function removeControllersFromRegistry(layer, category, excludeNames) {
    var categoryData = loadCategoryControllers(category);
    if (!categoryData || !categoryData.controllers) return false;
    
    var fx = layer.property("ADBE Effect Parade");
    var removeMap = {};
    var exMap = {};
    if (excludeNames && excludeNames.length) {
        for (var ei = 0; ei < excludeNames.length; ei++) {
            exMap[excludeNames[ei]] = true;
        }
    }
    
    for (var name in categoryData.controllers) {
        if (categoryData.controllers.hasOwnProperty(name) && !exMap[name]) {
            removeMap[name] = true;
        }
    }
    
    // إزالة من الأخير للأول ببحث O(1) عبر الخريطة
    for (var i = fx.numProperties; i >= 1; i--) {
        var prop = fx.property(i);
        if (removeMap[prop.name]) {
            prop.remove();
        }
    }
    
    _debugLog("[TEXTORO] Removed " + category + " controllers");
    return true;
}

// ═══════════════════════════════════════════════════════════════════
// CONTROLLER VALUES
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على قيمة Controller
 */
function getControllerValue(layer, name) {
    try {
        var fx = layer.property("ADBE Effect Parade");
        var ctrl = findEffectControl(fx, name);
        if (!ctrl) return null;
        return ctrl.property(1).value;
    } catch(e) {
        return null;
    }
}

/**
 * تعيين قيمة Controller
 */
function setControllerValue(layer, name, value) {
    try {
        var fx = layer.property("ADBE Effect Parade");
        var ctrl = findEffectControl(fx, name);
        if (!ctrl) return false;
        ctrl.property(1).setValue(value);
        return true;
    } catch(e) {
        return false;
    }
}

/**
 * الحصول على القيم الافتراضية لفئة
 */
function getControllerDefaults(category) {
    var categoryData = loadCategoryControllers(category);
    if (!categoryData || !categoryData.controllers) return {};
    
    var defaults = {};
    for (var name in categoryData.controllers) {
        if (categoryData.controllers.hasOwnProperty(name)) {
            defaults[name] = categoryData.controllers[name]["default"];
        }
    }
    return defaults;
}

/**
 * التحقق من صحة القيمة
 */
function validateControllerValue(category, name, value) {
    var categoryData = loadCategoryControllers(category);
    if (!categoryData || !categoryData.controllers[name]) return value;
    return _validateValue(categoryData.controllers[name], value);
}

function _validateValue(ctrl, value) {
    if (!ctrl) return value;
    if (ctrl.type === "slider") {
        var n = (typeof value === "number") ? value : parseFloat(value);
        if (typeof n !== "number" || isNaN(n) || !isFinite(n)) {
            n = (typeof ctrl["default"] === "number" && isFinite(ctrl["default"])) ? ctrl["default"] : 0;
        }
        if (ctrl.min !== undefined && n < ctrl.min) n = ctrl.min;
        if (ctrl.max !== undefined && n > ctrl.max) n = ctrl.max;
        return n;
    }
    if (ctrl.type === "checkbox") {
        return !!value;
    }
    return value;
}

// ═══════════════════════════════════════════════════════════════════
// EXPRESSION BUILDING
// ═══════════════════════════════════════════════════════════════════

/**
 * تحميل Shared Expression من ملف
 * @param {string} name - اسم الملف (بدون .js)
 * @returns {string} محتوى الـ Expression
 */
/**
 * التحقق من أمان اسم ملف الـ Expression لمنع Path Traversal
 * @param {string} name
 * @returns {boolean}
 */
function _isSafeExpressionName(name) {
    if (typeof name !== "string" || !name.length) return false;
    return /^[a-zA-Z0-9_-]+$/.test(name);
}
function loadSharedExpression(name) {
    if (!_isSafeExpressionName(name)) return "";
    if (_sharedExprCache[name]) return _sharedExprCache[name];
    
    try {
        var path = getSharedExpressionsPath() + name + ".js";
        var file = new File(path);
        
        if (!file.exists) {
            _debugLog("[TEXTORO] Shared expr not found: " + name);
            return "";
        }
        
        file.encoding = "UTF-8";
        file.open("r");
        var content = file.read();
        file.close();
        
        // إزالة التعليقات للتصغير
        content = _minifyExpression(content);
        
        _sharedExprCache[name] = content;
        return content;
        
    } catch(e) {
        _debugLog("[TEXTORO] Error loading shared: " + e.toString());
        return "";
    }
}

/**
 * تحميل Motion Expression من ملف
 * @param {string} name - اسم الملف (position, scale, rotation, opacity)
 * @returns {string} محتوى الـ Expression
 */
function loadMotionExpression(name) {
    if (!_isSafeExpressionName(name)) return "";
    if (_motionExprCache[name]) return _motionExprCache[name];
    try {
        var path = getMotionExpressionsPath() + name + ".js";
        var file = new File(path);
        
        if (!file.exists) {
            _debugLog("[TEXTORO] Motion expr not found: " + name);
            return "";
        }
        
        file.encoding = "UTF-8";
        if (!file.open("r")) return "";
        var content = file.read();
        file.close();
        
        var minified = _minifyExpression(content);
        _motionExprCache[name] = minified;
        return minified;
        
    } catch(e) {
        _debugLog("[TEXTORO] Error loading motion expr: " + e.toString());
        return "";
    }
}

/**
 * بناء Expression كامل مع Shared Code
 * @param {string} exprType - نوع الـ Expression (position, scale, etc.)
 * @param {Array} sharedList - قائمة Shared المطلوبة ["easing", "timing"]
 * @returns {string} Expression الكامل
 */
function buildMotionExpression(exprType, sharedList) {
    var cacheKey = String(exprType || "") + "|" + (sharedList && sharedList.length ? sharedList.join(",") : "");
    if (_builtMotionExprCache[cacheKey]) return _builtMotionExprCache[cacheKey];
    var topParts = [];
    var elseParts = [];
    var loadedCount = 0;
    for (var i = 0; i < sharedList.length; i++) {
        var sName = sharedList[i];
        var shared = loadSharedExpression(sName);
        if (shared) {
            loadedCount++;
            if (sName === "easing") topParts.push(shared);
            else elseParts.push(shared);
        }
    }
    var mainExpr = loadMotionExpression(exprType);
    if (!mainExpr) return "";
    if (sharedList && sharedList.length > 0 && loadedCount !== sharedList.length) return "";

    var topBundle = topParts.join("\n");
    var elseBundle = elseParts.join("\n");
    var result = mainExpr;
    if (elseBundle) {
        // حقن الكود المشترك داخل فرع else حتى لا تُقيّم القنوات المعطّلة أي كنترول أو حلقة Markers كل فريم
        var elseIdx = result.indexOf("else {");
        var elseLen = 6;
        if (elseIdx === -1) {
            elseIdx = result.indexOf("else{");
            elseLen = 5;
        }
        if (elseIdx !== -1) {
            result = result.substring(0, elseIdx + elseLen) + "\n" + elseBundle + "\n" + result.substring(elseIdx + elseLen);
        } else {
            result = elseBundle + "\n" + result;
        }
    }
    if (topBundle) {
        result = topBundle + "\n" + result;
    }
    _builtMotionExprCache[cacheKey] = result;
    return result;
}

/**
 * تصغير Expression آمن للسلاسل النصية والـ Regex وASI (يزيل التعليقات والمسافات البادئة دون كسر "//" داخل السلاسل)
 */
function _minifyExpression(code) {
    if (!code) return "";
    var out = [];
    var i = 0, n = code.length;
    var inStr = null;
    var inRegex = false, inCharClass = false;
    var lastNonWs = "";
    while (i < n) {
        var ch = code.charAt(i);
        var nx = (i + 1 < n) ? code.charAt(i + 1) : "";
        if (inStr) {
            out.push(ch);
            if (ch === "\\" && i + 1 < n) { out.push(code.charAt(i + 1)); i += 2; continue; }
            if (ch === inStr) { inStr = null; lastNonWs = ch; }
            i++;
            continue;
        }
        if (inRegex) {
            out.push(ch);
            if (ch === "\\" && i + 1 < n) { out.push(code.charAt(i + 1)); i += 2; continue; }
            if (ch === "[") inCharClass = true;
            else if (ch === "]") inCharClass = false;
            else if (ch === "/" && !inCharClass) { inRegex = false; lastNonWs = "/"; }
            else if (ch === "\n" || ch === "\r") { inRegex = false; inCharClass = false; }
            i++;
            continue;
        }
        if (ch === "\"" || ch === "'") {
            inStr = ch;
            out.push(ch);
            i++;
            continue;
        }
        if (ch === "/" && nx === "*") {
            i += 2;
            while (i < n && !(code.charAt(i) === "*" && code.charAt(i + 1) === "/")) i++;
            i += 2;
            continue;
        }
        if (ch === "/" && nx === "/") {
            while (i < n && code.charAt(i) !== "\n" && code.charAt(i) !== "\r") i++;
            continue;
        }
        if (ch === "/" && (lastNonWs === "" || "=(,:;!?&|+-*/%^~[{".indexOf(lastNonWs) !== -1)) {
            inRegex = true;
            inCharClass = false;
            out.push(ch);
            i++;
            continue;
        }
        out.push(ch);
        if (ch !== " " && ch !== "\t" && ch !== "\r" && ch !== "\n") lastNonWs = ch;
        i++;
    }
    var lines = out.join("").split(/\r?\n/);
    var cleanLines = [];
    for (var li = 0; li < lines.length; li++) {
        var tr = txTrim(lines[li]);
        if (tr) cleanLines.push(tr);
    }
    return cleanLines.join("\n");
}

// ═══════════════════════════════════════════════════════════════════
// INLINE EXPRESSION BUILDERS (للتوافق مع النظام الحالي)
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على EASE_VAL_CODE المضغوط
 * للاستخدام في Expressions المضمنة مع دعم محرك الفيزياء التحليلي
 */
function getEaseValCode() {
    return 'function easeVal(p,eT){' +
        'if(eT==0)return p;' +
        'if(eT==1)return 1-Math.pow(1-p,2);' +
        'if(eT==2)return Math.pow(p,2);' +
        'if(eT==3)return p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2;' +
        'if(eT==4){var n=7.5625,d=2.75;if(p<1/d)return n*p*p;' +
        'if(p<2/d)return n*(p-=1.5/d)*p+0.75;' +
        'if(p<2.5/d)return n*(p-=2.25/d)*p+0.9375;' +
        'return n*(p-=2.625/d)*p+0.984375;}' +
        'if(eT==5)return p<=0?0:p>=1?1:Math.pow(2,-10*p)*Math.sin((p*10-0.75)*2.094)+1;' +
        'if(eT==6)return p<=0?0:p>=1?1:1-Math.exp(-6.91*p)*(Math.cos(9.213*p)+0.75*Math.sin(9.213*p));' +
        'if(eT==7)return p<=0?0:p>=1?1:1-Math.exp(-4.5*p)*(Math.cos(14.5*p)+0.4*Math.sin(14.5*p));' +
        'return p;}' +
        'function applyEaseStrength(rp,eT,eS){var p=rp<=0?0:(rp>=1?1:rp),s=(typeof eS==="number"&&isFinite(eS))?eS:1;if(s<=0||eT==0)return p;if(eT==1)return 1-Math.pow(1-p,1+s);if(eT==2)return Math.pow(p,1+s);if(eT==3)return p<0.5?Math.pow(2*p,1+s)/2:1-Math.pow(2-2*p,1+s)/2;var ez=easeVal(p,eT),ef=(eT==4)?Math.max(0,Math.min(1,s)):Math.max(0,Math.min(2,s));return p+(ez-p)*ef;}' +
        'function solveSpringFirstCross(k,c,m,v){var sm=(typeof m!=="undefined"&&m!==null&&isFinite(m))?Math.max(0.001,Number(m)):1,sk=(typeof k!=="undefined"&&k!==null&&isFinite(k))?Math.max(0.01,Number(k)):180,sc=(typeof c!=="undefined"&&c!==null&&isFinite(c))?Math.max(0,Number(c)):18,v0=(typeof v!=="undefined"&&v!==null&&isFinite(v))?Number(v):0;var w0=Math.sqrt(sk/sm),a=sc/(2*sm),zeta=a/w0;if(zeta<1-1e-10){var wd=w0*Math.sqrt(1-zeta*zeta);return Math.atan2(wd,v0-a)/wd;}if(Math.abs(zeta-1)<=1e-10)return(v0>w0)?(1/(v0-w0)):Infinity;var wh=w0*Math.sqrt(zeta*zeta-1);if(v0>a+wh){var rt=(v0-a+wh)/(v0-a-wh);return(rt>1)?(Math.log(rt)/(2*wh)):Infinity;}return Infinity;}' +
        'function solveSpring(t,k,c,m,v){if(typeof t!=="number"||!isFinite(t)||t<=0)return 0;var sm=(typeof m!=="undefined"&&m!==null&&isFinite(m))?Math.max(0.001,Number(m)):1,sk=(typeof k!=="undefined"&&k!==null&&isFinite(k))?Math.max(0.01,Number(k)):180,sc=(typeof c!=="undefined"&&c!==null&&isFinite(c))?Math.max(0,Number(c)):18,v0=(typeof v!=="undefined"&&v!==null&&isFinite(v))?Number(v):0;var w0=Math.sqrt(sk/sm),a=sc/(2*sm),zeta=a/w0;if(Math.abs(zeta-1)<1e-10)return 1-Math.exp(-w0*t)*(1+(w0-v0)*t);if(zeta<1){var wd=w0*Math.sqrt(1-zeta*zeta),wdt=wd*t,sinc=(wdt<1e-2)?(t*(1-(wdt*wdt)/6+(wdt*wdt*wdt*wdt)/120)):(Math.sin(wdt)/wd);return 1-Math.exp(-a*t)*(Math.cos(wdt)+(a-v0)*sinc);}var wh=w0*Math.sqrt(zeta*zeta-1),wht=wh*t;if(wht<1e-2){var wht2=wht*wht;return 1-Math.exp(-a*t)*(1+wht2/2+(wht2*wht2)/24+(a-v0)*t*(1+wht2/6+(wht2*wht2)/120));}var r1=-(w0*w0)/(a+wh),r2=-(a+wh);return 1-(1/(2*wh))*((wh+a-v0)*Math.exp(r1*t)+(wh-a+v0)*Math.exp(r2*t));}' +
        'function solveSettlingTime(k,c,m,v){var sm=(typeof m!=="undefined"&&m!==null&&isFinite(m))?Math.max(0.001,Number(m)):1,sk=(typeof k!=="undefined"&&k!==null&&isFinite(k))?Math.max(0.01,Number(k)):180,sc=(typeof c!=="undefined"&&c!==null&&isFinite(c))?Math.max(0,Number(c)):18,v0=(typeof v!=="undefined"&&v!==null&&isFinite(v))?Number(v):0;if(sc<=1e-7)return Infinity;var L=6.907755278982137,w0=Math.sqrt(sk/sm),a=sc/(2*sm),zeta=a/w0;if(Math.abs(zeta-1)<1e-3){var A=Math.abs(w0-v0),ts=(L+Math.log(1+Math.max(1,(A/w0)*L)))/w0;for(var it=0;it<4;it++){var ewt=Math.exp(-w0*ts),fv=(1+A*ts)*ewt-0.001,df=(A-w0*(1+A*ts))*ewt;if(Math.abs(df)<1e-12)break;ts=Math.max(0.001,ts-fv/df);}return ts;}if(zeta<1){var wd=w0*Math.sqrt(1-zeta*zeta),amp=Math.sqrt(1+((a-v0)/wd)*((a-v0)/wd));return (L+Math.log(Math.max(1,amp)))/a;}var wh=w0*Math.sqrt(zeta*zeta-1),r1=(w0*w0)/(a+wh),c1=Math.abs((wh+a-v0)/(2*wh));return (L+Math.log(Math.max(1,c1)))/r1;}';
}

/**
 * الحصول على TIMING_SYNC_CODE المضغوط
 */
function getTimingSyncCode() {
    return 'var inS=effect("Motion In Start")(1).value;' +
        'var inE=effect("Motion In End")(1).value;' +
        'var outS=effect("Motion Out Start")(1).value;' +
        'var outE=effect("Motion Out End")(1).value;' +
        'var explicitOutDisabled=(outS<=-2);' +
        'var hasOut=(!explicitOutDisabled&&outS>=0&&outE>=outS);' +
        'var syncMode=0;try{syncMode=Math.round(effect("Motion Sync Mode")(1).value);}catch(e){}' +
        'if(syncMode==1||syncMode==2){' +
        'var m=thisLayer.marker,hasInS=false,hasInE=false,hasOutSM=false,hasOutEM=false;' +
        'if(m&&m.numKeys>0){for(var i=1;i<=m.numKeys;i++){' +
        'var c=m.key(i).comment,mt=m.key(i).time-inPoint;' +
        'if(syncMode==2){' +
        'if(c=="M_IN_START"){inS=mt;hasInS=true;}' +
        'else if(c=="M_IN_END"){inE=mt;hasInE=true;}' +
        'else if(c=="M_OUT_START"){outS=mt;hasOutSM=true;}' +
        'else if(c=="M_OUT_END"){outE=mt;hasOutEM=true;}' +
        '}else{' +
        'if(c=="IN_START"){inS=mt;hasInS=true;}' +
        'else if(c=="IN_END"){inE=mt;hasInE=true;}' +
        'else if(c=="OUT_START"){outS=mt;hasOutSM=true;}' +
        'else if(c=="OUT_END"){outE=mt;hasOutEM=true;}' +
        '}}}' +
        'if(!hasInS&&!hasInE&&!hasOutSM&&!hasOutEM){inS=1e9;inE=1e9;outS=-1;outE=-1;hasOut=false;}' +
        'else{if(!hasInS&&!hasInE){inS=-1e9;inE=-1e9;}else if(hasInS&&!hasInE)inE=inS+2;else if(!hasInS&&hasInE)inS=inE-2;' +
        'if(explicitOutDisabled){outS=-1;outE=-1;hasOut=false;}' +
        'else if(hasOutSM&&hasOutEM){hasOut=(outE>=outS);}' +
        'else if(hasOutSM){outE=outS+2;hasOut=true;}' +
        'else{outS=-1;outE=-1;hasOut=false;}}}' +
        'var eT=1;try{eT=Math.round(effect("Motion Easing Type")(1).value);}catch(e){}' +
        'var t=time-inPoint;';
}

// ═══════════════════════════════════════════════════════════════════
// DEFAULT REGISTRY (FALLBACK)
// ═══════════════════════════════════════════════════════════════════

function _getDefaultRegistry() {
    return {
        version: "1.1.0",
        statistics: {
            totalControllers: 96,
            categories: {
                typewriter: 22,
                box: 35,
                motion: 39
            }
        },
        categories: {
            typewriter: { file: "typewriter.json", controllersCount: 22 },
            box: { file: "box.json", controllersCount: 35 },
            motion: { file: "motion.json", controllersCount: 39 }
        }
    };
}

// ═══════════════════════════════════════════════════════════════════
// CACHE MANAGEMENT
// ═══════════════════════════════════════════════════════════════════

/**
 * مسح الـ Cache
 */
function clearControllerCache() {
    _controllerRegistry = null;
    _controllerCache = {};
    _sharedExprCache = {};
    _motionExprCache = {};
    _builtMotionExprCache = {};
    _debugLog("[TEXTORO] Controller cache cleared");
}

/**
 * إعادة تحميل كل شيء
 */
function reloadControllerSystem() {
    clearControllerCache();
    loadControllerRegistry(true);
    _debugLog("[TEXTORO] Controller system reloaded");
}

_debugLog("[TEXTORO] ControllerManager module loaded!");

