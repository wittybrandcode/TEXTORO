/**
 * TEXTORO - Status Bar Module
 * شريط الحالة
 * @version 3.3.0
 */

TEXTORO.UI = TEXTORO.UI || {};

TEXTORO.UI.StatusBar = (function() {
    'use strict';
    
    var statusEl = null;
    var dotEl = null;
    var clearTimer = null;
    var connState = 'idle';
    
    /**
     * تهيئة شريط الحالة
     */
    function init() {
        statusEl = document.getElementById('status') || document.getElementById('statusText');
        dotEl = document.getElementById('statusDot');
        applyDotClass(connState);
        TEXTORO.log('StatusBar initialized');
    }

    function applyDotClass(state) {
        if (!dotEl) dotEl = document.getElementById('statusDot');
        if (!dotEl) return;
        dotEl.classList.remove('is-ready', 'is-idle', 'is-warning', 'is-error');
        if (state === 'ready') dotEl.classList.add('is-ready');
        else if (state === 'warning') dotEl.classList.add('is-warning');
        else if (state === 'error') dotEl.classList.add('is-error');
        else dotEl.classList.add('is-idle');
    }

    function setConnectionState(state) {
        connState = state || 'idle';
        if (!statusEl || !statusEl.className) {
            applyDotClass(connState);
        }
    }
    
    /**
     * عرض رسالة
     * @param {string} msg - الرسالة
     * @param {string} type - النوع (success, error, warning, info)
     */
    function set(msg, type) {
        if (!statusEl) {
            statusEl = document.getElementById('status') || document.getElementById('statusText');
        }
        if (!statusEl) return;
        
        statusEl.textContent = msg || '';
        statusEl.className = type || '';
        if (type === 'error') applyDotClass('error');
        else if (type === 'warning') applyDotClass('warning');
        else if (type === 'success') applyDotClass('ready');
        else applyDotClass(connState);
        
        // مسح الرسالة بعد فترة
        if (clearTimer) clearTimeout(clearTimer);
        
        if (msg) {
            clearTimer = setTimeout(function() {
                clear();
            }, TEXTORO.Config.TIMING.STATUS_CLEAR_DELAY);
        }
    }
    
    /**
     * مسح الرسالة
     */
    function clear() {
        if (statusEl) {
            statusEl.textContent = '';
            statusEl.className = '';
        }
        applyDotClass(connState);
    }
    
    /**
     * عرض رسالة نجاح
     * @param {string} msg
     */
    function success(msg) {
        set(msg, 'success');
    }
    
    /**
     * عرض رسالة خطأ
     * @param {string} msg
     */
    function error(msg) {
        set(msg, 'error');
    }
    
    /**
     * عرض رسالة تحذير
     * @param {string} msg
     */
    function warning(msg) {
        set(msg, 'warning');
    }
    
    /**
     * عرض رسالة معلومات
     * @param {string} msg
     */
    function info(msg) {
        set(msg, 'info');
    }
    
    // Public API
    return {
        init: init,
        set: set,
        clear: clear,
        success: success,
        error: error,
        warning: warning,
        info: info,
        setConnectionState: setConnectionState
    };
})();

// Alias للتوافق مع الكود القديم
function setStatus(msg, type) {
    TEXTORO.UI.StatusBar.set(msg, type);
}
