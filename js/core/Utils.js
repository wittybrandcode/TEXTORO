/**
 * TEXTORO - Utilities Module
 * دوال مساعدة عامة
 * @version 3.3.0
 */

TEXTORO.Utils = {
    /**
     * تحويل لون hex إلى RGB array [0-1]
     * @param {string} hex - اللون بصيغة hex
     * @returns {Array} [r, g, b] بقيم 0-1
     */
    hexToRgb: function(hex) {
        if (!hex) return [1, 1, 1];
        hex = String(hex).replace('#', '');
        if (hex.length === 3) {
            hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
        }
        var r = parseInt(hex.substring(0, 2), 16) / 255;
        var g = parseInt(hex.substring(2, 4), 16) / 255;
        var b = parseInt(hex.substring(4, 6), 16) / 255;
        if (isNaN(r) || isNaN(g) || isNaN(b)) return [1, 1, 1];
        return [r, g, b];
    },
    
    /**
     * تحويل RGB array إلى hex
     * @param {Array} rgb - [r, g, b] بقيم 0-1
     * @returns {string} hex color
     */
    rgbToHex: function(rgb) {
        if (!rgb || !rgb.length) return '#FFFFFF';
        var r = Math.max(0, Math.min(255, Math.round((rgb[0] || 0) * 255)));
        var g = Math.max(0, Math.min(255, Math.round((rgb[1] || 0) * 255)));
        var b = Math.max(0, Math.min(255, Math.round((rgb[2] || 0) * 255)));
        return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
    },
    
    /**
     * الحصول على قيمة رقمية من عنصر input
     * @param {string} id - معرف العنصر
     * @param {number} defaultVal - القيمة الافتراضية
     * @returns {number}
     */
    getNum: function(id, defaultVal) {
        var el = document.getElementById(id);
        if (!el) return defaultVal;
        var val = parseFloat(el.value);
        return isNaN(val) ? defaultVal : val;
    },
    
    /**
     * الحصول على حالة checkbox
     * @param {string} id - معرف العنصر
     * @param {boolean} defaultVal - القيمة الافتراضية
     * @returns {boolean}
     */
    getChecked: function(id, defaultVal) {
        var el = document.getElementById(id);
        return el ? el.checked : (defaultVal || false);
    },
    
    /**
     * تنظيف النص من الأحرف الخطرة
     * @param {string} input - النص المدخل
     * @returns {string}
     */
    sanitizeText: function(input) {
        if (typeof input !== 'string') return '';
        return input
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },
    
    /**
     * اقتطاع النص إذا تجاوز الطول المحدد
     * @param {string} str - النص
     * @param {number} len - الطول الأقصى
     * @returns {string}
     */
    truncate: function(str, len) {
        if (!str) return '';
        return str.length > len ? str.substring(0, len) + '...' : str;
    },
    
    /**
     * تأخير تنفيذ دالة (debounce)
     * @param {Function} fn - الدالة
     * @param {number} delay - التأخير بالميلي ثانية
     * @returns {Function}
     */
    debounce: function(fn, delay) {
        var timer = null;
        return function() {
            var args = arguments;
            var context = this;
            clearTimeout(timer);
            timer = setTimeout(function() {
                fn.apply(context, args);
            }, delay);
        };
    },
    
    /**
     * تحويل HTML entities
     * @param {string} str - النص
     * @returns {string}
     */
    escapeHtml: function(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },
    
    /**
     * التحقق من أن القيمة رقم صالح
     * @param {*} val - القيمة
     * @returns {boolean}
     */
    isValidNumber: function(val) {
        return typeof val === 'number' && !isNaN(val) && isFinite(val);
    },
    
    /**
     * ربط عنصر بحدث click
     * @param {string} id - معرف العنصر
     * @param {Function} handler - الدالة
     */
    bindClick: function(id, handler) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('click', handler);
    },
    
    /**
     * الحصول على قيمة select
     * @param {string} id - معرف العنصر
     * @param {string} defaultVal - القيمة الافتراضية
     * @returns {string}
     */
    getSelectValue: function(id, defaultVal) {
        var el = document.getElementById(id);
        return el ? el.value : (defaultVal || '');
    },

    /**
     * Extract only keys in `current` that differ from `baseline`, preserving coupled groups together.
     * @param {Object} current
     * @param {Object|null} baseline
     * @param {Array<Array<string>>} [coupledGroups]
     * @returns {Object}
     */
    diffObjects: function(current, baseline, coupledGroups) {
        var diff = {};
        if (!current) return diff;
        if (!baseline) {
            Object.keys(current).forEach(function(k) {
                if (current[k] !== undefined) diff[k] = current[k];
            });
            return diff;
        }
        Object.keys(current).forEach(function(k) {
            var cur = current[k];
            if (cur === undefined) return;
            var prev = baseline[k];
            var changed = (Array.isArray(cur) || Array.isArray(prev))
                ? (JSON.stringify(cur) !== JSON.stringify(prev))
                : (cur !== prev);
            if (changed) diff[k] = cur;
        });
        if (coupledGroups && coupledGroups.length) {
            coupledGroups.forEach(function(group) {
                var groupTriggered = group.some(function(k) { return k in diff; });
                if (groupTriggered) {
                    group.forEach(function(k) {
                        if (current[k] !== undefined) diff[k] = current[k];
                    });
                }
            });
        }
        return diff;
    },

    /**
     * Sync segmented button group active state from a target input value
     * @param {string} targetId
     * @param {number|string} value
     */
    syncSegmentedGroup: function(targetId, value) {
        var el = document.getElementById(targetId);
        if (el && value !== undefined && value !== null) {
            el.value = String(value);
        }
        var activeVal = el ? String(el.value) : String(value);
        document.querySelectorAll('[data-seg-target="' + targetId + '"]').forEach(function(btn) {
            btn.classList.toggle('active', btn.getAttribute('data-seg-val') === activeVal);
        });
    },

    /**
     * Bind click handlers for all segmented buttons targeting hidden inputs inside a root element
     * @param {Element} [rootEl]
     */
    bindSegmentedGroups: function(rootEl) {
        var scope = rootEl || document;
        scope.querySelectorAll('[data-seg-target]').forEach(function(btn) {
            if (btn._segBound) return;
            btn._segBound = true;
            btn.addEventListener('click', function() {
                var targetId = this.getAttribute('data-seg-target');
                var val = this.getAttribute('data-seg-val');
                TEXTORO.Utils.syncSegmentedGroup(targetId, val);
                var targetEl = document.getElementById(targetId);
                if (targetEl) {
                    targetEl.dispatchEvent(new Event('input', { bubbles: true }));
                    targetEl.dispatchEvent(new Event('change', { bubbles: true }));
                }
            });
        });
    }
};

// Legacy aliases moved to js/legacy/aliases.js
