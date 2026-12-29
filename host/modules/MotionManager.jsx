/**
 * TEXTORO Motion Manager Module
 * تحريك طبقات النص ككتلة كاملة
 * Version: 2.4.0 - Smart ControllerManager Integration
 * 
 * Dependencies: Config.jsx, Utilities.jsx, ControllerManager.jsx
 * 
 * Changes in v2.4.0:
 * - Smart integration with ControllerManager with automatic fallback
 * - If createControllersFromRegistry succeeds → uses JSON registry
 * - If it fails → falls back to direct controller creation
 * - Same pattern as TypewriterManager v1.4.0 and BoxManager v1.5.0
 * 
 * Changes in v2.3:
 * - Integrated with ControllerManager for centralized controller management
 * - Uses getEaseValCode() and getTimingSyncCode() from ControllerManager
 * - Backward compatible with existing layers
 */

// Module load flag for verification
var MOTIONMANAGER_MODULE_LOADED = true;

_debugLog("[TEXTORO] Loading MotionManager module...");

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});


// ═══════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════

var MOTION_EASING_TYPES = {
    LINEAR: 0,
    EASE_OUT: 1,
    EASE_IN: 2,
    EASE_IN_OUT: 3,
    BOUNCE: 4,
    ELASTIC: 5,
    SPRING: 6,
    ELASTIC_PHYSICS: 7
};

// ═══════════════════════════════════════════════════════════════════
// SHARED EXPRESSION CODE - Now uses ControllerManager
// ═══════════════════════════════════════════════════════════════════

/**
 * دالة Easing المشتركة ومحرك الفيزياء التحليلي
 * الآن تستخدم ControllerManager.getEaseValCode() إذا كان متاحاً
 */
var EASE_VAL_CODE = (typeof getEaseValCode === "function") ? getEaseValCode() :
    'function easeVal(p,eT){' +
        'if(eT==0)return p;' +
        'if(eT==1)return 1-Math.pow(1-p,2);' +
        'if(eT==2)return Math.pow(p,2);' +
        'if(eT==3)return p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2;' +
        'if(eT==4){var n=7.5625,d=2.75;if(p<1/d)return n*p*p;if(p<2/d)return n*(p-=1.5/d)*p+0.75;if(p<2.5/d)return n*(p-=2.25/d)*p+0.9375;return n*(p-=2.625/d)*p+0.984375;}' +
        'if(eT==5)return p<=0?0:p>=1?1:Math.pow(2,-10*p)*Math.sin((p*10-0.75)*2.094)+1;' +
        'if(eT==6)return p<=0?0:p>=1?1:1-Math.exp(-6.91*p)*(Math.cos(9.213*p)+0.75*Math.sin(9.213*p));' +
        'if(eT==7)return p<=0?0:p>=1?1:1-Math.exp(-4.5*p)*(Math.cos(14.5*p)+0.4*Math.sin(14.5*p));' +
        'return p;}' +
        'function applyEaseStrength(rp,eT,eS){var p=rp<=0?0:(rp>=1?1:rp),s=(typeof eS==="number"&&isFinite(eS))?eS:1;if(s<=0||eT==0)return p;if(eT==1)return 1-Math.pow(1-p,1+s);if(eT==2)return Math.pow(p,1+s);if(eT==3)return p<0.5?Math.pow(2*p,1+s)/2:1-Math.pow(2-2*p,1+s)/2;var ez=easeVal(p,eT),ef=(eT==4)?Math.max(0,Math.min(1,s)):Math.max(0,Math.min(2,s));return p+(ez-p)*ef;}' +
        'function solveSpringFirstCross(k,c,m,v){var sm=(typeof m!=="undefined"&&m!==null&&isFinite(m))?Math.max(0.001,Number(m)):1,sk=(typeof k!=="undefined"&&k!==null&&isFinite(k))?Math.max(0.01,Number(k)):180,sc=(typeof c!=="undefined"&&c!==null&&isFinite(c))?Math.max(0,Number(c)):18,v0=(typeof v!=="undefined"&&v!==null&&isFinite(v))?Number(v):0;var w0=Math.sqrt(sk/sm),a=sc/(2*sm),zeta=a/w0;if(zeta<1-1e-10){var wd=w0*Math.sqrt(1-zeta*zeta);return Math.atan2(wd,v0-a)/wd;}if(Math.abs(zeta-1)<=1e-10)return(v0>w0)?(1/(v0-w0)):Infinity;var wh=w0*Math.sqrt(zeta*zeta-1);if(v0>a+wh){var rt=(v0-a+wh)/(v0-a-wh);return(rt>1)?(Math.log(rt)/(2*wh)):Infinity;}return Infinity;}' +
        'function solveSpring(t,k,c,m,v){if(typeof t!=="number"||!isFinite(t)||t<=0)return 0;var sm=(typeof m!=="undefined"&&m!==null&&isFinite(m))?Math.max(0.001,Number(m)):1,sk=(typeof k!=="undefined"&&k!==null&&isFinite(k))?Math.max(0.01,Number(k)):180,sc=(typeof c!=="undefined"&&c!==null&&isFinite(c))?Math.max(0,Number(c)):18,v0=(typeof v!=="undefined"&&v!==null&&isFinite(v))?Number(v):0;var w0=Math.sqrt(sk/sm),a=sc/(2*sm),zeta=a/w0;if(Math.abs(zeta-1)<1e-10)return 1-Math.exp(-w0*t)*(1+(w0-v0)*t);if(zeta<1){var wd=w0*Math.sqrt(1-zeta*zeta),wdt=wd*t,sinc=(wdt<1e-2)?(t*(1-(wdt*wdt)/6+(wdt*wdt*wdt*wdt)/120)):(Math.sin(wdt)/wd);return 1-Math.exp(-a*t)*(Math.cos(wdt)+(a-v0)*sinc);}var wh=w0*Math.sqrt(zeta*zeta-1),wht=wh*t;if(wht<1e-2){var wht2=wht*wht;return 1-Math.exp(-a*t)*(1+wht2/2+(wht2*wht2)/24+(a-v0)*t*(1+wht2/6+(wht2*wht2)/120));}var r1=-(w0*w0)/(a+wh),r2=-(a+wh);return 1-(1/(2*wh))*((wh+a-v0)*Math.exp(r1*t)+(wh-a+v0)*Math.exp(r2*t));}' +
        'function solveSettlingTime(k,c,m,v){var sm=(typeof m!=="undefined"&&m!==null&&isFinite(m))?Math.max(0.001,Number(m)):1,sk=(typeof k!=="undefined"&&k!==null&&isFinite(k))?Math.max(0.01,Number(k)):180,sc=(typeof c!=="undefined"&&c!==null&&isFinite(c))?Math.max(0,Number(c)):18,v0=(typeof v!=="undefined"&&v!==null&&isFinite(v))?Number(v):0;if(sc<=1e-7)return Infinity;var L=6.907755278982137,w0=Math.sqrt(sk/sm),a=sc/(2*sm),zeta=a/w0;if(Math.abs(zeta-1)<1e-3){var A=Math.abs(w0-v0),ts=(L+Math.log(1+Math.max(1,(A/w0)*L)))/w0;for(var it=0;it<4;it++){var ewt=Math.exp(-w0*ts),fv=(1+A*ts)*ewt-0.001,df=(A-w0*(1+A*ts))*ewt;if(Math.abs(df)<1e-12)break;ts=Math.max(0.001,ts-fv/df);}return ts;}if(zeta<1){var wd=w0*Math.sqrt(1-zeta*zeta),amp=Math.sqrt(1+((a-v0)/wd)*((a-v0)/wd));return (L+Math.log(Math.max(1,amp)))/a;}var wh=w0*Math.sqrt(zeta*zeta-1),r1=(w0*w0)/(a+wh),c1=Math.abs((wh+a-v0)/(2*wh));return (L+Math.log(Math.max(1,c1)))/r1;}';

/**
 * كود قراءة التوقيت والـ Sync - مشترك بين كل الـ Expressions
 * الآن تستخدم ControllerManager.getTimingSyncCode() إذا كان متاحاً
 */
var TIMING_SYNC_CODE = (typeof getTimingSyncCode === "function") ? getTimingSyncCode() :
    'var inS=effect("Motion In Start")(1).value;' +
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
            '}' +
        '}}' +
        'if(!hasInS&&!hasInE&&!hasOutSM&&!hasOutEM){inS=1e9;inE=1e9;outS=-1;outE=-1;hasOut=false;}' +
        'else{if(!hasInS&&!hasInE){inS=-1e9;inE=-1e9;}else if(hasInS&&!hasInE)inE=inS+2;else if(!hasInS&&hasInE)inS=inE-2;' +
        'if(explicitOutDisabled){outS=-1;outE=-1;hasOut=false;}' +
        'else if(hasOutSM&&hasOutEM){hasOut=(outE>=outS);}' +
        'else if(hasOutSM){outE=outS+2;hasOut=true;}' +
        'else{outS=-1;outE=-1;hasOut=false;}}' +
    '}' +
    'var eT=1;try{eT=Math.round(effect("Motion Easing Type")(1).value);}catch(e){}' +
    'var t=time-inPoint;';

// Legacy presets for backward compatibility
var MOTION_PRESETS = [
    { name: "Fade In", duration: 1.0, position: { enabled: false }, scale: { enabled: false }, rotation: { enabled: false }, opacity: { enabled: true, from: 0, to: 100 }, easing: { type: 1, strength: 100 } },
    { name: "Slide Up", duration: 1.0, position: { enabled: true, fromX: 0, fromY: 50, toX: 0, toY: 0 }, scale: { enabled: false }, rotation: { enabled: false }, opacity: { enabled: true, from: 0, to: 100 }, easing: { type: 1, strength: 100 } },
    { name: "Slide Down", duration: 1.0, position: { enabled: true, fromX: 0, fromY: -50, toX: 0, toY: 0 }, scale: { enabled: false }, rotation: { enabled: false }, opacity: { enabled: true, from: 0, to: 100 }, easing: { type: 1, strength: 100 } },
    { name: "Slide Left", duration: 1.0, position: { enabled: true, fromX: 100, fromY: 0, toX: 0, toY: 0 }, scale: { enabled: false }, rotation: { enabled: false }, opacity: { enabled: true, from: 0, to: 100 }, easing: { type: 1, strength: 100 } },
    { name: "Slide Right", duration: 1.0, position: { enabled: true, fromX: -100, fromY: 0, toX: 0, toY: 0 }, scale: { enabled: false }, rotation: { enabled: false }, opacity: { enabled: true, from: 0, to: 100 }, easing: { type: 1, strength: 100 } },
    { name: "Pop", duration: 1.2, position: { enabled: false }, scale: { enabled: true, from: 0, to: 100 }, rotation: { enabled: false }, opacity: { enabled: true, from: 0, to: 100 }, easing: { type: 4, strength: 120 } },
    { name: "Zoom In", duration: 1.0, position: { enabled: false }, scale: { enabled: true, from: 50, to: 100 }, rotation: { enabled: false }, opacity: { enabled: true, from: 0, to: 100 }, easing: { type: 1, strength: 100 } },
    { name: "Spin In", duration: 1.5, position: { enabled: false }, scale: { enabled: true, from: 0, to: 100 }, rotation: { enabled: true, from: 360, to: 0 }, opacity: { enabled: true, from: 0, to: 100 }, easing: { type: 1, strength: 100 } },
    { name: "Drop", duration: 1.5, position: { enabled: true, fromX: 0, fromY: -100, toX: 0, toY: 0 }, scale: { enabled: false }, rotation: { enabled: false }, opacity: { enabled: false }, easing: { type: 4, strength: 150 } },
    { name: "Bounce In", duration: 1.8, position: { enabled: false }, scale: { enabled: true, from: 0, to: 100 }, rotation: { enabled: false }, opacity: { enabled: true, from: 0, to: 100 }, easing: { type: 5, strength: 120 } }
];

