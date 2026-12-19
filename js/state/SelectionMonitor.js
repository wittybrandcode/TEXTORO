/**
 * TEXTORO - Selection Monitor Module
 * مراقبة تحديد الطبقات في After Effects
 * @version 3.3.0
 */

TEXTORO.State = TEXTORO.State || {};

TEXTORO.State.SelectionMonitor = (function() {
    'use strict';
    
    var timerId = null;
    var isRunning = false;
    var isInFlight = false;
    var pendingForce = false;
    var isWindowFocused = true;
    var lifecycleBound = false;
    var lastSelection = null;
    var lastSelectedLayer = null;
    var callbacks = [];
    var consecutiveErrors = 0;

    function getNextDelay() {
        var timing = (TEXTORO.Config && TEXTORO.Config.TIMING) || {};
        var base = isWindowFocused
            ? (timing.SELECTION_CHECK_INTERVAL || 500)
            : (timing.SELECTION_BLUR_INTERVAL || 1500);
        if (consecutiveErrors >= 3) {
            var mult = Math.min(8, Math.pow(2, consecutiveErrors - 2));
            return Math.min(4000, base * mult);
        }
        return base;
    }

    function scheduleNext() {
        if (!isRunning) return;
        if (timerId) {
            clearTimeout(timerId);
            timerId = null;
        }
        if (typeof document !== 'undefined' && document.hidden) {
            return;
        }
        timerId = setTimeout(function() {
            timerId = null;
            check(false);
        }, getNextDelay());
    }

    function bindLifecycleEvents() {
        if (lifecycleBound) return;
        lifecycleBound = true;

        if (typeof document !== 'undefined' && document.addEventListener) {
            document.addEventListener('visibilitychange', function() {
                if (!isRunning) return;
                if (document.hidden) {
                    if (timerId) {
                        clearTimeout(timerId);
                        timerId = null;
                    }
                } else {
                    check(true);
                }
            });
        }

        if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('focus', function() {
                isWindowFocused = true;
                if (isRunning) check(true);
            });
            window.addEventListener('blur', function() {
                isWindowFocused = false;
                if (isRunning && !isInFlight) scheduleNext();
            });
        }
    }
    
    var runToken = 0;

    /**
     * فحص التحديد الحالي
     */
    function check(force) {
        if (!isRunning) return;
        if (typeof document !== 'undefined' && document.hidden && !force) {
            return;
        }
        if (isInFlight) {
            if (force) pendingForce = true;
            return;
        }
        isInFlight = true;
        var myToken = runToken;
        TEXTORO.HostBridge.run('getSelectionInfo', null, function(res) {
            if (myToken !== runToken || !isRunning) {
                return;
            }
            try {
                if (!res || !res.success) {
                    consecutiveErrors++;
                    return;
                }
                consecutiveErrors = 0;
                
                var data = res.data;
                var changed = JSON.stringify(data) !== JSON.stringify(lastSelection);
                
                if (changed) {
                    lastSelection = data;
                    
                    // تحديث lastSelectedLayer
                    if (data && data.textLayers && data.textLayers.length > 0) {
                        lastSelectedLayer = data.textLayers[0];
                    } else {
                        lastSelectedLayer = null;
                    }
                    
                    // إشعار المستمعين
                    callbacks.forEach(function(cb) {
                        try {
                            cb(data);
                        } catch(e) {
                            TEXTORO.error('SelectionMonitor callback error: ' + e.message);
                        }
                    });
                }
            } finally {
                if (myToken !== runToken || !isRunning) return;
                isInFlight = false;
                if (pendingForce && !document.hidden) {
                    pendingForce = false;
                    check(false);
                } else {
                    pendingForce = false;
                    scheduleNext();
                }
            }
        });
    }
    
    /**
     * بدء المراقبة
     */
    function start() {
        if (isRunning) return;
        
        bindLifecycleEvents();
        runToken++;
        isRunning = true;
        isInFlight = false;
        pendingForce = false;
        consecutiveErrors = 0;
        
        // فحص فوري (والجدولة التكيفية تبدأ بعد انتهائه)
        check(true);
        
        TEXTORO.log('SelectionMonitor started');
    }
    
    /**
     * إيقاف المراقبة
     */
    function stop() {
        runToken++;
        if (timerId) {
            clearTimeout(timerId);
            timerId = null;
        }
        isRunning = false;
        isInFlight = false;
        pendingForce = false;
        TEXTORO.log('SelectionMonitor stopped');
    }
    
    /**
     * إعادة تشغيل المراقبة
     */
    function restart() {
        stop();
        start();
    }
    
    /**
     * فحص فوري
     */
    function forceCheck() {
        check(true);
    }
    
    /**
     * الاشتراك في تغييرات التحديد
     * @param {Function} callback
     */
    function onChange(callback) {
        if (typeof callback === 'function') {
            callbacks.push(callback);
        }
    }
    
    /**
     * إلغاء الاشتراك
     * @param {Function} callback
     */
    function offChange(callback) {
        var idx = callbacks.indexOf(callback);
        if (idx > -1) {
            callbacks.splice(idx, 1);
        }
    }
    
    /**
     * الحصول على آخر تحديد
     * @returns {Object|null}
     */
    function getLastSelection() {
        return lastSelection;
    }
    
    /**
     * الحصول على آخر طبقة محددة
     * @returns {Object|null}
     */
    function getLastSelectedLayer() {
        return lastSelectedLayer;
    }
    
    /**
     * التحقق من وجود تحديد
     * @returns {boolean}
     */
    function hasSelection() {
        return lastSelectedLayer !== null;
    }
    
    /**
     * التحقق من حالة التشغيل
     * @returns {boolean}
     */
    function isActive() {
        return isRunning;
    }
    
    // Public API
    return {
        start: start,
        stop: stop,
        restart: restart,
        forceCheck: forceCheck,
        onChange: onChange,
        offChange: offChange,
        getLastSelection: getLastSelection,
        getLastSelectedLayer: getLastSelectedLayer,
        hasSelection: hasSelection,
        isActive: isActive
    };
})();

// Alias للتوافق مع الكود القديم
var SelectionMonitor = TEXTORO.State.SelectionMonitor;
var lastSelectedLayer = null;

// تحديث lastSelectedLayer عند التغيير
TEXTORO.State.SelectionMonitor.onChange(function(data) {
    if (data && data.textLayers && data.textLayers.length > 0) {
        lastSelectedLayer = data.textLayers[0];
    } else {
        lastSelectedLayer = null;
    }
});

function startSelectionMonitor() {
    TEXTORO.State.SelectionMonitor.start();
}

function checkSelection() {
    TEXTORO.State.SelectionMonitor.forceCheck();
}
