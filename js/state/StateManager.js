/**
 * TEXTORO - State Manager Module
 * إدارة حالة الواجهة (localStorage)
 * @version 3.3.0
 */

TEXTORO.State = TEXTORO.State || {};

TEXTORO.State.Manager = (function() {
    'use strict';
    
    var STORAGE_KEY = 'TEXTORO_UI_STATE';
    var MAX_MOGRT_PROFILES = 30;
    var SAVE_DEBOUNCE_MS = 200;
    var currentState = null;
    var _saveTimer = null;
    var _dirty = false;
    
    /** الحالة الافتراضية */
    var defaultState = {
        activeTab: 'type',
        collapsedSections: {
            'type-cursor': true,
            'type-advanced': true,
            'type-multilines': true,
            'box-stroke': true,
            'box-fill': true,
            'box-trim': true
        },
        presetsFilter: 'all',
        presetsActiveModules: [],
        presetsWithTypewriter: false,
        presetsSort: 'name-asc',
        favorites: [],
        recentColors: [],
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

    function isUnsafeKey(k) {
        return k === '__proto__' || k === 'constructor' || k === 'prototype';
    }
    
    /**
     * دمج عميق لكائنين
     * @param {Object} target
     * @param {Object} source
     * @returns {Object}
     */
    function mergeDeep(target, source) {
        if (!target || typeof target !== 'object') target = {};
        if (!source || typeof source !== 'object') return target;
        for (var key in source) {
            if (!source.hasOwnProperty(key)) continue;
            if (isUnsafeKey(key)) continue;
            if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
                if (!target[key] || typeof target[key] !== 'object' || Array.isArray(target[key])) {
                    target[key] = {};
                }
                mergeDeep(target[key], source[key]);
            } else {
                target[key] = source[key];
            }
        }
        return target;
    }

    function pruneMogrtProfiles() {
        if (!currentState || !currentState.mogrtProfiles || typeof currentState.mogrtProfiles !== 'object') return;
        var keys = Object.keys(currentState.mogrtProfiles);
        if (keys.length <= MAX_MOGRT_PROFILES) return;
        keys.sort(function(a, b) {
            var ta = (currentState.mogrtProfiles[a] && currentState.mogrtProfiles[a]._ts) || 0;
            var tb = (currentState.mogrtProfiles[b] && currentState.mogrtProfiles[b]._ts) || 0;
            return tb - ta;
        });
        for (var i = MAX_MOGRT_PROFILES; i < keys.length; i++) {
            delete currentState.mogrtProfiles[keys[i]];
        }
    }

    function flushSave() {
        if (_saveTimer) {
            clearTimeout(_saveTimer);
            _saveTimer = null;
        }
        if (!currentState) return;
        _dirty = false;
        try {
            pruneMogrtProfiles();
            localStorage.setItem(STORAGE_KEY, JSON.stringify(currentState));
        } catch (e) {
            TEXTORO.error('Failed to save UI state: ' + e.message);
        }
    }

    if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('beforeunload', function() { if (_dirty) flushSave(); });
        window.addEventListener('pagehide', function() { if (_dirty) flushSave(); });
    }
    
    /**
     * تحميل الحالة من localStorage
     * @returns {Object}
     */
    function load() {
        try {
            var stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                var parsed = JSON.parse(stored);
                currentState = mergeDeep(JSON.parse(JSON.stringify(defaultState)), parsed);
            } else {
                currentState = JSON.parse(JSON.stringify(defaultState));
            }
            // Migrate legacy standalone recent colors key once
            if ((!Array.isArray(currentState.recentColors) || currentState.recentColors.length === 0)) {
                try {
                    var legColors = localStorage.getItem('textoro_recent_colors');
                    if (legColors) {
                        var arr = JSON.parse(legColors);
                        if (Array.isArray(arr) && arr.length > 0) currentState.recentColors = arr.slice(0, 8);
                    }
                } catch (_eMigC) {}
            }
        } catch (e) {
            TEXTORO.error('Failed to load UI state: ' + e.message);
            currentState = JSON.parse(JSON.stringify(defaultState));
        }
        return currentState;
    }
    
    /**
     * حفظ الحالة إلى localStorage (مؤجل 200ms لتقليل الكتابة المتزامنة)
     */
    function save(immediate) {
        _dirty = true;
        if (immediate === true) {
            flushSave();
            return;
        }
        if (_saveTimer) clearTimeout(_saveTimer);
        _saveTimer = setTimeout(flushSave, SAVE_DEBOUNCE_MS);
    }
    
    /**
     * الحصول على الحالة الحالية
     * @returns {Object}
     */
    function getState() {
        if (!currentState) load();
        return currentState;
    }
    
    /**
     * تعيين قيمة في الحالة
     * @param {string} key - المفتاح (يدعم النقاط)
     * @param {*} value - القيمة
     */
    function set(key, value) {
        if (!currentState) load();
        if (typeof key !== 'string' || !key) return;
        
        var keys = key.split('.');
        for (var k = 0; k < keys.length; k++) {
            if (isUnsafeKey(keys[k])) return;
        }

        if (keys[0] === 'mogrtProfiles' && value && typeof value === 'object' && !Array.isArray(value)) {
            value._ts = Date.now();
        }
        
        var obj = currentState;
        for (var i = 0; i < keys.length - 1; i++) {
            if (!obj[keys[i]] || typeof obj[keys[i]] !== 'object') obj[keys[i]] = {};
            obj = obj[keys[i]];
        }
        
        obj[keys[keys.length - 1]] = value;
        save(false);
    }
    
    /**
     * الحصول على قيمة من الحالة
     * @param {string} key - المفتاح (يدعم النقاط)
     * @param {*} defaultValue - القيمة الافتراضية
     * @returns {*}
     */
    function get(key, defaultValue) {
        if (!currentState) load();
        if (typeof key !== 'string' || !key) return defaultValue;
        
        var keys = key.split('.');
        var obj = currentState;
        
        for (var i = 0; i < keys.length; i++) {
            if (isUnsafeKey(keys[i]) || obj === undefined || obj === null || !Object.prototype.hasOwnProperty.call(obj, keys[i])) {
                return defaultValue;
            }
            obj = obj[keys[i]];
        }
        
        return obj;
    }

    function getRecentColors() {
        var list = get('recentColors', []);
        return Array.isArray(list) ? list.slice(0, 8) : [];
    }

    function saveRecentColor(hex) {
        if (!hex) return;
        var norm = String(hex).toUpperCase();
        var list = getRecentColors().filter(function(c) { return String(c).toUpperCase() !== norm; });
        list.unshift(norm);
        if (list.length > 8) list = list.slice(0, 8);
        set('recentColors', list);
    }

    function clearRecentColors() {
        set('recentColors', []);
        try { localStorage.removeItem('textoro_recent_colors'); } catch (_eC) {}
    }
    
    /**
     * إعادة تعيين الحالة للافتراضية
     */
    function reset() {
        currentState = JSON.parse(JSON.stringify(defaultState));
        save(true);
    }
    
    /**
     * مسح كل البيانات المخزنة محلياً
     */
    function clearAll() {
        if (_saveTimer) {
            clearTimeout(_saveTimer);
            _saveTimer = null;
        }
        _dirty = false;
        try {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem('textoro_favorites');
            localStorage.removeItem('textoro_recent_colors');
            currentState = JSON.parse(JSON.stringify(defaultState));
        } catch (e) {
            TEXTORO.error('Failed to clear UI storage: ' + e.message);
        }
    }
    
    // Public API
    return {
        load: load,
        save: save,
        flushSave: flushSave,
        getState: getState,
        set: set,
        get: get,
        getRecentColors: getRecentColors,
        saveRecentColor: saveRecentColor,
        clearRecentColors: clearRecentColors,
        reset: reset,
        clearAll: clearAll,
        // Aliases
        setState: set,
        getValue: get,
        saveToStorage: save,
        loadFromStorage: load
    };
})();

// Legacy aliases moved to js/legacy/aliases.js
