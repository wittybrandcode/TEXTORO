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
    var lastBlurAt = 0;
    var lastChangeAt = Date.now();
    var pausedUntil = 0;
    var lifecycleBound = false;
    var lastSelection = null;
    var lastSelectionKey = '';
    var lastSelectedLayer = null;
    var lastCompInfo = null;
    var callbacks = [];
    var consecutiveErrors = 0;

    function getNextDelay() {
        var now = Date.now();
        if (pausedUntil > now) {
            return Math.min(2000, pausedUntil - now);
        }
        var timing = (TEXTORO.Config && TEXTORO.Config.TIMING) || {};
        var activeMs = timing.SELECTION_CHECK_INTERVAL || 450;
        var blurMs = timing.SELECTION_BLUR_INTERVAL || 1500;
        var base;
        if (isWindowFocused) {
            base = (now - lastChangeAt > 30000) ? 1500 : activeMs;
        } else {
            // CEP Focus Paradox: user clicks layers in AE Timeline while CEP panel is blurred -> stay fast for 8s after blur, then decay
            var sinceBlur = now - lastBlurAt;
            if (sinceBlur < 8000 || (now - lastChangeAt < 8000)) {
                base = activeMs;
            } else if (now - lastChangeAt > 30000) {
                base = 3000;
            } else {
                base = blurMs;
            }
        }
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
                    lastChangeAt = Date.now();
                    check(true);
                }
            });
        }

        if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('focus', function() {
                isWindowFocused = true;
                lastChangeAt = Date.now();
                if (isRunning) check(true);
            });
            window.addEventListener('blur', function() {
                isWindowFocused = false;
                lastBlurAt = Date.now();
                if (isRunning && !isInFlight) scheduleNext();
            });
        }
    }
    
    var runToken = 0;

    function applyCompTiming(compInfo) {
        if (!compInfo || !TEXTORO.Time) return;
        lastCompInfo = compInfo;
        var fd = Number(compInfo.frameDuration);
        var rawFps = Number(compInfo.fps);
        var curFd = TEXTORO.Time.getFrameDuration ? TEXTORO.Time.getFrameDuration() : 0;
        if (TEXTORO.Time.setCompTiming) {
            if (!isFinite(fd) || Math.abs(curFd - fd) > 1e-9) {
                TEXTORO.Time.setCompTiming({ frameDuration: fd, fps: rawFps });
            }
        } else if (isFinite(rawFps) && rawFps > 0 && TEXTORO.Time.setFPS) {
            TEXTORO.Time.setFPS(rawFps);
        }
    }

    function updateStatusDot(selData) {
        if (!TEXTORO.UI || !TEXTORO.UI.StatusBar || typeof TEXTORO.UI.StatusBar.setConnectionState !== 'function') return;
        if (!selData || !selData.hasComp) {
            TEXTORO.UI.StatusBar.setConnectionState('idle');
        } else if (selData.textLayers && selData.textLayers.length > 0) {
            TEXTORO.UI.StatusBar.setConnectionState('ready');
        } else {
            TEXTORO.UI.StatusBar.setConnectionState('idle');
        }
    }

    /**
     * فحص التحديد الحالي + معلومات الـ Comp في نداء IPC واحد
     */
    function check(force) {
        if (!isRunning) return;
        if (typeof document !== 'undefined' && document.hidden && !force) {
            return;
        }
        if (!force && Date.now() < pausedUntil) {
            scheduleNext();
            return;
        }
        if (isInFlight) {
            if (force) pendingForce = true;
            return;
        }
        isInFlight = true;
        var myToken = runToken;
        TEXTORO.HostBridge.run('getWorkspaceSnapshot', null, function(res) {
            if (myToken !== runToken || !isRunning) {
                return;
            }
            try {
                if (!res || !res.success || !res.data) {
                    consecutiveErrors++;
                    if (consecutiveErrors >= 3 && TEXTORO.UI && TEXTORO.UI.StatusBar && TEXTORO.UI.StatusBar.setConnectionState) {
                        TEXTORO.UI.StatusBar.setConnectionState('error');
                    }
                    return;
                }
                consecutiveErrors = 0;

                var snap = res.data;
                if (snap.comp) applyCompTiming(snap.comp);
                var data = snap.selection || snap;
                var nextKey = JSON.stringify(data);
                var changed = nextKey !== lastSelectionKey;

                updateStatusDot(data);
                
                if (changed) {
                    lastSelectionKey = nextKey;
                    lastSelection = data;
                    lastChangeAt = Date.now();
                    
                    // تحديث lastSelectedLayer
                    if (data && data.textLayers && data.textLayers.length > 0) {
                        lastSelectedLayer = data.textLayers[0];
                    } else {
                        lastSelectedLayer = null;
                    }
                    
                    // إشعار المستمعين
                    callbacks.forEach(function(cb) {
                        try {
                            cb(data, snap);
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

    function pauseFor(ms) {
        var dur = Math.max(0, Number(ms) || 0);
        if (dur <= 0) return;
        var until = Date.now() + dur;
        if (until > pausedUntil) pausedUntil = until;
    }

    function getLastCompInfo() {
        return lastCompInfo;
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
        pauseFor: pauseFor,
        onChange: onChange,
        offChange: offChange,
        getLastSelection: getLastSelection,
        getLastSelectedLayer: getLastSelectedLayer,
        getLastCompInfo: getLastCompInfo,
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
