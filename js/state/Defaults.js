/**
 * TEXTORO - Defaults Module
 * القيم الافتراضية للتطبيق
 * @version 3.3.0
 */

TEXTORO.Defaults = {
    /** إعدادات Typewriter الافتراضية */
    typewriter: {
        twProgress: 0,
        twAuto: true,
        twReverse: false,
        wordMode: false,
        randomSpeed: 0,
        fontSize: 64,
        tracking: 0,
        lineSpacing: 0,
        typeBlur: 0,
        blurOut: true,
        showCursor: true,
        cursorBefore: false,
        cursorType: 0,
        customCursor: '',
        cursorColor: [1, 1, 1],
        cursorSpacing: 0,
        blinkSpeed: 2,
        blinkInHold: true,
        boxRTL: false,
        liveText: true,
        easingType: 1,
        easingStrength: 100,
        applyTextColor: true,
        textColor: [1, 1, 1]
    },
    
    /** إعدادات Box الافتراضية (TEXTORO Signature Emerald Pill) */
    box: {
        paddingLeft: 45,
        paddingRight: 45,
        paddingTop: 20,
        paddingBottom: 20,
        use4Corners: false,
        cornerFullRound: true,
        cornerRadius: 16,
        cornerTL: 16,
        cornerTR: 16,
        cornerBL: 16,
        cornerBR: 16,
        strokeWidth: 0,
        strokeOpacity: 0,
        strokeColor: [1, 1, 1],
        strokeTop: true,
        strokeRight: true,
        strokeBottom: true,
        strokeLeft: true,
        strokeAlign: 0,
        strokeCap: 2,
        strokeJoin: 2,
        strokeDash: 0,
        strokeGap: 0,
        boxOpacity: 100,
        fillOpacity: 100,
        fillColor: [0.0627, 0.7255, 0.5059],
        trimStart: 0,
        trimEnd: 100,
        trimOffset: 0,
        pathOffset: 0,
        lockBoxSize: false
    },
    
    /** إعدادات Motion الافتراضية */
    motion: {
        inStart: 0,
        inEnd: 0.8,
        outStart: -1,
        outEnd: -1,
        syncMode: 0,
        animatePosition: false,
        posFromX: 0,
        posFromY: 0,
        posToX: 0,
        posToY: 0,
        posLinkMode: 0,
        posOutFromX: 0,
        posOutFromY: 0,
        posOutToX: 0,
        posOutToY: 0,
        animateScale: false,
        scaleFrom: 100,
        scaleTo: 100,
        scaleLinkMode: 0,
        scaleOutFrom: 100,
        scaleOutTo: 100,
        animateRotation: false,
        rotFrom: 0,
        rotTo: 0,
        rotLinkMode: 0,
        rotOutFrom: 0,
        rotOutTo: 0,
        animateOpacity: false,
        opacityFrom: 0,
        opacityTo: 100,
        opacityLinkMode: 0,
        opacityOutFrom: 100,
        opacityOutTo: 0,
        easingType: 1,
        easingStrength: 100,
        springStiffness: 180,
        springDamping: 18,
        springMass: 1.0,
        springVelocityBoost: 0
    },
    
    /** إعدادات Markers الافتراضية */
    markers: {
        offset: '1:00',      // 1 ثانية
        stagger: '0:15',     // 15 إطار (مطابق لقيمة #markersStagger في index.html)
        alignTime: '5:00',   // 5 ثواني
        staggerOrder: 'asc'
    },
    
    /** فلاتر Markers الافتراضية */
    markersFilters: {
        IN_START: true,
        IN_END: true,
        OUT_START: true,
        OUT_END: true,
        BLINK_START: true,
        BLINK_END: true,
        M_IN_START: true,
        M_IN_END: true,
        M_OUT_START: true,
        M_OUT_END: true
    }
};

// Alias للتوافق مع الكود القديم
var DEFAULTS = TEXTORO.Defaults;