// ═══════════════════════════════════════════════════════════════════
// MOTION DETECTION
// ═══════════════════════════════════════════════════════════════════

function hasMotion(layer) {
    if (!layer) return false;
    var fx = layer.property("ADBE Effect Parade");
    if (!fx) return false;
    for (var i = 1; i <= fx.numProperties; i++) {
        if (fx.property(i).name === "Motion In Start") {
            return true;
        }
    }
    return false;
}

// ═══════════════════════════════════════════════════════════════════
// OPTIONS TO CONTROLLER NAMES MAPPING
// ═══════════════════════════════════════════════════════════════════

/**
 * تحويل opts من الـ UI إلى أسماء Controllers في JSON
 * @param {Object} opts - الخيارات من الـ UI
 * @returns {Object} - القيم بأسماء Controllers
 */
function _mapOptsToControllerNames(opts) {
    return {
        // Timing
        "Motion In Start": _toFiniteNumber(opts.inStart, 0),
        "Motion In End": _toFiniteNumber(opts.inEnd, 0.8),
        "Motion Out Start": _toFiniteNumber(opts.outStart, -1),
        "Motion Out End": _toFiniteNumber(opts.outEnd, -1),
        "Motion Sync Mode": _toFiniteNumber(opts.syncMode, 0),
        
        // Position IN
        "Animate Position": opts.animatePosition || false,
        "Pos From X": _toFiniteNumber(opts.posFromX, 0),
        "Pos From Y": _toFiniteNumber(opts.posFromY, 0),
        "Pos To X": _toFiniteNumber(opts.posToX, 0),
        "Pos To Y": _toFiniteNumber(opts.posToY, 0),
        
        // Position OUT
        "Pos Link Mode": _toFiniteNumber(opts.posLinkMode, 0),
        "Pos Out From X": _toFiniteNumber(opts.posOutFromX, 0),
        "Pos Out From Y": _toFiniteNumber(opts.posOutFromY, 0),
        "Pos Out To X": _toFiniteNumber(opts.posOutToX, 0),
        "Pos Out To Y": _toFiniteNumber(opts.posOutToY, 0),
        
        // Scale IN
        "Animate Scale": opts.animateScale || false,
        "Scale From": _toFiniteNumber(opts.scaleFrom, 100),
        "Scale To": _toFiniteNumber(opts.scaleTo, 100),
        
        // Scale OUT
        "Scale Link Mode": _toFiniteNumber(opts.scaleLinkMode, 0),
        "Scale Out From": _toFiniteNumber(opts.scaleOutFrom, 100),
        "Scale Out To": _toFiniteNumber(opts.scaleOutTo, 100),
        
        // Rotation IN
        "Animate Rotation": opts.animateRotation || false,
        "Rot From": _toFiniteNumber(opts.rotFrom, 0),
        "Rot To": _toFiniteNumber(opts.rotTo, 0),
        
        // Rotation OUT
        "Rot Link Mode": _toFiniteNumber(opts.rotLinkMode, 0),
        "Rot Out From": _toFiniteNumber(opts.rotOutFrom, 0),
        "Rot Out To": _toFiniteNumber(opts.rotOutTo, 0),
        
        // Opacity IN
        "Animate Opacity": opts.animateOpacity || false,
        "Opacity From": _toFiniteNumber(opts.opacityFrom, 0),
        "Opacity To": _toFiniteNumber(opts.opacityTo, 100),
        
        // Opacity OUT
        "Opacity Link Mode": _toFiniteNumber(opts.opacityLinkMode, 0),
        "Opacity Out From": _toFiniteNumber(opts.opacityOutFrom, 100),
        "Opacity Out To": _toFiniteNumber(opts.opacityOutTo, 0),
        
        // Easing
        "Motion Easing Type": _toFiniteNumber(opts.easingType, 1),
        "Motion Easing Strength": _toFiniteNumber(opts.easingStrength, 100),
        
        // Physics Dynamics
        "Spring Stiffness": _toFiniteNumber(opts.springStiffness, 180),
        "Spring Damping": _toFiniteNumber(opts.springDamping, 18),
        "Spring Mass": _toFiniteNumber(opts.springMass, 1.0),
        "Spring Velocity Boost": _toFiniteNumber(opts.springVelocityBoost, 0)
    };
}

function _toFiniteNumber(value, fallback) {
    if (value === null || value === undefined || value === "") return fallback;
    var n = parseFloat(value);
    return (isNaN(n) || !isFinite(n)) ? fallback : n;
}

// ═══════════════════════════════════════════════════════════════════
// APPLY MOTION
// ═══════════════════════════════════════════════════════════════════

function applyMotion(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layer = getSelectedTextLayer(comp);
        if (!layer) return error("Select a text layer");
        if (layer.locked) return error("Selected text layer is locked");
        
        app.beginUndoGroup("TEXTORO - Motion");
        undoStarted = true;
        
        // إزالة Motion القديم إن وجد
        _removeMotion(layer);
        
        // تطبيق Motion الجديد
        _applyMotion(layer, opts);

        // عند اختيار Dedicated Motion Markers (syncMode === 2)، إنشاء/تحديث علامات M_* ومزامنة السلايدرات مع الأزمنة الموضوعة
        if (parseInt(opts.syncMode, 10) === 2) {
            var mInitMode = (opts.outEnable === false || opts.outStart === undefined || opts.outStart === null || opts.outStart < 0) ? 'in' : 'both';
            var placedM = _ensureLayerMarkers(layer, mInitMode, opts, "M_");
            if (placedM) _syncMotionSlidersToMarkers(layer, placedM);
        }
        
        // تحديث اسم الطبقة
        _updateMotionFlag(layer, true);
        
        app.endUndoGroup();
        undoStarted = false;
        return success("Motion applied successfully!");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

function _applyMotion(layer, opts) {
    var fx = layer.property("ADBE Effect Parade");
    var transform = layer.property("ADBE Transform Group");
    
    _debugLog("[TEXTORO] Creating motion controllers...");
    
    // ═══════════════════════════════════════════════════════════════
    // تحضير القيم للـ Controllers
    // ═══════════════════════════════════════════════════════════════
    var controllerValues = _mapOptsToControllerNames(opts);
    
    // ═══════════════════════════════════════════════════════════════
    // محاولة استخدام ControllerManager مع Fallback ذكي
    // ═══════════════════════════════════════════════════════════════
    var useControllerManager = false;
    if (typeof createControllersFromRegistry === "function") {
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Attempting ControllerManager for motion...");
        useControllerManager = createControllersFromRegistry(layer, "motion", controllerValues);
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] ControllerManager result: " + useControllerManager);
    }
    
    // Fallback إذا فشل ControllerManager
    if (!useControllerManager) {
        _debugLog("[TEXTORO] Using direct controller creation for motion (fallback)");
        
        // Timing
        addSlider(fx, "Motion In Start", controllerValues["Motion In Start"]);
        addSlider(fx, "Motion In End", controllerValues["Motion In End"]);
        addSlider(fx, "Motion Out Start", controllerValues["Motion Out Start"]);
        addSlider(fx, "Motion Out End", controllerValues["Motion Out End"]);
        addSlider(fx, "Motion Sync Mode", controllerValues["Motion Sync Mode"]);
        
        // Position IN
        addCheckbox(fx, "Animate Position", controllerValues["Animate Position"]);
        addSlider(fx, "Pos From X", controllerValues["Pos From X"]);
        addSlider(fx, "Pos From Y", controllerValues["Pos From Y"]);
        addSlider(fx, "Pos To X", controllerValues["Pos To X"]);
        addSlider(fx, "Pos To Y", controllerValues["Pos To Y"]);
        
        // Position OUT
        addSlider(fx, "Pos Link Mode", controllerValues["Pos Link Mode"]);
        addSlider(fx, "Pos Out From X", controllerValues["Pos Out From X"]);
        addSlider(fx, "Pos Out From Y", controllerValues["Pos Out From Y"]);
        addSlider(fx, "Pos Out To X", controllerValues["Pos Out To X"]);
        addSlider(fx, "Pos Out To Y", controllerValues["Pos Out To Y"]);
        
        // Scale IN
        addCheckbox(fx, "Animate Scale", controllerValues["Animate Scale"]);
        addSlider(fx, "Scale From", controllerValues["Scale From"]);
        addSlider(fx, "Scale To", controllerValues["Scale To"]);
        
        // Scale OUT
        addSlider(fx, "Scale Link Mode", controllerValues["Scale Link Mode"]);
        addSlider(fx, "Scale Out From", controllerValues["Scale Out From"]);
        addSlider(fx, "Scale Out To", controllerValues["Scale Out To"]);
        
        // Rotation IN
        addCheckbox(fx, "Animate Rotation", controllerValues["Animate Rotation"]);
        addSlider(fx, "Rot From", controllerValues["Rot From"]);
        addSlider(fx, "Rot To", controllerValues["Rot To"]);
        
        // Rotation OUT
        addSlider(fx, "Rot Link Mode", controllerValues["Rot Link Mode"]);
        addSlider(fx, "Rot Out From", controllerValues["Rot Out From"]);
        addSlider(fx, "Rot Out To", controllerValues["Rot Out To"]);
        
        // Opacity IN
        addCheckbox(fx, "Animate Opacity", controllerValues["Animate Opacity"]);
        addSlider(fx, "Opacity From", controllerValues["Opacity From"]);
        addSlider(fx, "Opacity To", controllerValues["Opacity To"]);
        
        // Opacity OUT
        addSlider(fx, "Opacity Link Mode", controllerValues["Opacity Link Mode"]);
        addSlider(fx, "Opacity Out From", controllerValues["Opacity Out From"]);
        addSlider(fx, "Opacity Out To", controllerValues["Opacity Out To"]);
        
        // Easing
        addSlider(fx, "Motion Easing Type", controllerValues["Motion Easing Type"]);
        addSlider(fx, "Motion Easing Strength", controllerValues["Motion Easing Strength"]);

        // Physics Dynamics (always created to match Registry path 1:1)
        addSlider(fx, "Spring Stiffness", controllerValues["Spring Stiffness"]);
        addSlider(fx, "Spring Damping", controllerValues["Spring Damping"]);
        addSlider(fx, "Spring Mass", controllerValues["Spring Mass"]);
        addSlider(fx, "Spring Velocity Boost", controllerValues["Spring Velocity Boost"]);
    }
    
    _debugLog("[TEXTORO] Motion controllers created successfully");
    
    // Apply Expressions with OUT support (preferring modular expression files via ControllerManager)
    function _resolveMotionExpr(exprName, fallbackFn) {
        if (typeof buildMotionExpression === "function") {
            try {
                var built = buildMotionExpression(exprName, ["easing", "timing"]);
                if (built && built.length > 50) return built;
            } catch (_eBuildM) {
                _debugLog("[TEXTORO] buildMotionExpression fallback for " + exprName + ": " + _eBuildM.toString());
            }
        }
        return fallbackFn();
    }

    var posProp = transform.property("ADBE Position");
    var scaleProp = transform.property("ADBE Scale");
    var rotProp = transform.property("ADBE Rotate Z");
    var opProp = transform.property("ADBE Opacity");
    var animPos = !!controllerValues["Animate Position"];
    var animScale = !!controllerValues["Animate Scale"];
    var animRot = !!controllerValues["Animate Rotation"];
    var animOp = !!controllerValues["Animate Opacity"];
    var hasTxPos = false, hasTxScale = false, hasTxRot = false, hasTxOp = false;
    try { hasTxPos = !!(posProp && posProp.expression && posProp.expression.indexOf("Animate Position") !== -1); } catch(_eP0) {}
    try { hasTxScale = !!(scaleProp && scaleProp.expression && scaleProp.expression.indexOf("Animate Scale") !== -1); } catch(_eS0) {}
    try { hasTxRot = !!(rotProp && rotProp.expression && rotProp.expression.indexOf("Animate Rotation") !== -1); } catch(_eR0) {}
    try { hasTxOp = !!(opProp && opProp.expression && opProp.expression.indexOf("Animate Opacity") !== -1); } catch(_eO0) {}

    // الحفاظ على dimensionsSeparated (ربط 1D على X/Y عند الفصل دون تدمير فصل الأبعاد أو Z) وتعابير المستخدم
    var _buildSepAxisExpr = function(axisVar) {
        var basePosExpr = _resolveMotionExpr("position", _getMotionPositionExprV2);
        return basePosExpr.replace(/value\.length\s*>\s*2\s*\?\s*\[value\[0\]\s*\+\s*oX,\s*value\[1\]\s*\+\s*oY,\s*value\[2\]\]\s*:\s*value\s*\+\s*\[oX,\s*oY\]\s*;/, 'value + ' + axisVar + ';');
    };
    if (posProp && posProp.dimensionsSeparated) {
        var posXProp = null, posYProp = null;
        try { posXProp = transform.property("ADBE Position_0"); } catch(_ePX) {}
        try { posYProp = transform.property("ADBE Position_1"); } catch(_ePY) {}
        var hasTxPX = false, hasTxPY = false;
        try { hasTxPX = !!(posXProp && posXProp.expression && posXProp.expression.indexOf("Animate Position") !== -1); } catch(_ePX0) {}
        try { hasTxPY = !!(posYProp && posYProp.expression && posYProp.expression.indexOf("Animate Position") !== -1); } catch(_ePY0) {}
        if (posXProp && (animPos || hasTxPX || !posXProp.expression)) {
            posXProp.expression = _buildSepAxisExpr("oX");
        }
        if (posYProp && (animPos || hasTxPY || !posYProp.expression)) {
            posYProp.expression = _buildSepAxisExpr("oY");
        }
    } else if (posProp && (animPos || hasTxPos || !posProp.expression)) {
        posProp.expression = _resolveMotionExpr("position", _getMotionPositionExprV2);
    }
    if (animScale || hasTxScale || !scaleProp.expression) {
        scaleProp.expression = _resolveMotionExpr("scale", _getMotionScaleExprV2);
    }
    if (animRot || hasTxRot || !rotProp.expression) {
        rotProp.expression = _resolveMotionExpr("rotation", _getMotionRotationExprV2);
    }
    if (animOp || hasTxOp || !opProp.expression) {
        opProp.expression = _resolveMotionExpr("opacity", _getMotionOpacityExprV2);
    }
}

function _syncMotionSlidersToMarkers(layer, placedTm) {
    if (!layer || !placedTm) return;
    try {
        var fxM = layer.property("ADBE Effect Parade");
        if (!fxM || typeof findEffectControl !== "function") return;
        var setS = function(name, val) {
            if (val === null || val === undefined || isNaN(val)) return;
            var ctl = findEffectControl(fxM, name);
            if (ctl && ctl.property(1) && ctl.property(1).numKeys === 0) ctl.property(1).setValue(val);
        };
        setS("Motion In Start", placedTm.inStart);
        setS("Motion In End", placedTm.inEnd);
        if (placedTm.outStart !== null && placedTm.outStart !== undefined) setS("Motion Out Start", placedTm.outStart);
        if (placedTm.outEnd !== null && placedTm.outEnd !== undefined) setS("Motion Out End", placedTm.outEnd);
    } catch(_eSm) {}
}

// ═══════════════════════════════════════════════════════════════════
// REMOVE MOTION
// ═══════════════════════════════════════════════════════════════════

function removeMotion() {
    var undoStarted = false;
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layers = (typeof getSelectedTextLayers === "function") ? getSelectedTextLayers(comp) : [];
        if (layers.length === 0) {
            var single = getSelectedTextLayer(comp);
            if (single) layers = [single];
        }
        if (layers.length === 0) return error("Select a text layer");
        
        app.beginUndoGroup("TEXTORO - Remove Motion");
        undoStarted = true;
        
        var removedCount = 0;
        var skippedLocked = 0;
        for (var i = 0; i < layers.length; i++) {
            if (!layers[i]) continue;
            if (layers[i].locked) { skippedLocked++; continue; }
            _removeMotion(layers[i]);
            _updateMotionFlag(layers[i], false);
            removedCount++;
        }
        
        app.endUndoGroup();
        undoStarted = false;
        if (removedCount === 0 && skippedLocked > 0) return error("Selected text layer(s) are locked");
        var msg = (removedCount > 1) ? ("Motion removed from " + removedCount + " layers!") : "Motion removed successfully!";
        return success(msg, { count: removedCount, skippedLocked: skippedLocked });
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

function _removeMotion(layer) {
    var fx = layer.property("ADBE Effect Parade");
    var transform = layer.property("ADBE Transform Group");
    
    // ═══════════════════════════════════════════════════════════════
    // إزالة Controllers - استخدام ControllerManager مع Fallback
    // ═══════════════════════════════════════════════════════════════
    var removed = false;
    if (typeof removeControllersFromRegistry === "function") {
        if (CONFIG && CONFIG.DEBUG) $.writeln("[TEXTORO] Attempting ControllerManager to remove motion controllers...");
        removed = removeControllersFromRegistry(layer, "motion");
    }
    
    // Fallback: إزالة مباشرة
    if (!removed) {
        _debugLog("[TEXTORO] Using direct controller removal for motion (fallback)");
        var motionControls = [
            "Motion In Start", "Motion In End", "Motion Out Start", "Motion Out End",
            "Motion Sync Mode",
            "Animate Position", "Pos From X", "Pos From Y", "Pos To X", "Pos To Y",
            "Pos Link Mode", "Pos Out From X", "Pos Out From Y", "Pos Out To X", "Pos Out To Y",
            "Animate Scale", "Scale From", "Scale To",
            "Scale Link Mode", "Scale Out From", "Scale Out To",
            "Animate Rotation", "Rot From", "Rot To",
            "Rot Link Mode", "Rot Out From", "Rot Out To",
            "Animate Opacity", "Opacity From", "Opacity To",
            "Opacity Link Mode", "Opacity Out From", "Opacity Out To",
            "Motion Easing Type", "Motion Easing Strength",
            "Spring Stiffness", "Spring Damping", "Spring Mass", "Spring Velocity Boost"
        ];
        
        for (var i = fx.numProperties; i >= 1; i--) {
            var prop = fx.property(i);
            for (var j = 0; j < motionControls.length; j++) {
                if (prop.name === motionControls[j]) {
                    prop.remove();
                    break;
                }
            }
        }
    }

    // إزالة أي Proxy Dropdown متبقٍ من تصدير MOGRT قديم
    try { removeEffectControls(fx, ["Motion Easing Menu"]); } catch(_eRMM) {}
    
    // إزالة Expressions الخاصة بـ TEXTORO فقط دون مساس بتعبيرات المستخدم (مثل wiggle أو loopOut)
    var _clearIfTxMotion = function(prop, token) {
        try {
            if (!prop) return;
            if (prop.dimensionsSeparated) return;
            var curE = String(prop.expression || "");
            if (curE && (curE.indexOf(token) !== -1 || curE.indexOf("Motion In Start") !== -1 || curE.indexOf("Motion Sync Mode") !== -1)) {
                prop.expression = "";
            }
        } catch(e) { _debugLog("[TEXTORO] Warning: Could not clear Motion expression (" + token + ")"); }
    };
    var rmPosProp = transform.property("ADBE Position");
    if (rmPosProp && rmPosProp.dimensionsSeparated) {
        _clearIfTxMotion(transform.property("ADBE Position_0"), "Animate Position");
        _clearIfTxMotion(transform.property("ADBE Position_1"), "Animate Position");
    } else {
        _clearIfTxMotion(rmPosProp, "Animate Position");
    }
    _clearIfTxMotion(transform.property("ADBE Scale"), "Animate Scale");
    _clearIfTxMotion(transform.property("ADBE Rotate Z"), "Animate Rotation");
    _clearIfTxMotion(transform.property("ADBE Opacity"), "Animate Opacity");
    // إزالة علامات M_* الخاصة بـ Motion فقط دون المساس بعلامات IN/OUT/BLINK للنص
    if (typeof txRemoveMarkersSafe === "function") {
        txRemoveMarkersSafe(layer, "motion");
    }
}

// ═══════════════════════════════════════════════════════════════════
// LAYER FLAG
// ═══════════════════════════════════════════════════════════════════

function _updateMotionFlag(layer, addFlag) {
    if (!layer) return;
    if (addFlag) {
        if (typeof updateLayerFlags === "function") {
            updateLayerFlags(layer, false, false, true);
        }
    } else {
        if (typeof removeLayerFlag === "function") {
            removeLayerFlag(layer, "M");
        }
    }
}

// ═══════════════════════════════════════════════════════════════════
// EXPRESSIONS V2 - WITH INDEPENDENT OUT VALUES
// Using shared EASE_VAL_CODE and TIMING_SYNC_CODE constants
// ═══════════════════════════════════════════════════════════════════

function _getMotionPositionExprV2() {
    return EASE_VAL_CODE +
        'var anim=0;try{anim=effect("Animate Position")(1).value;}catch(e){}' +
        'if(anim==0){value;}else{' +
        TIMING_SYNC_CODE +
        'var fX=effect("Pos From X")(1).value,fY=effect("Pos From Y")(1).value,tX=effect("Pos To X")(1).value,tY=effect("Pos To Y")(1).value;' +
        'var linkMode=0;try{linkMode=Math.round(effect("Pos Link Mode")(1).value);}catch(e){}' +
        'var outFX=tX,outFY=tY,outTX=fX,outTY=fY;' +
        'if(linkMode==2){outTX=2*tX-fX;outTY=2*tY-fY;}' +
        'else if(linkMode!=0){try{outFX=effect("Pos Out From X")(1).value;}catch(e){}try{outFY=effect("Pos Out From Y")(1).value;}catch(e){}try{outTX=effect("Pos Out To X")(1).value;}catch(e){}try{outTY=effect("Pos Out To Y")(1).value;}catch(e){}}' +
        'var isCont=(linkMode==0||linkMode==2||(Math.abs(outFX-tX)<1e-3&&Math.abs(outFY-tY)<1e-3));' +
        'var oX=tX,oY=tY,isPhys=(eT==6||eT==7);' +
        'if(isPhys){' +
            'var k=180,c=18,m=1.0,v0=0,str=1;' +
            'try{k=effect("Spring Stiffness")(1).value;}catch(e){}' +
            'try{c=effect("Spring Damping")(1).value;}catch(e){}' +
            'try{m=effect("Spring Mass")(1).value;}catch(e){}' +
            'try{v0=effect("Spring Velocity Boost")(1).value/100;}catch(e){}' +
            'if(eT==7){k*=1.5;c*=0.6;}' +
            'try{str=effect("Motion Easing Strength")(1).value/100;if(str>0&&str!=1){k*=str*str;c*=str;v0*=str;}}catch(e){}' +
            'if(str<=0){' +
                'if(t<inS){oX=fX;oY=fY;}' +
                'else if(hasOut&&t>=outS&&t<=outE){var dOutL=outE-outS,pOutL=(dOutL<=0)?1:Math.max(0,Math.min(1,(t-outS)/dOutL)),lFX=outFX,lFY=outFY;if(isCont&&outS>=inS&&outS<inE&&(inE-inS)>0){var pLH=Math.max(0,Math.min(1,(outS-inS)/(inE-inS)));lFX=fX+(tX-fX)*pLH;lFY=fY+(tY-fY)*pLH;}oX=lFX+(outTX-lFX)*pOutL;oY=lFY+(outTY-lFY)*pOutL;}' +
                'else if(hasOut&&t>outE){oX=outTX;oY=outTY;}' +
                'else if(t<=inE){var dInL=inE-inS,pInL=(dInL<=0)?1:Math.max(0,Math.min(1,(t-inS)/dInL));oX=fX+(tX-fX)*pInL;oY=fY+(tY-fY)*pInL;}' +
            '}else{' +
                'var tSettle=solveSettlingTime(k,c,m,v0);' +
                'if(t<inS){oX=fX;oY=fY;}' +
                'else if(hasOut&&t>=outS){var sOutFX=outFX,sOutFY=outFY;if(isCont&&outS>=inS&&(outS-inS)<tSettle){var pH=solveSpring(outS-inS,k,c,m,v0);sOutFX=fX+(tX-fX)*pH;sOutFY=fY+(tY-fY)*pH;}var tauOut=t-outS;if(tauOut<tSettle){var pOut=solveSpring(tauOut,k,c,m,v0);oX=sOutFX+(outTX-sOutFX)*pOut;oY=sOutFY+(outTY-sOutFY)*pOut;}else{oX=outTX;oY=outTY;}}' +
                'else{var tauIn=t-inS;if(tauIn<tSettle){var pIn=solveSpring(tauIn,k,c,m,v0);oX=fX+(tX-fX)*pIn;oY=fY+(tY-fY)*pIn;}else{oX=tX;oY=tY;}}' +
            '}' +
        '}else{' +
            'var eStr=1;try{eStr=effect("Motion Easing Strength")(1).value/100;}catch(e){}' +
            'if(t<inS){oX=fX;oY=fY;}' +
            'else if(hasOut&&t>=outS&&t<=outE){var d=outE-outS;if(d<=0){oX=outTX;oY=outTY;}else{var eFX=outFX,eFY=outFY;if(isCont&&outS>=inS&&outS<inE&&(inE-inS)>0){var pEH=applyEaseStrength((outS-inS)/(inE-inS),eT,eStr);eFX=fX+(tX-fX)*pEH;eFY=fY+(tY-fY)*pEH;}var p=applyEaseStrength((t-outS)/d,eT,eStr);oX=eFX+(outTX-eFX)*p;oY=eFY+(outTY-eFY)*p;}}' +
            'else if(hasOut&&t>outE){oX=outTX;oY=outTY;}' +
            'else if(t<=inE){var d=inE-inS;if(d<=0){oX=tX;oY=tY;}else{var p=applyEaseStrength((t-inS)/d,eT,eStr);oX=fX+(tX-fX)*p;oY=fY+(tY-fY)*p;}}' +
        '}' +
        'value.length>2?[value[0]+oX,value[1]+oY,value[2]]:value+[oX,oY];}';
}

function _getMotionScaleExprV2() {
    return EASE_VAL_CODE +
        'var anim=0;try{anim=effect("Animate Scale")(1).value;}catch(e){}' +
        'if(anim==0){value;}else{' +
        TIMING_SYNC_CODE +
        'var sF=effect("Scale From")(1).value,sT=effect("Scale To")(1).value;' +
        'var linkMode=0;try{linkMode=Math.round(effect("Scale Link Mode")(1).value);}catch(e){}' +
        'var outF=sT,outT=sF;' +
        'if(linkMode==2){outT=Math.max(0,2*sT-sF);}' +
        'else if(linkMode!=0){try{outF=effect("Scale Out From")(1).value;}catch(e){}try{outT=effect("Scale Out To")(1).value;}catch(e){}}' +
        'var isCont=(linkMode==0||linkMode==2||Math.abs(outF-sT)<1e-3);' +
        'var sv=sT,isPhys=(eT==6||eT==7);' +
        'if(isPhys){' +
            'var k=180,c=18,m=1.0,v0=0,str=1;' +
            'try{k=effect("Spring Stiffness")(1).value;}catch(e){}' +
            'try{c=effect("Spring Damping")(1).value;}catch(e){}' +
            'try{m=effect("Spring Mass")(1).value;}catch(e){}' +
            'try{v0=effect("Spring Velocity Boost")(1).value/100;}catch(e){}' +
            'if(eT==7){k*=1.5;c*=0.6;}' +
            'try{str=effect("Motion Easing Strength")(1).value/100;if(str>0&&str!=1){k*=str*str;c*=str;v0*=str;}}catch(e){}' +
            'if(str<=0){' +
                'if(t<inS){sv=sF;}' +
                'else if(hasOut&&t>=outS&&t<=outE){var dOutL=outE-outS,pOutL=(dOutL<=0)?1:Math.max(0,Math.min(1,(t-outS)/dOutL)),lF=outF;if(isCont&&outS>=inS&&outS<inE&&(inE-inS)>0){lF=sF+(sT-sF)*Math.max(0,Math.min(1,(outS-inS)/(inE-inS)));}sv=lF+(outT-lF)*pOutL;}' +
                'else if(hasOut&&t>outE){sv=outT;}' +
                'else if(t<=inE){var dInL=inE-inS,pInL=(dInL<=0)?1:Math.max(0,Math.min(1,(t-inS)/dInL));sv=sF+(sT-sF)*pInL;}' +
            '}else{' +
                'var tSettle=solveSettlingTime(k,c,m,v0);' +
                'if(t<inS){sv=sF;}' +
                'else if(hasOut&&t>=outS){var sOutF=outF;if(isCont&&outS>=inS&&(outS-inS)<tSettle){sOutF=sF+(sT-sF)*solveSpring(outS-inS,k,c,m,v0);}var tauOut=t-outS;var zStop=(outT<=0&&sOutF>0&&c>1e-7)?solveSpringFirstCross(k,c,m,v0):Infinity;if(tauOut>=zStop){sv=outT;}else if(tauOut<tSettle){sv=sOutF+(outT-sOutF)*solveSpring(tauOut,k,c,m,v0);}else{sv=outT;}}' +
                'else{var tauIn=t-inS;if(tauIn<tSettle){sv=sF+(sT-sF)*solveSpring(tauIn,k,c,m,v0);}else{sv=sT;}}' +
            '}' +
        '}else{' +
            'var eStr=1;try{eStr=effect("Motion Easing Strength")(1).value/100;}catch(e){}' +
            'if(t<inS){sv=sF;}' +
            'else if(hasOut&&t>=outS&&t<=outE){var d=outE-outS;if(d<=0){sv=outT;}else{var eF=outF;if(isCont&&outS>=inS&&outS<inE&&(inE-inS)>0){eF=sF+(sT-sF)*applyEaseStrength((outS-inS)/(inE-inS),eT,eStr);}sv=eF+(outT-eF)*applyEaseStrength((t-outS)/d,eT,eStr);}}' +
            'else if(hasOut&&t>outE){sv=outT;}' +
            'else if(t<=inE){var d=inE-inS;if(d<=0){sv=sT;}else{sv=sF+(sT-sF)*applyEaseStrength((t-inS)/d,eT,eStr);}}' +
        '}' +
        'if((hasOut&&t>=outS)?(outF>=0&&outT>=0):(sF>=0&&sT>=0)){sv=Math.max(0,sv);}' +
        'value*(sv/100);}';
}

function _getMotionRotationExprV2() {
    return EASE_VAL_CODE +
        'var anim=0;try{anim=effect("Animate Rotation")(1).value;}catch(e){}' +
        'if(anim==0){value;}else{' +
        TIMING_SYNC_CODE +
        'var rF=effect("Rot From")(1).value,rT=effect("Rot To")(1).value;' +
        'var linkMode=0;try{linkMode=Math.round(effect("Rot Link Mode")(1).value);}catch(e){}' +
        'var outF=rT,outT=rF;' +
        'if(linkMode==2){outT=2*rT-rF;}' +
        'else if(linkMode!=0){try{outF=effect("Rot Out From")(1).value;}catch(e){}try{outT=effect("Rot Out To")(1).value;}catch(e){}}' +
        'var isCont=(linkMode==0||linkMode==2||Math.abs(outF-rT)<1e-3);' +
        'var rv=rT,isPhys=(eT==6||eT==7);' +
        'if(isPhys){' +
            'var k=180,c=18,m=1.0,v0=0,str=1;' +
            'try{k=effect("Spring Stiffness")(1).value;}catch(e){}' +
            'try{c=effect("Spring Damping")(1).value;}catch(e){}' +
            'try{m=effect("Spring Mass")(1).value;}catch(e){}' +
            'try{v0=effect("Spring Velocity Boost")(1).value/100;}catch(e){}' +
            'if(eT==7){k*=1.5;c*=0.6;}' +
            'try{str=effect("Motion Easing Strength")(1).value/100;if(str>0&&str!=1){k*=str*str;c*=str;v0*=str;}}catch(e){}' +
            'if(str<=0){' +
                'if(t<inS){rv=rF;}' +
                'else if(hasOut&&t>=outS&&t<=outE){var dOutL=outE-outS,pOutL=(dOutL<=0)?1:Math.max(0,Math.min(1,(t-outS)/dOutL)),lF=outF;if(isCont&&outS>=inS&&outS<inE&&(inE-inS)>0){lF=rF+(rT-rF)*Math.max(0,Math.min(1,(outS-inS)/(inE-inS)));}rv=lF+(outT-lF)*pOutL;}' +
                'else if(hasOut&&t>outE){rv=outT;}' +
                'else if(t<=inE){var dInL=inE-inS,pInL=(dInL<=0)?1:Math.max(0,Math.min(1,(t-inS)/dInL));rv=rF+(rT-rF)*pInL;}' +
            '}else{' +
                'var tSettle=solveSettlingTime(k,c,m,v0);' +
                'if(t<inS){rv=rF;}' +
                'else if(hasOut&&t>=outS){var sOutF=outF;if(isCont&&outS>=inS&&(outS-inS)<tSettle){sOutF=rF+(rT-rF)*solveSpring(outS-inS,k,c,m,v0);}var tauOut=t-outS;if(tauOut<tSettle){rv=sOutF+(outT-sOutF)*solveSpring(tauOut,k,c,m,v0);}else{rv=outT;}}' +
                'else{var tauIn=t-inS;if(tauIn<tSettle){rv=rF+(rT-rF)*solveSpring(tauIn,k,c,m,v0);}else{rv=rT;}}' +
            '}' +
        '}else{' +
            'var eStr=1;try{eStr=effect("Motion Easing Strength")(1).value/100;}catch(e){}' +
            'if(t<inS){rv=rF;}' +
            'else if(hasOut&&t>=outS&&t<=outE){var d=outE-outS;if(d<=0){rv=outT;}else{var eF=outF;if(isCont&&outS>=inS&&outS<inE&&(inE-inS)>0){eF=rF+(rT-rF)*applyEaseStrength((outS-inS)/(inE-inS),eT,eStr);}rv=eF+(outT-eF)*applyEaseStrength((t-outS)/d,eT,eStr);}}' +
            'else if(hasOut&&t>outE){rv=outT;}' +
            'else if(t<=inE){var d=inE-inS;if(d<=0){rv=rT;}else{rv=rF+(rT-rF)*applyEaseStrength((t-inS)/d,eT,eStr);}}' +
        '}' +
        'value+rv;}';
}

function _getMotionOpacityExprV2() {
    return EASE_VAL_CODE +
        'var anim=0;try{anim=effect("Animate Opacity")(1).value;}catch(e){}' +
        'if(anim==0){value;}else{' +
        TIMING_SYNC_CODE +
        'var oF=effect("Opacity From")(1).value,oT=effect("Opacity To")(1).value;' +
        'var linkMode=0;try{linkMode=Math.round(effect("Opacity Link Mode")(1).value);}catch(e){}' +
        'var outF=oT,outT=oF;' +
        'if(linkMode!=0&&linkMode!=2){try{outF=effect("Opacity Out From")(1).value;}catch(e){}try{outT=effect("Opacity Out To")(1).value;}catch(e){}}' +
        'var isCont=(linkMode==0||linkMode==2||Math.abs(outF-oT)<1e-3);' +
        'var ov=oT,isPhys=(eT==6||eT==7);' +
        'if(isPhys){' +
            'var k=180,c=18,m=1.0,v0=0,str=1;' +
            'try{k=effect("Spring Stiffness")(1).value;}catch(e){}' +
            'try{c=effect("Spring Damping")(1).value;}catch(e){}' +
            'try{m=effect("Spring Mass")(1).value;}catch(e){}' +
            'try{v0=effect("Spring Velocity Boost")(1).value/100;}catch(e){}' +
            'if(eT==7){k*=1.5;c*=0.6;}' +
            'try{str=effect("Motion Easing Strength")(1).value/100;if(str>0&&str!=1){k*=str*str;c*=str;v0*=str;}}catch(e){}' +
            'var skO=Math.max(0.01,k),smO=Math.max(0.001,m),cOp=(c>1e-7)?Math.max(c,2*Math.sqrt(skO*smO)):c,vOp=(c>1e-7)?Math.max(0,Math.min(Math.sqrt(skO/smO),v0)):v0;' +
            'if(str<=0){' +
                'if(t<inS){ov=oF;}' +
                'else if(hasOut&&t>=outS&&t<=outE){var dOutL=outE-outS,pOutL=(dOutL<=0)?1:Math.max(0,Math.min(1,(t-outS)/dOutL)),lF=outF;if(isCont&&outS>=inS&&outS<inE&&(inE-inS)>0){lF=oF+(oT-oF)*Math.max(0,Math.min(1,(outS-inS)/(inE-inS)));}ov=lF+(outT-lF)*pOutL;}' +
                'else if(hasOut&&t>outE){ov=outT;}' +
                'else if(t<=inE){var dInL=inE-inS,pInL=(dInL<=0)?1:Math.max(0,Math.min(1,(t-inS)/dInL));ov=oF+(oT-oF)*pInL;}' +
            '}else{' +
                'var tSettle=solveSettlingTime(k,cOp,m,vOp);' +
                'if(t<inS){ov=oF;}' +
                'else if(hasOut&&t>=outS){var sOutF=outF;if(isCont&&outS>=inS&&(outS-inS)<tSettle){sOutF=oF+(oT-oF)*solveSpring(outS-inS,k,cOp,m,vOp);}var tauOut=t-outS;if(tauOut<tSettle){ov=sOutF+(outT-sOutF)*solveSpring(tauOut,k,cOp,m,vOp);}else{ov=outT;}}' +
                'else{var tauIn=t-inS;if(tauIn<tSettle){ov=oF+(oT-oF)*solveSpring(tauIn,k,cOp,m,vOp);}else{ov=oT;}}' +
            '}' +
        '}else{' +
            'var eStr=1;try{eStr=effect("Motion Easing Strength")(1).value/100;}catch(e){}' +
            'if(t<inS){ov=oF;}' +
            'else if(hasOut&&t>=outS&&t<=outE){var d=outE-outS;if(d<=0){ov=outT;}else{var eF=outF;if(isCont&&outS>=inS&&outS<inE&&(inE-inS)>0){eF=oF+(oT-oF)*applyEaseStrength((outS-inS)/(inE-inS),eT,eStr);}ov=eF+(outT-eF)*applyEaseStrength((t-outS)/d,eT,eStr);}}' +
            'else if(hasOut&&t>outE){ov=outT;}' +
            'else if(t<=inE){var d=inE-inS;if(d<=0){ov=oT;}else{ov=oF+(oT-oF)*applyEaseStrength((t-inS)/d,eT,eStr);}}' +
        '}' +
        'ov=Math.max(0,Math.min(100,ov));' +
        'Math.max(0,Math.min(100,value*(ov/100)));}';
}

// ═══════════════════════════════════════════════════════════════════
// PRESETS
// ═══════════════════════════════════════════════════════════════════

/**
 * قراءة توقيت الحركة من markers الطبقة المحددة
 * يبحث عن: IN_START, IN_END, OUT_START, OUT_END
 * ترجع قيمًا نسبية للطبقة (keyTime - inPoint)
 */
function _getMarkerTiming(targetLayer, prefix) {
    try {
        var layer = targetLayer;
        if (!layer) {
            var comp = getActiveComp();
            if (!comp) return null;
            layer = comp.selectedLayers[0];
        }
        if (!layer) return null;

        var pfx = (prefix === undefined || prefix === null) ? "" : String(prefix);
        if (typeof txReadLayerMarkers === "function") {
            var unifiedMk = txReadLayerMarkers(layer, pfx);
            if (!(unifiedMk.hasInStart || unifiedMk.hasInEnd || unifiedMk.hasOutStart || unifiedMk.hasOutEnd)) {
                return null;
            }
            return {
                inStart: unifiedMk.hasInStart ? unifiedMk.inStart : null,
                inEnd: unifiedMk.hasInEnd ? unifiedMk.inEnd : null,
                outStart: unifiedMk.hasOutStart ? unifiedMk.outStart : null,
                outEnd: unifiedMk.hasOutEnd ? unifiedMk.outEnd : null
            };
        }

        var markers = layer.property("ADBE Marker");
        if (!markers || markers.numKeys === 0) return null;
        
        var timing = {
            inStart: null,
            inEnd: null,
            outStart: null,
            outEnd: null
        };
        
        var kInS = pfx + "IN_START";
        var kInE = pfx + "IN_END";
        var kOutS = pfx + "OUT_START";
        var kOutE = pfx + "OUT_END";

        // البحث في جميع الـ markers
        for (var i = 1; i <= markers.numKeys; i++) {
            var markerValue = markers.keyValue(i);
            var markerTime = markers.keyTime(i) - layer.inPoint;
            var comment = markerValue.comment || "";
            
            if (comment === kInS) {
                timing.inStart = markerTime;
            } else if (comment === kInE) {
                timing.inEnd = markerTime;
            } else if (comment === kOutS) {
                timing.outStart = markerTime;
            } else if (comment === kOutE) {
                timing.outEnd = markerTime;
            }
        }
        
        return timing;
        
    } catch(e) {
        _debugLog("[TEXTORO] _getMarkerTiming error: " + e.toString());
        return null;
    }
}

/**
 * فرض وضمان وجود Markers للـ IN و OUT على الطبقة لربط الحركة تلقائياً
 * يدعم نطاق M_* المستقل لـ Motion (prefix === "M_") أو نطاق النص (prefix === "")
 */
function _ensureLayerMarkers(layer, mode, v, prefix) {
    try {
        if (!layer) {
            var comp = getActiveComp();
            if (!comp) return null;
            layer = comp.selectedLayers[0];
        }
        if (!layer) return null;
        
        var markers = layer.property("ADBE Marker");
        if (!markers) return null;

        var pfx = (prefix === undefined || prefix === null) ? "M_" : String(prefix);
        var inPoint = layer.inPoint;
        var layerDuration = layer.outPoint - layer.inPoint;
        if (layerDuration <= 0) layerDuration = 5.0;
        
        var timing = _getMarkerTiming(layer, pfx);
        if (!timing) {
            timing = {
                inStart: null,
                inEnd: null,
                outStart: null,
                outEnd: null
            };
        }
        
        var MARKER_COLORS = (pfx === "M_") ? { IN: 10, OUT: 11 } : { IN: 3, OUT: 1 };
        var frameStep = (typeof txGetCompFrameStep === "function" && layer.containingComp) ? txGetCompFrameStep(layer.containingComp) : 0.04;
        if (!isFinite(frameStep) || frameStep <= 0) frameStep = 0.04;
        
        // فرض markers الـ IN فقط عندما يتطلب الوضع حركة IN (وليس في وضع 'out' فقط)
        if (mode !== 'out' && (timing.inStart === null || timing.inEnd === null)) {
            var defaultInStart = (v && v.inStart !== undefined) ? _toFiniteNumber(v.inStart, 0) : 0;
            var defaultInDur = (v && v.duration !== undefined) ? Math.max(frameStep, _toFiniteNumber(v.duration, 0.8)) : 0.8;
            var defaultInEnd = (v && v.inEnd !== undefined) ? _toFiniteNumber(v.inEnd, defaultInStart + defaultInDur) : (defaultInStart + defaultInDur);
            
            if (timing.inStart === null) {
                timing.inStart = defaultInStart;
                var mInS = new MarkerValue(pfx + "IN_START");
                mInS.label = MARKER_COLORS.IN;
                if (typeof txSetMarkerSafe === "function") {
                    var placedInS = txSetMarkerSafe(markers, inPoint + timing.inStart, mInS, layer);
                    if (typeof placedInS === "number" && isFinite(placedInS)) timing.inStart = placedInS - inPoint;
                } else markers.setValueAtTime(inPoint + timing.inStart, mInS);
            }
            if (timing.inEnd === null) {
                timing.inEnd = Math.max(timing.inStart + frameStep, defaultInEnd);
                var mInE = new MarkerValue(pfx + "IN_END");
                mInE.label = MARKER_COLORS.IN;
                if (typeof txSetMarkerSafe === "function") {
                    var placedInE = txSetMarkerSafe(markers, inPoint + timing.inEnd, mInE, layer);
                    if (typeof placedInE === "number" && isFinite(placedInE)) timing.inEnd = placedInE - inPoint;
                } else markers.setValueAtTime(inPoint + timing.inEnd, mInE);
            }
        }
        
        // فرض markers الـ OUT بالترتيب الزمني (OUT_START قبل OUT_END) لمنع الانقلاب عند التصادم
        if (mode === 'out' || mode === 'both') {
            if (timing.outStart === null || timing.outEnd === null) {
                var defaultOutDur = (v && v.duration !== undefined) ? Math.max(frameStep, _toFiniteNumber(v.duration, 0.8)) : 0.8;
                var defaultOutEnd = (v && v.outEnd !== undefined && v.outEnd !== null && Number(v.outEnd) >= 0) ? _toFiniteNumber(v.outEnd, layerDuration) : layerDuration;
                var anchorInEnd = (timing.inEnd !== null) ? timing.inEnd : 0;
                var defaultOutStart = (v && v.outStart !== undefined && v.outStart !== null && Number(v.outStart) >= 0 && Number(v.outStart) < defaultOutEnd)
                    ? _toFiniteNumber(v.outStart, Math.max(anchorInEnd + frameStep, defaultOutEnd - defaultOutDur))
                    : Math.max(anchorInEnd + frameStep, defaultOutEnd - defaultOutDur);
                
                if (timing.outStart === null) {
                    timing.outStart = (timing.outEnd !== null) ? Math.min(timing.outEnd - frameStep, defaultOutStart) : Math.max(anchorInEnd + frameStep, defaultOutStart);
                    var mOutS = new MarkerValue(pfx + "OUT_START");
                    mOutS.label = MARKER_COLORS.OUT;
                    if (typeof txSetMarkerSafe === "function") {
                        var placedOutS = txSetMarkerSafe(markers, inPoint + timing.outStart, mOutS, layer);
                        if (typeof placedOutS === "number" && isFinite(placedOutS)) timing.outStart = placedOutS - inPoint;
                    } else markers.setValueAtTime(inPoint + timing.outStart, mOutS);
                }
                if (timing.outEnd === null) {
                    timing.outEnd = Math.max(timing.outStart + frameStep, defaultOutEnd);
                    var mOutE = new MarkerValue(pfx + "OUT_END");
                    mOutE.label = MARKER_COLORS.OUT;
                    if (typeof txSetMarkerSafe === "function") {
                        var placedOutE = txSetMarkerSafe(markers, inPoint + timing.outEnd, mOutE, layer);
                        if (typeof placedOutE === "number" && isFinite(placedOutE)) timing.outEnd = placedOutE - inPoint;
                    } else markers.setValueAtTime(inPoint + timing.outEnd, mOutE);
                }
            }
        }
        
        return timing;
    } catch(e) {
        _debugLog("[TEXTORO] _ensureLayerMarkers error: " + e.toString());
        return null;
    }
}

function applyMotionPreset(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var preset = null;
        var mode = opts.mode || 'both'; // 'in', 'out', or 'both'
        var category = opts.category || 'motion'; // 'motion' or 'motion-full'
        
        // Check if using JSON preset (by fileName)
        if (opts.fileName) {
            // البحث في الفئة المحددة (بدون تسلسل JSON مزدوج)
            var listData = (typeof _loadPresetsData === "function") ? _loadPresetsData(category, false) : null;
            if (listData && listData.presets) {
                for (var i = 0; i < listData.presets.length; i++) {
                    if (listData.presets[i].fileName === opts.fileName) {
                        preset = listData.presets[i];
                        break;
                    }
                }
            }
            
            // إذا لم نجد في motion-full، نبحث في motion
            if (!preset && category === 'motion-full') {
                listData = (typeof _loadPresetsData === "function") ? _loadPresetsData('motion', false) : null;
                if (listData && listData.presets) {
                    for (var j = 0; j < listData.presets.length; j++) {
                        if (listData.presets[j].fileName === opts.fileName) {
                            preset = listData.presets[j];
                            break;
                        }
                    }
                }
            }
        } else if (opts.id && typeof _getPresetData === "function") {
            var idRes = _getPresetData(category, opts.id);
            if (idRes && idRes.preset) {
                preset = idRes.preset;
            }
        } else if (opts.presetIndex !== undefined) {
            // Legacy: use index from MOTION_PRESETS array
            var presetIndex = opts.presetIndex || 0;
            if (presetIndex >= 0 && presetIndex < MOTION_PRESETS.length) {
                preset = MOTION_PRESETS[presetIndex];
            }
        }
        
        if (!preset) return error("Preset not found");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        var layer = getSelectedTextLayer(comp);
        if (!layer) return error("Select a text layer");
        if (layer.locked) return error("Selected text layer is locked");
        
        var v = preset.values || preset;

        app.beginUndoGroup("TEXTORO - Motion Preset");
        undoStarted = true;
        
        var explicitManual = (opts.syncMode === 0 || opts.syncMode === false);
        var syncWithText = !explicitManual && ((opts.syncWithText === true) || (opts.syncMode === 1));
        var mkPrefix = syncWithText ? "" : "M_";

        // حفظ التوقيت الموجود قبل إزالة Motion القديم (خصوصاً لعلامات M_*) حتى لا يضيع عند إعادة الإنشاء
        var existingTiming = _getMarkerTiming(layer, mkPrefix);
        var timingHint = {};
        if (v) {
            for (var tk in v) {
                if (v.hasOwnProperty(tk)) timingHint[tk] = v[tk];
            }
        }
        if (existingTiming) {
            if (timingHint.inStart === undefined && existingTiming.inStart !== null) timingHint.inStart = existingTiming.inStart;
            if (timingHint.inEnd === undefined && existingTiming.inEnd !== null) timingHint.inEnd = existingTiming.inEnd;
            if (timingHint.outStart === undefined && existingTiming.outStart !== null) timingHint.outStart = existingTiming.outStart;
            if (timingHint.outEnd === undefined && existingTiming.outEnd !== null) timingHint.outEnd = existingTiming.outEnd;
        }

        // إزالة Motion القديم وعلاماته قبل إنشاء أي علامات M_* جديدة
        _removeMotion(layer);

        var markerTiming = null;
        if (explicitManual) {
            var layerDur = layer.outPoint - layer.inPoint;
            if (layerDur <= 0) layerDur = 5.0;
            var manInS = _toFiniteNumber(v.inStart, 0);
            var manInD = _toFiniteNumber(v.duration, 0.8);
            var manInE = _toFiniteNumber(v.inEnd, manInS + manInD);
            var manOutE = (v.outEnd !== undefined && v.outEnd >= 0) ? _toFiniteNumber(v.outEnd, layerDur) : layerDur;
            var manOutS = (v.outStart !== undefined && v.outStart >= 0) ? _toFiniteNumber(v.outStart, Math.max(manInE + 0.1, manOutE - manInD)) : Math.max(manInE + 0.1, manOutE - manInD);
            var manStep = (typeof txGetCompFrameStep === "function") ? txGetCompFrameStep(comp) : (comp.frameDuration || (1 / 25));
            var safeInE = Math.max(manInS + manStep, manInE);
            var safeOutS = Math.max(safeInE + manStep, Math.min(manOutE - manStep, manOutS));
            var safeOutE = Math.max(safeOutS + manStep, manOutE);
            markerTiming = {
                inStart: manInS,
                inEnd: safeInE,
                outStart: (mode === 'out' || mode === 'both') ? safeOutS : null,
                outEnd: (mode === 'out' || mode === 'both') ? safeOutE : null
            };
        } else {
            markerTiming = _ensureLayerMarkers(layer, mode, timingHint, mkPrefix);
            if (!markerTiming) {
                app.endUndoGroup();
                undoStarted = false;
                return error("Could not setup markers on layer");
            }
        }
        
        // في وضع 'in' فقط نحافظ على syncMode=1 مع تمرير outStart=-2 لتعطيل OUT صراحةً دون فقدان مزامنة IN
        var wantSync = explicitManual ? 0 : (syncWithText ? 1 : 2);
        var motionOpts = {
            syncMode: wantSync,
            easingType: _toFiniteNumber(v.easingType, (v.easing ? _toFiniteNumber(v.easing.type, 1) : 1)),
            easingStrength: _toFiniteNumber(v.easingStrength, (v.easing ? _toFiniteNumber(v.easing.strength, 100) : 100)),
            springStiffness: _toFiniteNumber(v.springStiffness, 180),
            springDamping: _toFiniteNumber(v.springDamping, 18),
            springMass: _toFiniteNumber(v.springMass, 1.0),
            springVelocityBoost: _toFiniteNumber(v.springVelocityBoost, 0)
        };
        
        var hasPos = !!(v.animatePosition || (v.position && v.position.enabled));
        var hasScl = !!(v.animateScale || (v.scale && v.scale.enabled));
        var hasRot = !!(v.animateRotation || (v.rotation && v.rotation.enabled));
        var hasOpa = !!(v.animateOpacity || (v.opacity && v.opacity.enabled));
        var pFromX = _toFiniteNumber(v.posFromX, (v.position ? _toFiniteNumber(v.position.fromX, 0) : 0));
        var pFromY = _toFiniteNumber(v.posFromY, (v.position ? _toFiniteNumber(v.position.fromY, 0) : 0));
        var pToX = _toFiniteNumber(v.posToX, (v.position ? _toFiniteNumber(v.position.toX, 0) : 0));
        var pToY = _toFiniteNumber(v.posToY, (v.position ? _toFiniteNumber(v.position.toY, 0) : 0));
        var sFrom = _toFiniteNumber(v.scaleFrom, (v.scale ? _toFiniteNumber(v.scale.from, 100) : 100));
        var sTo = _toFiniteNumber(v.scaleTo, (v.scale ? _toFiniteNumber(v.scale.to, 100) : 100));
        var rFrom = _toFiniteNumber(v.rotFrom, (v.rotation ? _toFiniteNumber(v.rotation.from, 0) : 0));
        var rTo = _toFiniteNumber(v.rotTo, (v.rotation ? _toFiniteNumber(v.rotation.to, 0) : 0));
        var oFrom = _toFiniteNumber(v.opacityFrom, (v.opacity ? _toFiniteNumber(v.opacity.from, 0) : 0));
        var oTo = _toFiniteNumber(v.opacityTo, (v.opacity ? _toFiniteNumber(v.opacity.to, 100) : 100));

        // IN Animation
        if (mode === 'in' || mode === 'both') {
            motionOpts.inStart = markerTiming.inStart;
            motionOpts.inEnd = markerTiming.inEnd;
            motionOpts.animatePosition = hasPos;
            motionOpts.posFromX = pFromX;
            motionOpts.posFromY = pFromY;
            motionOpts.posToX = pToX;
            motionOpts.posToY = pToY;
            motionOpts.animateScale = hasScl;
            motionOpts.scaleFrom = sFrom;
            motionOpts.scaleTo = sTo;
            motionOpts.animateRotation = hasRot;
            motionOpts.rotFrom = rFrom;
            motionOpts.rotTo = rTo;
            motionOpts.animateOpacity = hasOpa;
            motionOpts.opacityFrom = oFrom;
            motionOpts.opacityTo = oTo;
        } else {
            // OUT only: تثبيت قيم IN على الحالة المحايدة (To == From) حتى لا تعمل حركة دخول
            motionOpts.inStart = 0;
            motionOpts.inEnd = 0;
            motionOpts.animatePosition = hasPos;
            motionOpts.posFromX = pToX; motionOpts.posFromY = pToY;
            motionOpts.posToX = pToX; motionOpts.posToY = pToY;
            motionOpts.animateScale = hasScl;
            motionOpts.scaleFrom = sTo; motionOpts.scaleTo = sTo;
            motionOpts.animateRotation = hasRot;
            motionOpts.rotFrom = rTo; motionOpts.rotTo = rTo;
            motionOpts.animateOpacity = hasOpa;
            motionOpts.opacityFrom = oTo; motionOpts.opacityTo = oTo;
        }
        
        // OUT Animation
        if (mode === 'out' || mode === 'both') {
            motionOpts.outStart = markerTiming.outStart;
            motionOpts.outEnd = markerTiming.outEnd;
            
            if (mode === 'out') {
                var pLm = _toFiniteNumber(v.posLinkMode, 0);
                motionOpts.posLinkMode = 1;
                motionOpts.posOutFromX = (pLm === 1) ? _toFiniteNumber(v.posOutFromX, pToX) : pToX;
                motionOpts.posOutFromY = (pLm === 1) ? _toFiniteNumber(v.posOutFromY, pToY) : pToY;
                motionOpts.posOutToX = (pLm === 1) ? _toFiniteNumber(v.posOutToX, pFromX) : (pLm === 2 ? (2 * pToX - pFromX) : pFromX);
                motionOpts.posOutToY = (pLm === 1) ? _toFiniteNumber(v.posOutToY, pFromY) : (pLm === 2 ? (2 * pToY - pFromY) : pFromY);

                var sLm = _toFiniteNumber(v.scaleLinkMode, 0);
                motionOpts.scaleLinkMode = 1;
                motionOpts.scaleOutFrom = (sLm === 1) ? _toFiniteNumber(v.scaleOutFrom, sTo) : sTo;
                motionOpts.scaleOutTo = (sLm === 1) ? _toFiniteNumber(v.scaleOutTo, sFrom) : (sLm === 2 ? Math.max(0, 2 * sTo - sFrom) : sFrom);

                var rLm = _toFiniteNumber(v.rotLinkMode, 0);
                motionOpts.rotLinkMode = 1;
                motionOpts.rotOutFrom = (rLm === 1) ? _toFiniteNumber(v.rotOutFrom, rTo) : rTo;
                motionOpts.rotOutTo = (rLm === 1) ? _toFiniteNumber(v.rotOutTo, rFrom) : (rLm === 2 ? (2 * rTo - rFrom) : rFrom);

                var oLm = _toFiniteNumber(v.opacityLinkMode, 0);
                motionOpts.opacityLinkMode = 1;
                motionOpts.opacityOutFrom = (oLm === 1) ? _toFiniteNumber(v.opacityOutFrom, oTo) : oTo;
                motionOpts.opacityOutTo = (oLm === 1) ? _toFiniteNumber(v.opacityOutTo, oFrom) : oFrom;
            } else {
                if (v.posLinkMode !== undefined) motionOpts.posLinkMode = _toFiniteNumber(v.posLinkMode, 0);
                if (v.posOutFromX !== undefined || v.posOutToX !== undefined || v.posOutFromY !== undefined || v.posOutToY !== undefined) {
                    motionOpts.posLinkMode = _toFiniteNumber(v.posLinkMode, 1);
                    motionOpts.posOutFromX = _toFiniteNumber(v.posOutFromX, pToX);
                    motionOpts.posOutFromY = _toFiniteNumber(v.posOutFromY, pToY);
                    motionOpts.posOutToX = _toFiniteNumber(v.posOutToX, pFromX);
                    motionOpts.posOutToY = _toFiniteNumber(v.posOutToY, pFromY);
                }
                if (v.scaleLinkMode !== undefined) motionOpts.scaleLinkMode = _toFiniteNumber(v.scaleLinkMode, 0);
                if (v.scaleOutFrom !== undefined || v.scaleOutTo !== undefined) {
                    motionOpts.scaleLinkMode = _toFiniteNumber(v.scaleLinkMode, 1);
                    motionOpts.scaleOutFrom = _toFiniteNumber(v.scaleOutFrom, sTo);
                    motionOpts.scaleOutTo = _toFiniteNumber(v.scaleOutTo, sFrom);
                }
                if (v.rotLinkMode !== undefined) motionOpts.rotLinkMode = _toFiniteNumber(v.rotLinkMode, 0);
                if (v.rotOutFrom !== undefined || v.rotOutTo !== undefined) {
                    motionOpts.rotLinkMode = _toFiniteNumber(v.rotLinkMode, 1);
                    motionOpts.rotOutFrom = _toFiniteNumber(v.rotOutFrom, rTo);
                    motionOpts.rotOutTo = _toFiniteNumber(v.rotOutTo, rFrom);
                }
                if (v.opacityLinkMode !== undefined) motionOpts.opacityLinkMode = _toFiniteNumber(v.opacityLinkMode, 0);
                if (v.opacityOutFrom !== undefined || v.opacityOutTo !== undefined) {
                    motionOpts.opacityLinkMode = _toFiniteNumber(v.opacityLinkMode, 1);
                    motionOpts.opacityOutFrom = _toFiniteNumber(v.opacityOutFrom, oTo);
                    motionOpts.opacityOutTo = _toFiniteNumber(v.opacityOutTo, oFrom);
                }
            }
        } else {
            motionOpts.outStart = (wantSync === 1) ? -2 : -1;
            motionOpts.outEnd = (wantSync === 1) ? -2 : -1;
        }
        
        _applyMotion(layer, motionOpts);
        _updateMotionFlag(layer, true);
        app.endUndoGroup();
        undoStarted = false;
        return success("Motion applied successfully!");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

function getMotionPresets() {
    try {
        var presets = [];
        
        var listM = (typeof _loadPresetsData === "function") ? _loadPresetsData('motion', false) : null;
        if (listM && listM.presets && listM.presets.length > 0) {
            for (var i = 0; i < listM.presets.length; i++) {
                var p = listM.presets[i];
                presets.push({
                    name: p.name,
                    icon: p.icon || "🎬",
                    fileName: p.fileName,
                    source: p.source || "builtin",
                    hasValues: !!p.values
                });
            }
        }
        
        if (presets.length === 0) {
            for (var j = 0; j < MOTION_PRESETS.length; j++) {
                presets.push({
                    index: j,
                    name: MOTION_PRESETS[j].name,
                    source: "legacy"
                });
            }
        }
        
        return success("", presets);
        
    } catch(e) {
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// MULTI-LAYER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════

// NOTE: getSelectedTextLayers() is defined in Utilities.jsx (Single Source of Truth)
// All modules should use the shared function from Utilities.jsx

/**
 * الحصول على عدد طبقات النص المحددة
 */
function getMotionSelectionCount() {
    try {
        var comp = getActiveComp();
        if (!comp) return success("", { count: 0 });
        
        var layers = getSelectedTextLayers(comp);
        return success("", { count: layers.length });
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * تطبيق Motion على طبقات متعددة مع Stagger
 */
function applyMotionMulti(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layers = getSelectedTextLayers(comp);
        if (layers.length === 0) return error("Select text layers");
        
        var stagger = _toFiniteNumber(opts.stagger, 0);
        var baseInStart = _toFiniteNumber(opts.inStart, 0);
        var baseInEnd = _toFiniteNumber(opts.inEnd, 0.8);
        var baseOutStart = _toFiniteNumber(opts.outStart, -1);
        var baseOutEnd = _toFiniteNumber(opts.outEnd, -1);
        
        app.beginUndoGroup("TEXTORO - Motion Multi");
        undoStarted = true;
        
        var appliedMultiCount = 0;
        for (var i = 0; i < layers.length; i++) {
            if (layers[i].locked) continue;
            var layerOpts = {};
            // نسخ الخيارات
            for (var key in opts) {
                if (opts.hasOwnProperty(key) && key !== 'stagger') layerOpts[key] = opts[key];
            }
            // تطبيق Stagger (يعتمد على عدد الطبقات المطبّقة فعلياً حتى لا تترك الطبقة المقفلة فجوة)
            layerOpts.inStart = baseInStart + (appliedMultiCount * stagger);
            layerOpts.inEnd = baseInEnd + (appliedMultiCount * stagger);
            if (baseOutStart >= 0 && baseOutEnd >= 0) {
                layerOpts.outStart = baseOutStart + (appliedMultiCount * stagger);
                layerOpts.outEnd = baseOutEnd + (appliedMultiCount * stagger);
            }
            
            _removeMotion(layers[i]);
            _applyMotion(layers[i], layerOpts);
            if (parseInt(layerOpts.syncMode, 10) === 2) {
                var mMultiMode = (layerOpts.outEnable === false || layerOpts.outStart === undefined || layerOpts.outStart === null || layerOpts.outStart < 0) ? 'in' : 'both';
                var placedMM = _ensureLayerMarkers(layers[i], mMultiMode, layerOpts, "M_");
                if (placedMM) _syncMotionSlidersToMarkers(layers[i], placedMM);
            }
            _updateMotionFlag(layers[i], true);
            appliedMultiCount++;
        }
        
        app.endUndoGroup();
        undoStarted = false;
        if (appliedMultiCount === 0) return error("Selected text layers are locked");
        return success("Applied Motion to " + appliedMultiCount + " layers!");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * تطبيق preset حركة على طبقات متعددة مع Stagger
 */
function applyMotionPresetMulti(optsJSON) {
    var undoStarted = false;
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var preset = null;
        var catMulti = opts.category || 'motion';
        
        // Check if using JSON preset (by fileName)
        if (opts.fileName) {
            var listMulti = (typeof _loadPresetsData === "function") ? _loadPresetsData(catMulti, false) : null;
            if (listMulti && listMulti.presets) {
                for (var i = 0; i < listMulti.presets.length; i++) {
                    if (listMulti.presets[i].fileName === opts.fileName) {
                        preset = listMulti.presets[i];
                        break;
                    }
                }
            }
            if (!preset && catMulti !== 'motion') {
                listMulti = (typeof _loadPresetsData === "function") ? _loadPresetsData('motion', false) : null;
                if (listMulti && listMulti.presets) {
                    for (var j = 0; j < listMulti.presets.length; j++) {
                        if (listMulti.presets[j].fileName === opts.fileName) {
                            preset = listMulti.presets[j];
                            break;
                        }
                    }
                }
            }
        } else if (opts.id && typeof _getPresetData === "function") {
            var idRes = _getPresetData(catMulti, opts.id);
            if (idRes && idRes.preset) {
                preset = idRes.preset;
            }
        } else if (opts.presetIndex !== undefined) {
            // Legacy: use index from MOTION_PRESETS array
            var presetIndex = opts.presetIndex || 0;
            if (presetIndex >= 0 && presetIndex < MOTION_PRESETS.length) {
                preset = MOTION_PRESETS[presetIndex];
            }
        }
        
        if (!preset) return error("Preset not found");
        
        var v = preset.values || preset;
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layers = getSelectedTextLayers(comp);
        if (layers.length === 0) return error("Select text layers");
        
        var stagger = _toFiniteNumber(opts.stagger, 0);
        var inStart = (opts.inStart !== undefined) ? _toFiniteNumber(opts.inStart, 0) : _toFiniteNumber(v.inStart, 0);
        var inEnd = (opts.inEnd !== undefined) ? _toFiniteNumber(opts.inEnd, 1) : _toFiniteNumber(v.inEnd, _toFiniteNumber(v.duration, 1));
        var outStart = (opts.outStart !== undefined) ? _toFiniteNumber(opts.outStart, -1) : _toFiniteNumber(v.outStart, -1);
        var outEnd = (opts.outEnd !== undefined) ? _toFiniteNumber(opts.outEnd, -1) : _toFiniteNumber(v.outEnd, -1);
        var easingType = (opts.easingType !== undefined) ? _toFiniteNumber(opts.easingType, 1) : _toFiniteNumber(v.easingType, (v.easing ? _toFiniteNumber(v.easing.type, 1) : 1));
        var easingStrength = (opts.easingStrength !== undefined) ? _toFiniteNumber(opts.easingStrength, 100) : _toFiniteNumber(v.easingStrength, (v.easing ? _toFiniteNumber(v.easing.strength, 100) : 100));
        
        // Extract values from preset
        var posFromX = _toFiniteNumber(v.posFromX, (v.position && v.position.fromX !== undefined) ? v.position.fromX : 0);
        var posFromY = _toFiniteNumber(v.posFromY, (v.position && v.position.fromY !== undefined) ? v.position.fromY : 0);
        var posToX = _toFiniteNumber(v.posToX, (v.position && v.position.toX !== undefined) ? v.position.toX : 0);
        var posToY = _toFiniteNumber(v.posToY, (v.position && v.position.toY !== undefined) ? v.position.toY : 0);
        var scaleFrom = _toFiniteNumber(v.scaleFrom, (v.scale && v.scale.from !== undefined) ? v.scale.from : 100);
        var scaleTo = _toFiniteNumber(v.scaleTo, (v.scale && v.scale.to !== undefined) ? v.scale.to : 100);
        var rotFrom = _toFiniteNumber(v.rotFrom, (v.rotation && v.rotation.from !== undefined) ? v.rotation.from : 0);
        var rotTo = _toFiniteNumber(v.rotTo, (v.rotation && v.rotation.to !== undefined) ? v.rotation.to : 0);
        var opacityFrom = v.opacityFrom !== undefined ? v.opacityFrom : (v.opacity && v.opacity.from !== undefined ? v.opacity.from : 0);
        var opacityTo = v.opacityTo !== undefined ? v.opacityTo : (v.opacity && v.opacity.to !== undefined ? v.opacity.to : 100);
        
        app.beginUndoGroup("TEXTORO - Motion Preset Multi");
        undoStarted = true;
        
        var modeMulti = opts.mode || 'both';
        var explicitManualMulti = (opts.syncMode === 0 || opts.syncMode === false);
        var syncWithTextMulti = !explicitManualMulti && ((opts.syncWithText === true) || (opts.syncMode === 1));
        var resolvedMultiSync = explicitManualMulti ? 0 : (syncWithTextMulti ? 1 : _toFiniteNumber(opts.syncMode, _toFiniteNumber(v.syncMode, 2)));
        var multiOutEnabled = (opts.outEnable !== false) && (modeMulti === 'out' || modeMulti === 'both');

        var appliedPresetMulti = 0;
        var hasIndepPos = (v.posOutFromX !== undefined || v.posOutToX !== undefined || v.posOutFromY !== undefined || v.posOutToY !== undefined);
        var hasIndepScl = (v.scaleOutFrom !== undefined || v.scaleOutTo !== undefined);
        var hasIndepRot = (v.rotOutFrom !== undefined || v.rotOutTo !== undefined);
        var hasIndepOpa = (v.opacityOutFrom !== undefined || v.opacityOutTo !== undefined);
        for (var i = 0; i < layers.length; i++) {
            if (layers[i].locked) continue;
            var stInS = inStart + (appliedPresetMulti * stagger);
            var stInE = inEnd + (appliedPresetMulti * stagger);
            var stOutS = (multiOutEnabled && outStart >= 0 && outEnd >= 0) ? outStart + (appliedPresetMulti * stagger) : -1;
            var stOutE = (multiOutEnabled && outStart >= 0 && outEnd >= 0) ? outEnd + (appliedPresetMulti * stagger) : -1;
            var effSyncForLyr = resolvedMultiSync;
            if (modeMulti === 'in' && effSyncForLyr === 1) {
                stOutS = -2;
                stOutE = -2;
            }
            var pLmM = _toFiniteNumber(v.posLinkMode, hasIndepPos ? 1 : 0);
            var sLmM = _toFiniteNumber(v.scaleLinkMode, hasIndepScl ? 1 : 0);
            var rLmM = _toFiniteNumber(v.rotLinkMode, hasIndepRot ? 1 : 0);
            var oLmM = _toFiniteNumber(v.opacityLinkMode, hasIndepOpa ? 1 : 0);
            var motionOpts = {
                inStart: (modeMulti === 'out') ? 0 : stInS,
                inEnd: (modeMulti === 'out') ? 0 : stInE,
                outStart: stOutS,
                outEnd: stOutE,
                syncMode: effSyncForLyr,
                // Position IN + OUT
                animatePosition: v.animatePosition || (v.position && v.position.enabled) || false,
                posFromX: (modeMulti === 'out') ? posToX : posFromX, posFromY: (modeMulti === 'out') ? posToY : posFromY,
                posToX: posToX, posToY: posToY,
                posLinkMode: (modeMulti === 'out') ? 1 : pLmM,
                posOutFromX: (modeMulti === 'out' && pLmM !== 1) ? posToX : _toFiniteNumber(v.posOutFromX, posToX),
                posOutFromY: (modeMulti === 'out' && pLmM !== 1) ? posToY : _toFiniteNumber(v.posOutFromY, posToY),
                posOutToX: (modeMulti === 'out' && pLmM !== 1) ? (pLmM === 2 ? (2 * posToX - posFromX) : posFromX) : _toFiniteNumber(v.posOutToX, posFromX),
                posOutToY: (modeMulti === 'out' && pLmM !== 1) ? (pLmM === 2 ? (2 * posToY - posFromY) : posFromY) : _toFiniteNumber(v.posOutToY, posFromY),
                // Scale IN + OUT
                animateScale: v.animateScale || (v.scale && v.scale.enabled) || false,
                scaleFrom: (modeMulti === 'out') ? scaleTo : scaleFrom, scaleTo: scaleTo,
                scaleLinkMode: (modeMulti === 'out') ? 1 : sLmM,
                scaleOutFrom: (modeMulti === 'out' && sLmM !== 1) ? scaleTo : _toFiniteNumber(v.scaleOutFrom, scaleTo),
                scaleOutTo: (modeMulti === 'out' && sLmM !== 1) ? (sLmM === 2 ? Math.max(0, 2 * scaleTo - scaleFrom) : scaleFrom) : _toFiniteNumber(v.scaleOutTo, scaleFrom),
                // Rotation IN + OUT
                animateRotation: v.animateRotation || (v.rotation && v.rotation.enabled) || false,
                rotFrom: (modeMulti === 'out') ? rotTo : rotFrom, rotTo: rotTo,
                rotLinkMode: (modeMulti === 'out') ? 1 : rLmM,
                rotOutFrom: (modeMulti === 'out' && rLmM !== 1) ? rotTo : _toFiniteNumber(v.rotOutFrom, rotTo),
                rotOutTo: (modeMulti === 'out' && rLmM !== 1) ? (rLmM === 2 ? (2 * rotTo - rotFrom) : rotFrom) : _toFiniteNumber(v.rotOutTo, rotFrom),
                // Opacity IN + OUT
                animateOpacity: v.animateOpacity || (v.opacity && v.opacity.enabled) || false,
                opacityFrom: (modeMulti === 'out') ? opacityTo : opacityFrom, opacityTo: opacityTo,
                opacityLinkMode: (modeMulti === 'out') ? 1 : oLmM,
                opacityOutFrom: (modeMulti === 'out' && oLmM !== 1) ? opacityTo : _toFiniteNumber(v.opacityOutFrom, opacityTo),
                opacityOutTo: (modeMulti === 'out' && oLmM !== 1) ? opacityFrom : _toFiniteNumber(v.opacityOutTo, opacityFrom),
                // Easing & Physics
                easingType: easingType, easingStrength: easingStrength,
                springStiffness: _toFiniteNumber(opts.springStiffness, _toFiniteNumber(v.springStiffness, 180)),
                springDamping: _toFiniteNumber(opts.springDamping, _toFiniteNumber(v.springDamping, 18)),
                springMass: _toFiniteNumber(opts.springMass, _toFiniteNumber(v.springMass, 1.0)),
                springVelocityBoost: _toFiniteNumber(opts.springVelocityBoost, _toFiniteNumber(v.springVelocityBoost, 0))
            };
            
            _removeMotion(layers[i]);
            if (parseInt(motionOpts.syncMode, 10) === 2) {
                var pMultiMode = (modeMulti === 'out') ? 'out' : (multiOutEnabled ? 'both' : 'in');
                var pTiming = _ensureLayerMarkers(layers[i], pMultiMode, {
                    inStart: stInS,
                    inEnd: stInE,
                    outStart: (stOutS >= 0) ? stOutS : undefined,
                    outEnd: (stOutE >= 0) ? stOutE : undefined,
                    duration: _toFiniteNumber(v.duration, 0.8)
                }, "M_");
                if (pTiming) {
                    if (modeMulti !== 'out' && pTiming.inStart !== null) motionOpts.inStart = pTiming.inStart;
                    if (modeMulti !== 'out' && pTiming.inEnd !== null) motionOpts.inEnd = pTiming.inEnd;
                    if (multiOutEnabled && pTiming.outStart !== null) motionOpts.outStart = pTiming.outStart;
                    if (multiOutEnabled && pTiming.outEnd !== null) motionOpts.outEnd = pTiming.outEnd;
                }
            }
            _applyMotion(layers[i], motionOpts);
            _updateMotionFlag(layers[i], true);
            appliedPresetMulti++;
        }
        
        app.endUndoGroup();
        undoStarted = false;
        if (appliedPresetMulti === 0) return error("Selected text layers are locked");
        return success("Applied Preset to " + appliedPresetMulti + " layers!");
        
    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

_debugLog("[TEXTORO] MotionManager module loaded!");

